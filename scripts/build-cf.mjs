/**
 * Cloudflare Workers 构建入口（跨平台，不依赖 cross-env）
 *
 * 设置 Nitro preset 为 cloudflare_module，输出 .output/server/index.mjs + .output/public，
 * 之后即可用 wrangler deploy 部署（配置见仓库根目录 wrangler.jsonc）。
 *
 * 本地 npm run build / npm run dev / Docker 不经过本脚本，仍使用默认 node-server preset。
 */
import { spawnSync } from 'node:child_process'

const result = spawnSync('npx', ['nuxi', 'build'], {
  stdio: 'inherit',
  shell: true,
  env: {
    ...process.env,
    CF_WORKERS: '1',
    NITRO_PRESET: 'cloudflare_module'
  }
})

process.exit(result.status ?? 1)
