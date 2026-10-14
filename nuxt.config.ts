// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'

export default defineNuxtConfig({
  compatibilityDate: '2024-11-01',
  devtools: { enabled: true },
  sourcemap: {
    server: false,
    client: false
  },
  
  // 启用 SSR
  ssr: true,

  // 开发模式监听所有网卡，允许局域网设备访问
  devServer: {
    host: '0.0.0.0'
  },
  
  // 运行时配置
  runtimeConfig: {
    public: {
      siteUrl: 'http://localhost:3000',
      iconifyApiUrl: '', // 自定义 Iconify API 地址
      useIconifyProxy: false // 是否启用本地反代
    }
  },
  
  // CSS
  css: ['~/assets/scss/main.scss'],
  
  // 模块
  modules: [
    '@pinia/nuxt'
  ],
  
  // 组件自动导入（Nuxt 4 默认启用）
  components: true,
  
  // App 配置
  app: {
    head: {
      title: '云笈 - 导航管理器',
      link: [
        { rel: 'icon', type: 'image/svg+xml', href: '/logo.svg' }
      ],
      meta: [
        { charset: 'utf-8' },
        { name: 'viewport', content: 'width=device-width, initial-scale=1' },
        { name: 'description', content: '云笈 - 一个现代化的动态导航管理工具，收藏珍贵网络资源的数字书箱' }
      ]
    }
  },
  
  // Vite 配置 - 生产环境移除 debug 代码
  vite: {
    build: {
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,  // 移除 console.log
          drop_debugger: true  // 移除 debugger
        }
      }
    }
  },

  // 路由扩展：/u/<username> 复用首页组件（地址栏保留该 URL）
  hooks: {
    'pages:extend'(pages) {
      pages.push({
        name: 'public-space',
        path: '/u/:username',
        file: fileURLToPath(new URL('./app/pages/index.vue', import.meta.url))
      })
    }
  },

  // Nitro：启用 WebSocket 支持（/api/icon-to-dataurl/ws 依赖）
  nitro: {
    experimental: {
      websocket: true
    }
  }
})
