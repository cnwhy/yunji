# 方案：登录后切换公开空间 + URL 直达公开空间

> 状态：**已实现**（两层身份 + URL 直达）
> 目标：登录用户可以切换到其他公开账号浏览，并可切回自己的账号且保持登录；同时支持通过 URL 直达非默认公开空间。
> 相关文档：`docs/SESSION.md`

## 实现说明（本次已完成）

- 两层身份：`server/middleware/auth.ts` 新增 `context.sessionUser` / `context.isViewingAsPublic`，`context.user` 为当前浏览身份。
- `server/api/auth/me.get.ts` 返回 `{ user, sessionUser, isViewingAsPublic }`。
- 登录接口 `server/api/auth/login.post.ts` 登录后清除 `public_user_id` cookie。
- 公开用户校验抽到 `server/utils/public-user.ts`（`findValidPublicUserById` / `findValidPublicUserByUsername` / `getDefaultPublicUser` / `getSelectedPublicUser`）。
- URL 直达：`nuxt.config.ts` 通过 `pages:extend` 注册 `/u/:username`（复用首页组件），中间件按路径 / `x-view-username` header 解析并写入 `public_user_id`(user id)；地址栏保留 `/u/<username>`。
- 前端 store 新增 `sessionUser` / `isViewingAsPublic` / `switchToSelf`，并新增 `switchablePublicUsers` getter（排除本人，避免重复项）。
- **切换公开空间统一走 URL 整页跳转**：`AppHeader` 点击公开账号时 `window.location.href = '/u/<username>'`（整页加载，服务端按路径/Header 解析身份并 SSR）；「返回我的账号」清除 cookie 后整页跳回 `/`。`index.vue` 仍保留路由监听作为客户端兜底。
- `useAuth` 新增 `hasSession`，`isAuthenticated` 语义调整为「已登录且未处于公开浏览模式」。
- `AppHeader.vue` 桌面/移动端：登录态下拉常显「切换浏览空间 / 我的账号 / 返回我的账号」，浏览公开空间时管理/改密码/添加按钮隐藏。
- `LoginModal.vue`：已登录时不进入「公开空间密码登录」模式。
- 只读反馈：`useAuth` 新增 `ensureEditable()`，浏览公开空间时编辑/删除/克隆/移动/添加站点会 toast 提示「正在浏览公开空间，无法编辑，请先返回我的账号」；`CategorySection` 同步禁用拖拽。
- 根路径语义：`/` 始终表示「自己的账号 / 默认公开空间」。中间件对路径 `/` 会**忽略并从 SSR 内部请求 Cookie 中剔除** `public_user_id`，并下发清除该 cookie，避免切换后直接访问根路径仍显示上次选择的公开空间。（注意：cookie 为浏览器共享，多标签页下在一个标签访问 `/` 会清除其他标签的选择。）

## 一、现状与问题根因

- `sessionid` cookie = 登录身份；`public_user_id` cookie = 匿名时选择的公开账号。
- 中间件 `server/middleware/auth.ts` 中 **`verifySession` 永远优先**：只要登录了，`public_user_id` 就被忽略。
- 前端 `switchPublicUser` 虽写了 cookie，但登录状态下不生效；切换区块用 `v-if="!isAuthenticated"` 包裹，登录后根本不显示。

**根因**：两套身份被耦合——存在 session 时无法表达「我登录着，但当前在看某个公开空间」。

## 二、核心设计：两层身份

| 概念 | 说明 | 载体 |
|---|---|---|
| **登录身份 sessionUser** | 真实登录用户，只有它决定能否写/管理/登出 | `sessionid`（保持不变） |
| **当前浏览身份 user（effective）** | 数据接口实际使用的身份，可被公开账号覆盖 | `public_user_id`（复用，语义扩展） |

中间件新逻辑（伪代码）：

```ts
const sessionUser = verifySession(event)          // 真实登录
event.context.sessionUser = sessionUser

let effective, viewingAsPublic = false
if (sessionUser) {
  const selected = getSelectedPublicUser(event)   // 已校验 is_public 且未禁用
  if (selected) { effective = selected; viewingAsPublic = true }
  else          { effective = sessionUser }
} else {
  effective = getSelectedPublicUser(event) || getDefaultPublicUser()
  viewingAsPublic = !!effective
}
event.context.user = effective                    // 数据接口无需改动
event.context.isViewingAsPublic = viewingAsPublic
```

