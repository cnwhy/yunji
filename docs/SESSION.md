# Session 会话机制说明

> 本文档记录本项目（云笈 / yunji）的登录会话（Session）实现，供后续开发和维护参考。
> 最后梳理版本：2.3.3

## 一、整体架构：主库 + 独立会话库

项目使用**两个 SQLite 数据库**：

| 数据库 | 文件 | 内容 | 管理文件 |
|---|---|---|---|
| 主库 | `data/navigation.db` | users / sites / categories / environments 等业务数据 | `server/database.ts` |
| 会话库 | `data/sessions.db` | 仅 `sessions` 表，存登录会话 | `server/session-database.ts` |

- `server/session-database.ts` 独立管理会话库，启动时自动建库建表。
- 开启 `WAL` 模式与 `busy_timeout=5000`。
- 导出：`sessionQueryAll` / `sessionQueryOne` / `sessionExecute` / `sessionTransaction` / `closeSessionDatabase` / `reinitializeSessionDatabase`。

**设计意图**：会话与业务数据分离，采用服务端存储、可主动失效的方式（不同于 JWT）。

## 二、sessions 表结构

位置：`server/session-database.ts:41`

```sql
CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,             -- 32位十六进制随机串
  user_id TEXT NOT NULL,
  username TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  is_disabled INTEGER NOT NULL DEFAULT 0,
  is_public INTEGER NOT NULL DEFAULT 0,
  is_default INTEGER NOT NULL DEFAULT 0,
  max_age INTEGER NOT NULL DEFAULT 86400,   -- 会话长度（秒）
  expires_at INTEGER NOT NULL,              -- 绝对过期时间戳(ms)
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
  last_accessed_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

要点：
1. **存的是用户信息快照**，不是每次请求回查 users 表。
2. `expires_at` 是毫秒时间戳（其余时间为 SQLite 字符串）；调试端点用 `strftime('%s','now')*1000` 与之比较。
3. 索引：`idx_sessions_user_id`、`idx_sessions_expires_at`。

## 三、核心逻辑

核心文件：`server/utils/session-persistent.ts`

### 1. 创建会话 `createSession`

- `crypto.randomBytes(16).toString('hex')` 生成 Session ID。
- 写入 sessions.db。
- 下发 Cookie `sessionid`：`httpOnly`、`path=/`、`sameSite:'lax'`、`maxAge`。

有效期由登录接口决定（`server/api/auth/login.post.ts`）：

| 场景 | 有效期 |
|---|---|
| 勾选「保持登录」 | 30 天 |
| 默认 - 生产环境 | 24 小时 |
| 默认 - 开发环境 | 60 秒（方便测试） |
| 初始化接口 `setup/init.post.ts` | 固定 30 天 |

另有 `/api/auth/token`（`server/api/auth/token.post.ts`）供浏览器扩展等非页面调用方登录：
校验与登录接口一致，但把 `sessionId` 放进响应体返回（并附 `maxAge`、空间名称），
调用方通过 `Authorization: Bearer` 使用，不依赖 SameSite Cookie。

### 2. 验证会话 `verifySession`

中间件每次请求调用：

1. 读 Cookie → 查库；不存在返回 `null`。
   - 同时支持 `Authorization: Bearer <sessionId>`，供浏览器扩展等无法携带
     SameSite Cookie 的调用方复用同一会话（鉴权范围与 Cookie 完全一致）。
2. 过期则删除记录并返回 `null`。
3. **滑动过期**：把 `expires_at` 重设为 `now + max_age`，并刷新 Cookie。
4. 用内存缓存 `sessionUpdateCache` 限流：只有距上次更新 **≥5 分钟**（`MIN_UPDATE_INTERVAL`），或剩余时间 **< max_age 的 20%** 时才写库，避免每请求写库。

> 效果：只要在有效期内持续访问，会话会不断续期，实际上近似「空闲超时」而非绝对寿命。

**进程内缓存（2026-10-31 增加）**：Supabase / Hyperdrive 等远程库下，每个请求查一次
sessions 表就是一次网络往返（Node/Docker 下静态资源请求也会经过中间件）。因此：

- 会话快照缓存 30 秒（`SESSION_CACHE_TTL`），命中时不查库，滑动续期写库同样被缓存拦截；
- 「查无此会话」负缓存 5 秒，避免失效 Cookie 反复打库；
- 每 30 秒回源一次，因此多实例 / Workers 多 isolate 下登出、禁用等撤销操作最长延迟一个 TTL 生效；
- 登出 / 改密 / 禁用 / 恢复备份会立即清理当前实例的缓存；
- 中间件对静态资源（`/_nuxt/`、`/uploads/`、带扩展名的路径）和无需身份的接口
  （登录登出、`/api/users/public`、`/api/iconify-proxy`、图标接口、`/api/setup`）提前放行，不再触发会话查询。

匿名浏览用的公开用户查询（默认用户 / 按 ID / 按用户名）同样有 60 秒缓存，
用户增删改、初始化、恢复备份时调用 `clearPublicUserCache()` 清理。

### 3. 销毁会话 `destroySession`（登出）

删除 DB 记录 + 清缓存 + 删除 Cookie。

### 4. 定时清理

- 插件：`server/plugins/session-cleanup.server.ts`，Nitro 启动时调用 `startSessionCleanup(60)`。
- 逻辑：`server/utils/session-cleanup.ts`。
- **每 60 分钟**执行一次 `cleanupExpiredSessions()`，进程关闭时 `stopSessionCleanup`。
- 另提供 `cleanupSessionCache()` 清理内存缓存（注：插件目前**未调用**）。

## 四、中间件与权限

全局中间件：`server/middleware/auth.ts`

流程：
1. `verifySession(event)` 拿登录用户；失败则回退到**公开用户**（见第五节）。
2. 结果写入 `event.context.user`。
3. 白名单路径直接放行：
   `/api/auth/login`、`/api/auth/me`、`/api/auth/logout`、`/api/users/public`、
   `/api/iconify-proxy`、`/api/icon-analyzer`、`/api/setup`、`/api/settings`
4. 其余 `/api/**`：
   - `/api/backup` 或 **POST/PUT/DELETE/PATCH** → 必须 `isLoggedIn=true`，否则 401。
   - GET → 只要有 user（含匿名公开用户）即可。

`/api/settings` 虽在白名单内，但语义跟随空间：
- GET 返回 `event.context.user`（当前浏览空间）的配置，与登录人无关。
- PUT 必须真实登录且未处于公开浏览模式，写入 `sessionUser.userId` 自己的空间。

权限工具：`server/utils/auth.ts`
- `requireAuth`：只检查 `event.context.user` 存在。
- `requireSessionUser`：要求真实登录（`sessionUser` 存在）且未浏览他人公开空间，用于写自己的空间。
- `requireAdmin`：要求 `role === 'admin'`。

## 五、并行的「公开用户」匿名机制

这不是 Session，而是与 Session 并行的一套机制，用于未登录访客：

- 中间件优先读 Cookie `public_user_id`（用户手动切换，前端 `app/stores/app.ts` 写入，带 URL 编码）→ `getSelectedPublicUser`。
- 否则取 `is_public=1 AND is_default=1`，再退化为第一个 `is_public=1` 的用户 → `getDefaultPublicUser`。
- 这类用户 `isLoggedIn:false`，但带真实 `userId` 和 `role`，用于 GET 只读展示。
- 兼容旧 Cookie 的中文乱码：`fixMojibake` 用 latin1→utf8 还原后再查。

> 进阶用法：登录后可切换浏览其他公开空间并切回自己（保持登录），也支持 `/u/<username>` URL 直达公开空间。详见 `docs/PLAN_switch_account.md`。

## 六、会话失效场景汇总

| 触发 | 位置 | 行为 |
|---|---|---|
| 修改密码 | `server/api/users/[id]/password.put.ts` | `invalidateUserSessions(id)` 删除该用户全部会话 |
| 改用户名/角色 | `server/api/users/[id].put.ts` | `invalidateUserSessions(id)` |
| 恢复数据库 | `server/api/restore.post.ts` | `clearAllSessions()` 清全部 |
| 过期 | 验证时 / 定时任务 | 删除 |
| 登出 | `server/api/auth/logout.post.ts` | 删除单个 |

## 七、相关文件索引

| 文件 | 职责 |
|---|---|
| `server/session-database.ts` | 会话库连接与底层读写 |
| `server/utils/session-persistent.ts` | 会话核心逻辑（增删查、滑动过期、失效、清理） |
| `server/utils/session-cleanup.ts` | 定时清理任务封装 |
| `server/plugins/session-cleanup.server.ts` | Nitro 启动清理插件 |
| `server/middleware/auth.ts` | 全局认证中间件 + 公开用户回退 |
| `server/utils/auth.ts` | `requireAuth` / `requireAdmin` |
| `server/api/auth/login.post.ts` | 登录建会话 |
| `server/api/auth/logout.post.ts` | 登出销毁会话 |
| `server/api/auth/me.get.ts` | 返回当前 `context.user` |
| `server/api/debug/sessions.get.ts` | 管理员调试：查看所有会话 |
| `app/composables/useAuth.ts` | 前端认证封装、401 自动弹登录 |
| `app/services/authService.ts` | 登录/登出/获取当前用户 |
| `app/stores/app.ts` | `currentUser`、`publicUsers`、`switchPublicUser` 等 |

## 八、已知问题 / 待改进（TODO）

### ✅ 已修复

1. **禁用用户踢下线**（已修复）：`server/api/users/[id].put.ts` 在 `is_disabled` 变化时调用 `invalidateUserSessions(id)`，禁用账户立即失效既有会话。
2. **删除用户清理会话**（已修复）：`server/api/users/[id].delete.ts` 删除用户后调用 `invalidateUserSessions(id)`。
3. **匿名提权**（已修复）：`server/utils/auth.ts` 的 `requireAdmin` 现在同时要求 `isLoggedIn === true` 且 `role === 'admin'`，匿名公开用户即使 role 为 admin 也不再获得管理权限。
4. **Cookie 缺少 `secure` 标志**（已修复）：`server/utils/session-persistent.ts` 新增 `COOKIE_SECURE`，`NODE_ENV === 'production'` 时下发 Cookie 带 `secure`。

### ⏳ 待改进

5. **滑动过期 + 5 分钟节流**：活跃会话几乎永不过期，`max_age` 更接近「空闲超时」。
6. **恢复主库未清会话**：`server/api/setup/restore.post.ts` 未清会话（仅未初始化时可用，影响有限）。
7. **未使用的导出**：`closeSessionDatabase` / `reinitializeSessionDatabase` 定义后从未被调用；`cleanupSessionCache` 未接入定时任务。
8. **快照式会话的剩余风险**：会话存的是用户快照，若直接改数据库（绕过 API）禁用/改角色用户，其既有会话仍有效；如需彻底防护，可在 `verifySession` 中回查主库 `users` 表校验状态（有额外查询开销）。缓存引入后，这类绕过 API 的改动最长需要 30 秒（缓存 TTL）才会生效。
