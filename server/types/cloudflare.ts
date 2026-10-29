/**
 * Cloudflare Workers 运行时 binding 的最小化类型声明
 *
 * 本项目不引入 @cloudflare/workers-types（避免污染 Node 环境下的全局类型），
 * 只声明实际用到的 binding 结构。若后续安装了 workers-types，可直接替换本文件。
 */

/** Hyperdrive binding（PostgreSQL 连接池） */
export interface HyperdriveBinding {
  connectionString: string
}

/** R2 对象（get 返回） */
export interface R2ObjectBodyLike {
  key: string
  size: number
  etag?: string
  httpEtag?: string
  arrayBuffer(): Promise<ArrayBuffer>
  text(): Promise<string>
}

/** R2 存储桶 binding */
export interface R2BucketBinding {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | ReadableStream | string | null,
    options?: {
      httpMetadata?: { contentType?: string; cacheControl?: string }
      customMetadata?: Record<string, string>
    }
  ): Promise<unknown>
  get(key: string): Promise<R2ObjectBodyLike | null>
  head(key: string): Promise<unknown>
  delete(key: string | string[]): Promise<void>
}

/** Workers 执行上下文（ctx） */
export interface CloudflareExecutionContext {
  waitUntil(promise: Promise<unknown>): void
  passThroughOnException?(): void
}

/**
 * 部署时注入的 binding / 变量集合
 *
 * - HYPERDRIVE：wrangler `hyperdrive` 段声明的 binding（runtime 注入，不进 process.env）
 * - UPLOADS：wrangler `r2_buckets` 段声明的 R2 桶 binding
 * - 其余为普通变量（同时也会出现在 process.env 中）
 */
export interface CloudflareEnv {
  HYPERDRIVE?: HyperdriveBinding
  UPLOADS?: R2BucketBinding
  DB_DRIVER?: string
  DB_TYPE?: string
  DATABASE_URL?: string
  PG_MAX_CONNECTIONS?: string
  PG_PREPARE?: string
  DB_FILE_PATH?: string
  SESSION_DB_FILE_PATH?: string
  [key: string]: unknown
}

/** Nitro 在 event.context.cloudflare 上挂载的平台信息 */
export interface CloudflareRequestContext {
  request?: Request
  env: CloudflareEnv
  context?: CloudflareExecutionContext
  url?: URL
  cf?: unknown
}