关键点：
- `event.context.user` 仍是「数据接口用的用户」，所有 `requireAuth` / 查询**无需改动**。
- 「我是否登录了」改看 `event.context.sessionUser`，与浏览身份解耦。
- 浏览公开账号时 effective 的 `isLoggedIn=false`，配合既有的「写操作必须 `isLoggedIn`」「`requireAdmin` 必须 `isLoggedIn`」，天然实现**只读浏览**（要管理先切回自己）。

## 三、服务端改动

1. **`server/middleware/auth.ts`**：按上面逻辑改写，新增 `context.sessionUser`、`context.isViewingAsPublic`。
2. **`server/api/auth/me.get.ts`**：返回三元信息
   ```json
   { "user": "<effective>", "sessionUser": "<真实登录或 null>", "isViewingAsPublic": true }
   ```
3. **`server/api/auth/login.post.ts`**：登录成功后 `deleteCookie(event, 'public_user_id')`，确保登录后落到自己账号（再手动切换）。
4. **`requireAdmin` / `requireAuth`**：已满足，不需再改；可在写操作判断里显式加 `!isViewingAsPublic` 作为双保险。
5. **切换动作本身**：可继续由前端操作 cookie（`public_user_id` 非 httpOnly），无需新增接口；也可选加 `POST /api/auth/switch-view`（服务端 set/clear cookie）以统一。建议先不加。
6. **登出**：`destroySession` 不变；`public_user_id` 保留 → 登出后自然回退为「匿名查看该公开空间」（符合预期）。

> sessions 表、`verifySession`、清理逻辑**全部不用动**。

## 四、前端改动

### 4.1 `app/stores/app.ts`

状态新增/调整：
- `sessionUser: User | null`（真实登录）
- `currentUser: User | null`（effective，保持原名字，用于渲染数据）
- `isViewingAsPublic: boolean`
- `checkAuth()` 从新 `/api/auth/me` 三个字段赋值。
- `switchPublicUser(id)`：写 cookie → `checkAuth()`（基本沿用）。
- 新增 `switchToSelf()`：删除 `public_user_id` cookie → `checkAuth()`。

### 4.2 `app/composables/useAuth.ts` 语义重定义（关键）

| 计算属性 | 定义 | 用途 |
|---|---|---|
| `hasSession` | `!!sessionUser` | 是否显示登录态外壳（身份切换 / 登出 / 返回我的账号） |
| `isAuthenticated` | `hasSession && !isViewingAsPublic` | 写 / 管理能力（加网站、管理、改密码） |
| `isViewingAsPublic` | 透传 store | 显示「浏览中」提示条 |
| `currentUser` / `canDisplayData` | 不变 | 渲染 |

这样可**最大程度兼容现有调用**：
- `index.vue` 用 `isAuthenticated` 决定是否显示空分类 → 浏览公开空间时按访客行为，符合预期。
- `AppHeader` 的「加网站 / 管理 / 改密码」自动在浏览公开空间时隐藏（只读）。

需逐个调整的引用点：
- `AppHeader.vue:172`（用户下拉容器）：`isAuthenticated` → `hasSession`（否则切到公开后下拉消失，没法切回来）。
- `AppHeader.vue:367` 登录按钮：`!isAuthenticated` → `!hasSession`。
- `AppHeader.vue:258/334` 切换区块：`v-if="!isAuthenticated && publicUsers.length > 1"` → 改为 `publicUsers.length > 0`（登录/未登录都显示），登录时额外渲染「我的账号」项。
- `AppHeader.vue:310` 移动端头部：按 `hasSession` + `isViewingAsPublic` 显示「已登录（正在浏览：X）」。
- `index.vue` 各 `isAuthenticated` 处复核（当前语义可保留）。

## 五、交互 / UI

- 登录用户的头像下拉里，「切换公开空间」区块**始终可见**（存在公开账号时），列表包含：
  - **我的账号（自己的用户名）** ← `switchToSelf`
  - 各公开账号，当前选中打勾
- 切到公开账号时，顶部/头像处显示 **「正在浏览：X（公开）」** 徽标，并提供醒目的「返回我的账号」按钮，避免迷失。
- 切回自己：清 cookie，回到登录态。

## 六、边界与安全

