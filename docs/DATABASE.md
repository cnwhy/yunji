# 数据库配置指南

云笈通过 [Drizzle ORM](https://orm.drizzle.team/) 支持多种数据库：

- **SQLite**（默认）：本地文件，零配置，适合个人自部署
- **PostgreSQL / Supabase**：适合云端部署、多实例或托管场景

两种模式使用同一套仓储层代码，切换只需修改环境变量，无需改代码。

## 环境变量

| 变量名 | 说明 | 默认值 |
|--------|------|--------|
| `DB_DRIVER` | 运行模式：`sqlite` / `postgres` / `hyperdrive` | `sqlite` |
| `DB_TYPE` | 旧变量，仍兼容：`sqlite` / `postgres` / `postgresql` / `supabase` | 自动推断（见下） |
| `DATABASE_URL` | PostgreSQL 连接串（`postgres` 模式必填；`hyperdrive` 模式由 binding 注入） | 无 |
| `DB_FILE_PATH` | SQLite 主库文件路径 | `data/navigation.db` |
| `SESSION_DB_FILE_PATH` | SQLite 会话库文件路径 | `data/sessions.db` |
| `PG_MAX_CONNECTIONS` | PostgreSQL 连接池大小（`postgres` 模式） | `10` |
| `PG_PREPARE` | 是否启用预处理语句（`postgres` 模式） | `true` |

### 方言判定规则

1. `DB_DRIVER` 显式指定时优先生效，取值为 `sqlite` / `postgres` / `hyperdrive`
2. 未设置 `DB_DRIVER` 时，`DB_TYPE` 生效（`postgres` / `postgresql` / `supabase` 均视为 postgres 方言）
3. 再回退：若 `DATABASE_URL` 以 `postgres://` 或 `postgresql://` 开头则使用 postgres 方言
4. 其余情况默认 sqlite（本地开发 / Docker 的默认行为，与旧版本一致）

> 所有判定均为**惰性/请求级**读取，不在模块加载期缓存，因此同一份构建产物可通过环境变量切换模式（Workers 上 binding 只能请求期读取）。

### 方言差异

| | SQLite | PostgreSQL |
|---|---|---|
| 主数据存储 | `data/navigation.db` 文件 | 数据库 `public` schema |
| 会话存储 | 独立文件 `data/sessions.db` | 复用主库（`sessions` 表） |
| 备份格式 | `.db` 文件快照（默认）或 JSON | 仅 JSON |
| 初始化 | 首次运行自动建表 | 首次连接自动建表 |

> 注意：PostgreSQL 模式下用户上传的文件默认仍保存在本地磁盘（`data/uploads`），Docker 部署时数据卷依然需要挂载。若部署在 Cloudflare Workers 并绑定 R2 桶（`UPLOADS`），上传与 `/uploads/*` 读取会自动改用 R2，无需额外配置。

## Supabase 接入

1. 创建 Supabase 项目后，在 **Project Settings → Database → Connection string** 选择 **Connection pooling**（Supavisor）连接串，形如：

   ```
   postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:5432/postgres
   ```

   将 `<password>`（或 `[YOUR-PASSWORD]`）替换为数据库密码。

2. 配置环境变量并重启：

   ```bash
   DB_DRIVER=postgres
   DATABASE_URL=postgres://postgres.<project-ref>:<password>@aws-0-<region>.pooler.supabase.com:6543/postgres
   ```

3. 首次访问进入初始化引导页，创建管理员账号即可。

### 端口选择说明

Supavisor 提供两种模式，云笈均兼容：

- **`5432`（Session 模式）**：连接与 PostgreSQL 会话一一绑定，支持预编译语句
- **`6543`（Transaction 模式）**：轻量连接池，Serverless / 容器部署推荐，预编译语句支持受限

预编译语句默认开启（`PG_PREPARE` 默认 `true`），与 Hyperdrive 的强要求保持一致。项目**不再根据端口号自动推断**池化模式；若在 `6543` 上遇到预处理语句相关错误，请显式设置：

```bash
PG_PREPARE=false
```

> 使用 Cloudflare Workers + Hyperdrive 时，`prepare` 必须为 `true`（由驱动内部固定），不要设置 `PG_PREPARE=false`。详见 [CLOUDFLARE.md](CLOUDFLARE.md)。

自建 PostgreSQL 同样支持，直接填入连接串即可：

```bash
DB_TYPE=postgres
DATABASE_URL=postgres://user:password@localhost:5432/yunji
```

## 备份与恢复

备份为双轨制，按当前方言自动选择：

- **SQLite 模式**：默认通过 `VACUUM INTO` 导出 `.db` 文件快照，恢复时整体替换数据库文件（原子的、包含全库）；也可通过 `/api/backup?format=json` 下载 JSON 格式
- **Postgres / Supabase 模式**：导出 JSON 备份（`format: "yunji-backup"`，v2 包含全部 7 张表的数据，含每个空间自己的 `user_settings`），恢复时在事务内清空并重建数据；v1 旧备份仍可恢复，缺少的空间设置会回落到全局默认值

恢复时自动识别上传的文件格式（SQLite 魔数 / JSON），Postgres 模式下上传 `.db` 文件会被拒绝并提示改用 JSON 备份。

## 从 SQLite 迁移到 PostgreSQL / Supabase

1. 在原 SQLite 实例上，登录管理员 → 系统管理 → 备份数据，选择 **JSON 格式下载**（或访问 `/api/backup?format=json`）
2. 按上文配置 `DB_TYPE` / `DATABASE_URL`，重启服务
3. 首次访问会进入初始化引导页，选择 **导入备份**，上传刚才的 JSON 文件
   - 若目标库已初始化，则管理员登录 → 系统管理 → 恢复数据，上传 JSON 文件
4. 恢复完成后所有用户、分类、站点数据与原库一致，使用原账号密码登录

反向（Postgres → SQLite）同理：先在 Postgres 模式导出 JSON，再在 SQLite 模式导入。

## 架构说明

数据库相关代码位于 `server/db/`，按层划分：

```
server/db/
├── dialect.ts          # 方言判定（仅读环境变量）
├── schema/
│   ├── sqlite.ts       # SQLite 表定义（better-sqlite3）
│   ├── pg.ts           # PostgreSQL 表定义（postgres.js）
│   └── index.ts        # 运行时按方言导出表对象
├── bootstrap/          # 建表 / 列升级（幂等）
└── client.ts           # 连接管理、跨方言事务、备份导出入口
server/db/repositories/ # 业务查询（users/categories/sites/...），全部 async
```

关键设计：

- **统一类型**：仓储代码统一以 SQLite schema 类型（`MainDb`）编写，Postgres 实例运行时 cast 接入 —— 两种方言的 Drizzle 查询构造器 API 兼容
- **行结构兼容**：schema 属性名与旧版裸 SQL 的列名一致（snake_case），前端无需改动
- **跨方言事务**（`runInTransaction`）：Postgres 使用 drizzle 原生事务；SQLite 因 better-sqlite3 不支持 async 事务回调，在共享连接上手动 `BEGIN` / `COMMIT`。SQLite 事务回调内不要执行真正的异步 I/O（网络请求、定时器等）
- **会话**：SQLite 使用独立 sessions 库文件；Postgres 复用主库
