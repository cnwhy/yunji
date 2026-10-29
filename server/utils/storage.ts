import { promises as fs } from 'node:fs'
import path from 'node:path'
import { getR2Bucket } from './runtime-env'

/**
 * 上传文件存储抽象
 *
 * 运行时自动选择：
 * - Cloudflare Workers（存在 UPLOADS R2 binding）→ R2 对象存储
 * - 其他环境（本地 / Docker）→ 本地磁盘 data/uploads
 *
 * 覆盖「图标上传写入」与「/uploads/* 读取」两处。
 */

const MIME_TYPES: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  ico: 'image/x-icon'
}

export interface StoredUpload {
  data: Uint8Array
  contentType: string
}

/** 本地上传目录（R2 模式下不参与读写，仅用于路径解析/降级） */
export function getUploadsDir(): string {
  return path.join(process.cwd(), 'data', 'uploads')
}

/** 当前是否使用 R2 存储 */
export function isR2Storage(): boolean {
  return Boolean(getR2Bucket())
}

/** 按扩展名推断 Content-Type */
export function getContentType(fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || ''
  return MIME_TYPES[ext] || 'application/octet-stream'
}

function toArrayBuffer(data: Uint8Array): ArrayBuffer {
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
}

/** 写入上传文件（filename 为落盘/落桶的相对文件名，如 1730000000000-ab12cd.png） */
export async function saveUpload(filename: string, data: Uint8Array, contentType?: string): Promise<void> {
  const bucket = getR2Bucket()
  if (bucket) {
    await bucket.put(filename, toArrayBuffer(data), {
      httpMetadata: {
        contentType: contentType || getContentType(filename),
        cacheControl: 'public, max-age=31536000'
      }
    })
    return
  }

  const dir = getUploadsDir()
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, filename), data)
}

/** 读取上传文件；不存在返回 null */
export async function readUpload(relativePath: string): Promise<StoredUpload | null> {
  const bucket = getR2Bucket()
  if (bucket) {
    const object = await bucket.get(relativePath)
    if (!object) return null
    return {
      data: new Uint8Array(await object.arrayBuffer()),
      contentType: getContentType(relativePath)
    }
  }

  const dir = path.resolve(getUploadsDir())
  const filePath = path.resolve(dir, relativePath)
  // 安全检查：确保解析后的路径仍在 data/uploads 内
  if (filePath !== dir && !filePath.startsWith(dir + path.sep)) return null

  try {
    const buffer = await fs.readFile(filePath)
    return { data: new Uint8Array(buffer), contentType: getContentType(relativePath) }
  } catch {
    return null
  }
}