1. **越权**：`getSelectedPublicUser` 已强制 `is_public=1 AND is_disabled=0`，能切到的只能是公开账号，无法借此访问任意用户。浏览期间 effective `isLoggedIn=false`，写 / 管理全部被拦。
2. **选中账号失效**（被禁用 / 取消公开 / 删除）：返回 null → 自动回退到 sessionUser 或默认公开用户；可选在此时服务端清掉失效 cookie。
3. **多标签页**：cookie 全局共享，一个标签切换会影响其他标签（与现有匿名切换行为一致），可接受。
4. **SSR**：`/api/auth/me` 在 `useRequestFetch` 下携带 cookie，逻辑一致，无需特殊处理。
5. **CSRF / 安全**：`public_user_id` 仍非 httpOnly，但只用于在公开账号中挑选，风险低；如需更严可后续改成服务端下发。
6. **登录时清 override**：保证登录后看到的是自己，避免「登录了却还在别人空间」的困惑。

## 七、实施步骤与工作量（约 0.5～1 天）

1. 中间件加 `sessionUser` / `isViewingAsPublic`，扩展 `me` 接口。（~1h）
2. 登录接口清 `public_user_id`。（~10min）
3. store 加 `sessionUser` / `isViewingAsPublic`、`switchToSelf`，改 `checkAuth`。（~1h）
4. `useAuth` 新增 `hasSession`、调整 `isAuthenticated`。（~30min）
5. `AppHeader` 模板：下拉容器改 `hasSession`、切换区块常显 + 「我的账号」、浏览中提示条；`LoginModal` 引用微调。（~2h）
6. 自测。

## 八、测试点（基础功能）

- 登录 → 切公开 A → 数据变为 A 的公开数据 → 加网站 / 管理按钮消失 → 切回「我的账号」→ 数据与权限恢复，**仍登录**。
- 刷新页面：当前浏览身份保持（cookie）。
- 浏览公开空间时调用写接口 → 401 / 403。
- 浏览期间登出 → 变为匿名查看该公开空间，session 被销毁。
- 选中的公开账号被禁用 / 取消公开 → 自动回退。
- 管理员切到公开空间 → 管理员接口被拦；切回后可正常管理。

---

# 补充：URL 直达非默认公开空间

## 九、URL 直达公开空间

### 9.1 URL 设计

采用**用户名路径式**（可分享、可读、可被服务端直接处理）：

```
/u/<username>              → 直达该公开空间
```

- 用户名在系统中唯一（`server/api/users/[id].put.ts` 已做唯一性校验），可作为标识。
- 用户名可能包含中文等非 ASCII 字符，URL 中需 `encodeURIComponent`，服务端需 `decodeURIComponent`。
- **代价**：用户改名后旧分享链接失效（回落到默认空间），可接受。

### 9.2 实现方式：页面路由 + 中间件按路径/Header 解析身份（URL 保留）

不使用「服务端路由 + 302 重定向」（那样地址栏会回到 `/`），改为：

1. `nuxt.config.ts` 通过 `pages:extend` 注册路由 `/u/:username`，复用首页组件 `app/pages/index.vue`（地址栏保留 `/u/<username>`）。
2. 中间件 `server/middleware/auth.ts` 解析显式公开空间：
   - 页面请求路径 `/u/<username>`；或
   - SSR 内部请求透传的 `x-view-username` header；
   - 合法时写入 `public_user_id` cookie（存 user id），作为当前浏览身份。
3. SSR 首屏：`app/layouts/default.vue` 在服务端把 `route.params.username` 作为 `x-view-username` 透传给内部 `/api/auth/me` 与数据请求，保证首屏即正确身份（无闪烁）。
4. 客户端切换：`AppHeader` 点击公开账号时 `window.location.href = '/u/<username>'` 做**整页跳转**；`index.vue` 监听 `route.params.username` 作为客户端兜底调用 `switchPublicUserByName`。
5. 「返回我的账号」清除 cookie 后整页跳回 `/`。

> `public_user_id` 仍存 **user id**，语义不变；URL 只负责「username → id」的解析，两层身份与切换逻辑不受影响。

### 9.3 与「两层身份」的关系

URL 只是**选择公开账号**的一种入口，最终都落到 `public_user_id` cookie，复用第二~四节机制：

