# Cloudflare Workers 部署说明（Hyperdrive + R2）

本文档说明云笈（yunji）的三驱动共存架构，以及在 Cloudflare Workers 上使用 **Hyperdrive（PostgreSQL）+ R2（对象存储）** 的部署方式。

> 结论先行：默认行为不变。不设置任何新变量时，本地开发与 Docker 部署仍是 `sqlite` + 本地 `data/uploads`。Workers 部署通过独立构建入口与 `wrangler.jsonc` 启用。

## 1. 三驱动共存

通过环境变量 `DB_DRIVER` 切换（请求级/惰性读取，不在模块加载期锁定）：

| `DB_DRIVER` | 数据库实现 | 连接生命周期 | 典型部署 |
|---|---|---|---|
| `sqlite`（默认） | `better-sqlite3` 文件 | 进程级单例 | 本地 `npm run dev`、Docker |
| `postgres` | `postgres.js` 直连 | 进程级单例（`max` 默认 10，可配 `PG_MAX_CONNECTIONS`） | VPS / 自建服务器 / Docker + Supabase |
| `hyperdrive` | `postgres.js` + Hyperdrive binding | **请求级创建**，请求结束 `ctx.waitUntil` 释放 | Cloudflare Workers |

未设置 `DB_DRIVER` 时的回退顺序：`DB_TYPE` → `DATABASE_URL` 协议（`postgres://` 判定为 postgres）→ `sqlite`。旧配置无需改动即可继续工作。

### Hyperdrive 固定连接参数

```ts
postgres(connectionString, {
  max: 5,            // Workers 单次调用外部连接上限为 6
  fetch_types: false, // 无数组类型列，省一次 pg_catalog 往返
  prepare: true       // Hyperdrive 事务池化下必须开启，否则可能间歇挂起
})
```

- 已**删除**原先基于端口 `:6543` 的 Supavisor `isTransactionModePooler` 自动探测逻辑；如确需关闭预处理语句，请显式设置 `PG_PREPARE=false`。
- 连接串主机名不能是 IP（Hyperdrive 会用域名解析），Supabase 免费项目默认仅 IPv6，直连需开启 IPv4 附加包。

### 请求级客户端与释放

- `server/db/client.ts` 的 `getMainDb()` / `getSessionDb()` 在 `hyperdrive` 模式下按请求创建客户端并缓存到请求上下文；
- `server/plugins/request-db.server.ts` 在响应后（`afterResponse`）调用 `disposeRequestDb()` 释放连接，并交给 `ctx.waitUntil`；
- 事务统一走 `runInTransaction()`，内部按驱动分流（sqlite 用 `db.transaction`，postgres/hyperdrive 用 `sql.begin`）。

## 2. 存储抽象（本地 fs / R2 自动选择）

`server/utils/storage.ts` 提供统一入口，调用方不感知运行环境：

| 函数 | 行为 |
|---|---|
| `saveUpload(key, data, contentType)` | 存在 `UPLOADS`（R2 binding）时写 R2，否则写 `data/uploads`（或 `UPLOADS_DIR`） |
| `readUpload(key)` | R2 走 `get()`，本地走 `fs.readFile` |
| `deleteUpload(key)` | 同上分流 |
| `isR2Storage()` | 当前是否 R2 模式 |

使用方：`server/api/upload-image.post.ts`（写入）、`server/api/uploads/[...name].ts`（读取 `/uploads/*`）。

## 3. 环境变量

### Workers 模式（`wrangler.jsonc` → `vars`）

| 变量 | 值 | 说明 |
|---|---|---|
| `DB_DRIVER` | `hyperdrive` | 使用 Hyperdrive binding |
| `NUXT_PUBLIC_SITE_URL` | 可选，可留空 | 当前代码未读取该值，Cookie 走 host-only；仅在未来接入绝对链接 / OG 分享时需要 |
| `PG_MAX_CONNECTIONS` | 不需要 | Hyperdrive 模式下固定 `max: 5` |

`DATABASE_URL` **不要**在 Workers 上配置，连接串由 `HYPERDRIVE` binding 注入。

### 本地 / Docker（保持不变）

| 变量 | 默认值 |
|---|---|
| `DB_DRIVER` | `sqlite`（不配即可） |
| `DB_FILE_PATH` | `data/navigation.db` |
| `SESSION_DB_FILE_PATH` | `data/sessions.db` |
| `UPLOADS_DIR` | `data/uploads` |

