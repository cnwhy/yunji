import type { H3Event } from 'h3'
import { useEvent } from 'nitropack/runtime'
import type {
  CloudflareEnv,
  CloudflareExecutionContext,
  CloudflareRequestContext,
  HyperdriveBinding,
  R2BucketBinding
} from '../types/cloudflare'

/**
 * 运行时环境读取层
 *
 * Workers 上的 binding（Hyperdrive / R2）只有请求级才能拿到（event.context.cloudflare.env），
 * 无法通过模块加载期的 process.env 读取。因此所有与部署环境相关的配置都统一走本模块，
 * 由调用方在请求期/使用时读取，避免模块级缓存。
 */

interface NitroEventContext {
  cloudflare?: CloudflareRequestContext
}

interface GlobalWithEnv {
  __env__?: CloudflareEnv
}

/** 取当前请求事件（非请求上下文下返回 undefined，不抛错） */
export function getCurrentEvent(): H3Event | undefined {
  try {
    const event = useEvent()
    return (event as H3Event | undefined) ?? undefined
  } catch {
    // 非请求上下文（Cron / Queue / 启动期）或未启用 asyncContext
    return undefined
  }
}

/** 取 Cloudflare 平台上下文（含 env 与 ctx） */
export function getCloudflareContext(event?: H3Event): CloudflareRequestContext | undefined {
  const fromEvent = (event?.context as unknown as NitroEventContext | undefined)?.cloudflare
  if (fromEvent?.env) return fromEvent

  // Nitro 的 cloudflare preset 会在每次调用时写入 globalThis.__env__，
  // 覆盖 scheduled / queue 等无 event 的场景。
  const fromGlobal = (globalThis as GlobalWithEnv).__env__
  if (fromGlobal) return { env: fromGlobal }

  return undefined
}

/** 当前是否运行在 Cloudflare Workers 上 */
export function isWorkersRuntime(event?: H3Event): boolean {
  return Boolean(getCloudflareContext(event))
}

/**
 * 是否运行在 Cloudflare Workers 上（不依赖请求上下文）
 *
 * 插件初始化、模块级判断等「请求前」时机也能用：workerd 的 navigator.userAgent
 * 固定为 Cloudflare-Workers。
 */
export function isCloudflareWorkerRuntime(event?: H3Event): boolean {
  if (getCloudflareContext(event)) return true
  const nav = (globalThis as { navigator?: { userAgent?: string } }).navigator
  return typeof nav?.userAgent === 'string' && nav.userAgent === 'Cloudflare-Workers'
}

/** binding / 变量集合（Workers 专属，Node/Docker 下为 undefined） */
export function getCloudflareEnv(event?: H3Event): CloudflareEnv | undefined {
  return getCloudflareContext(event)?.env
}

/** Workers 执行上下文（用于 waitUntil 释放连接） */
export function getCloudflareExecutionContext(event?: H3Event): CloudflareExecutionContext | undefined {
  return getCloudflareContext(event)?.context
}

/** Hyperdrive binding */
export function getHyperdriveBinding(event?: H3Event): HyperdriveBinding | undefined {
  const hyperdrive = getCloudflareEnv(event)?.HYPERDRIVE
  if (hyperdrive && typeof hyperdrive.connectionString === 'string' && hyperdrive.connectionString) {
    return hyperdrive
  }
  return undefined
}

/** R2 桶 binding（默认 UPLOADS） */
export function getR2Bucket(bindingName = 'UPLOADS', event?: H3Event): R2BucketBinding | undefined {
  const bucket = getCloudflareEnv(event)?.[bindingName]
  if (bucket && typeof (bucket as R2BucketBinding).put === 'function') {
    return bucket as R2BucketBinding
  }
  return undefined
}

/**
 * 读取运行时变量：优先 binding env（Workers），回退 process.env（Node/Docker）
 *
 * 每次调用都实时读取，不做模块级缓存 —— Workers 下 process.env 可能不含 binding。
 */
export function readRuntimeVar(key: string, event?: H3Event): string | undefined {
  const fromEnv = getCloudflareEnv(event)?.[key]
  if (typeof fromEnv === 'string' && fromEnv !== '') return fromEnv

  const fromProcess =
    typeof process !== 'undefined' && process.env ? (process.env as Record<string, string | undefined>)[key] : undefined
  return fromProcess !== undefined && fromProcess !== '' ? fromProcess : undefined
}

/** 读取布尔型运行时变量 */
export function readRuntimeFlag(key: string, defaultValue = false, event?: H3Event): boolean {
  const raw = readRuntimeVar(key, event)?.toLowerCase()
  if (raw === undefined) return defaultValue
  return raw === '1' || raw === 'true' || raw === 'yes' || raw === 'on'
}