- **未登录**：直达该公开空间，等同于现在手动切换。
- **已登录**：直达时 session 保留，进入「浏览该公开空间」状态（只读），`sessionUser` 仍在，可点「返回我的账号」清 cookie。
- 返回自己：删除 `public_user_id`（`switchToSelf`）。

选中的来源优先级：

```
/u 路由写入的 cookie > public_user_id cookie > 默认公开用户 > 第一个公开用户
```

### 9.4 校验复用

把「公开且未禁用」的校验抽成工具函数，供中间件与 `/u` 路由共用：

- `findValidPublicUserById(id)`
- `findValidPublicUserByUsername(username)`

避免逻辑重复。

### 9.5 交互增强（可选）

- 浏览公开空间时，下拉里提供**「复制分享链接」**，生成 `/u/<username>`（`encodeURIComponent`）。
- 直达非法 username 时前端可 toast 提示「该公开空间不存在」，再由重定向回落到默认。

### 9.6 边界与安全

1. 只接受 `is_public=1 AND is_disabled=0`，**不能**借 URL 访问非公开账号。
2. 已登录管理员走 `/u/<username>` 后，管理接口被拦（只读），切回自己即可恢复——与前面设计一致。
3. 重定向目标固定为站内 `/`，无开放重定向风险。
4. 用户名含中文时务必正确编码 / 解码，避免匹配失败（参考现有 `public_user_id` 中文乱码兼容逻辑 `fixMojibake`）。
5. 改名会使旧链接失效 → 回落到默认空间；如需永久链接，可后续增加「按 id 直达」作为备用（如 `/u/id/<id>`）。
6. `public_user_id` 仍由前端 JS 与服务器路由共同写入；保持非 httpOnly（`switchToSelf` 还需前端清除），风险低。

### 9.7 增量改动清单

| 文件 | 改动 |
|---|---|
| `server/routes/u/[username].get.ts` | 新增：解码 username + 校验 + setCookie + 302 |
| `server/middleware/auth.ts` | 复用 `findValidPublicUserById`（无逻辑变化） |
| `server/utils/public-user.ts`（新） | `findValidPublicUserById` / `findValidPublicUserByUsername` |
| `AppHeader.vue` | 可选：当前公开空间的「复制链接」（`/u/<username>`） |
| 前端无必须改动 | 重定向后走既有 `checkAuth` 流程 |

工作量增量：约 **1~2 小时**。

### 9.8 测试点（URL 直达）

- 未登录访问 `/u/<有效username>` → 302 到 `/`，展示该公开空间，刷新保持。
- 已登录访问 `/u/<有效username>` → 保持登录、进入只读浏览；「返回我的账号」可恢复。
- 中文用户名（URL 编码后）→ 正确匹配到对应空间。
- `/u/<无效username>` / 非公开 / 已禁用 → 回落到默认空间，不报错。
- 分享链接在无痕窗口打开 → 直达同一空间。
- SSR 首屏即为目标空间（无先默认后切换的闪烁）。

---

## 十、总体改动文件汇总

| 文件 | 改动类型 | 说明 |
|---|---|---|
| `server/middleware/auth.ts` | 修改 | 两层身份：`sessionUser` + effective `user` + `isViewingAsPublic` |
| `server/api/auth/me.get.ts` | 修改 | 返回 `user` / `sessionUser` / `isViewingAsPublic` |
| `server/api/auth/login.post.ts` | 修改 | 登录后清 `public_user_id` |
| `server/utils/public-user.ts` | 新增 | `findValidPublicUserById` / `findValidPublicUserByUsername` 校验复用 |
| `server/routes/u/[username].get.ts` | 新增 | URL 直达（按用户名）+ setCookie + 302 |
| `app/stores/app.ts` | 修改 | `sessionUser` / `isViewingAsPublic` / `switchToSelf` |
| `app/composables/useAuth.ts` | 修改 | `hasSession`、`isAuthenticated` 语义调整 |
| `app/components/layout/AppHeader.vue` | 修改 | 切换区块常显 + 「我的账号」+ 浏览中提示 + 可选复制链接 |

## 十一、优先级建议

1. 先做「两层身份」（第二~八节）——这是基础，URL 直达依赖它。
2. 再做「URL 直达」（第九节）——增量小、体验好。
3. 最后做可选增强（复制链接、toast、`/u/id/<id>` 永久链接备用）。
