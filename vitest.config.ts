import { defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 120_000,
    // API 测试通过 @nuxt/test-utils 启动独立的 Nuxt 服务，
    // 多个文件并行会各自构建/启动实例，串行执行避免资源竞争
    fileParallelism: false
  }
})
