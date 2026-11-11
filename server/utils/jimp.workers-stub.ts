/**
 * Cloudflare Workers 构建下的 jimp 空实现。
 *
 * jimp 1.x 的浏览器条件导出（dist/browser/index.js）只是 `export {}` 空壳，
 * Workers 构建命中该入口时 Rollup 会报 “Jimp is not exported”；而它的 Node 实现
 * 依赖 fs/path 且体积较大，不适合打进 Workers。nuxt.config.ts 仅在 CF 构建时把
 * `jimp` 别名到本文件，优化逻辑会走原有 try/catch 静默跳过压缩、原样保留图标。
 */
export const Jimp = {
  read(): never {
    throw new Error('jimp is unavailable on Cloudflare Workers')
  }
}