完整变量表见 `.env.example` 与 [README 环境变量章节](../README.md#环境变量)。

## 4. Binding 类型声明

项目未引入 `@cloudflare/workers-types`（避免污染 Node 环境的全局类型），改用最小声明 `server/types/cloudflare.ts`：

- `HyperdriveBinding`：`{ connectionString: string }`
- `R2BucketBinding`：`put` / `get` / `head` / `delete`
- `CloudflareExecutionContext`：`waitUntil` / `passThroughOnException`
- `CloudflareRequestContext`：`{ env, context?, request? }`

读取统一走 `server/utils/runtime-env.ts`：`getCloudflareEnv()` / `getHyperdriveBinding()` / `getR2Bucket()` / `readRuntimeVar()`，全部**每次实时读取**，不做模块级缓存。

## 5. 构建与部署

```bash
# 1) 创建资源（本项目已创建：Hyperdrive 449bd35b5a4046328f5c96bf66e074e4 / R2 桶 yunji）
npx wrangler r2 bucket create yunji
npx wrangler hyperdrive create yunji-db --connection-string="postgres://<user>:<pass>@<host>:5432/postgres"

# 2) wrangler.jsonc 中的 hyperdrive id 与 r2 bucket_name 已填好，无需再改

# 3) 构建 + 部署
npm run build:cf
npx wrangler deploy
```

`npm run build:cf` 实际调用 `scripts/build-cf.mjs`，注入 `CF_WORKERS=1` 与 `NITRO_PRESET=cloudflare_module`；
`nuxt.config.ts` 仅在 `CF_WORKERS=1` 时切换 `nitro.preset`，并开启 `nitro.experimental.asyncContext`（请求上下文依赖于此）。

`wrangler.jsonc` 关键片段：

```jsonc
{
  "main": "./.output/server/index.mjs",
  "compatibility_flags": ["nodejs_compat"],
  "assets": { "directory": "./.output/public", "binding": "ASSETS" },
  "vars": { "DB_DRIVER": "hyperdrive" },
  "hyperdrive": [{ "binding": "HYPERDRIVE", "id": "449bd35b5a4046328f5c96bf66e074e4", "caching": { "disabled": true } }],
  "r2_buckets": [{ "binding": "UPLOADS", "bucket_name": "yunji" }]
}
```

`nodejs_compat` 必须开启（postgres.js 依赖 `node:net` / `node:tls` / `node:crypto`）。

## 6. 已知限制

1. **Session 定时清理**：Workers 无常驻定时器，`server/plugins/session-cleanup.server.ts` 在 Workers 运行时自动跳过；需清理请配置 Cron Trigger 调用清理接口。
2. **`.db` 全库备份**：`/api/backup` 的 SQLite 快照依赖文件系统，仅 `sqlite` 模式可用；Postgres / Hyperdrive 请使用 JSON 备份与恢复。
3. **数据表初始化**：`hyperdrive` 模式首次连接会执行 PostgreSQL 版 DDL（`server/db/bootstrap/pg.ts`），请确保源库用户拥有建表权限。
4. **WebSocket 路由**：`/api/icon-to-dataurl/ws` 在 Workers 上不可用，前端已按 HTTP 降级处理。
5. **`better-sqlite3` 在 Workers 中不生效**：`cloudflare_module` preset 会用 unenv 空桩替换原生模块；Workers 部署必须使用 `DB_DRIVER=hyperdrive`（或后续接入 D1 驱动）。
6. **Hyperdrive 查询缓存**：默认对 `SELECT` 有约 60 秒缓存，写后读需要强一致时请自行规避（如写入后重定向到不同路径或短暂 bypass）。

## 7. 验证结果（本次改造）

| 验证项 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `npx tsc --noEmit` | 通过（0 error） |
| 默认构建（node-server） | `npm run build` | 通过 |
| 默认运行冒烟 | `node .output/server/index.mjs` | `GET /api/setup/status` → 200 `{"needsSetup":false,...}`；`GET /` → 200 |
| Workers 构建 | `npm run build:cf` | 通过，产物 `.output/server/index.mjs`（worker 入口）+ `.output/public` |
| 产物核查 | grep | 已包含 Hyperdrive 分支代码；`isTransactionModePooler` 已消失 |

未执行：真实 Cloudflare 账号部署（需要 Hyperdrive ID、R2 桶与线上 PostgreSQL）。
