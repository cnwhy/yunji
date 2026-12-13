// https://nuxt.com/docs/api/configuration/nuxt-config
import { fileURLToPath } from 'node:url'
import terser from '@rollup/plugin-terser'

// 是否为 Cloudflare Workers 构建目标。
// Workers 运行时没有 undici 的 dispatcher，也无法忽略自签证书，且出口 IP 易被目标站点风控，
// 服务端抓图标成功率明显低于浏览器端，因此该构建下默认优先走浏览器端获取站点图标。
const isCloudflareWorkersBuild =
  process.env.CF_WORKERS === '1' || (process.env.NITRO_PRESET ?? '').startsWith('cloudflare')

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
      useIconifyProxy: false, // 是否启用本地反代
      // 站点图标获取来源默认值（server | browser）
      // - Cloudflare Workers 构建：browser（服务端抓取在 Workers 上受限，优先浏览器端）
      // - 本地 / Docker 构建：server（与历史行为一致）
      // 可被 NUXT_PUBLIC_ICON_SOURCE_DEFAULT 覆盖；用户手动切换后以 localStorage 为准
      iconSourceDefault: isCloudflareWorkersBuild ? 'browser' : 'server'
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
    resolve: {
      alias: {
        // vuedraggable 4.x 的 dist（package.json 的 main/module）是 webpack 打包产物，
        // 内联了一整套 core-js 及 webpack 的 global shim：
        //   g = (function(){ return this })(); try { g = g || new Function("return this")() } catch {}
        // 严格模式 this 为 undefined，而 workerd 禁止 eval，最终 global 变成 undefined，
        // 该库再读取 global.console 就抛 TypeError，导致 Workers 上 SSR 全站 500。
        // 改为直接引用其源码（无 core-js、无 global shim），仅依赖 sortablejs。
        vuedraggable: fileURLToPath(
          new URL('./node_modules/vuedraggable/src/vuedraggable.js', import.meta.url)
        )
      }
    },
    ssr: {
      // 强制打包（不外部化），确保 SSR 侧也走上面的源码别名
      noExternal: ['vuedraggable']
    },
    // Workers 运行时没有 Node 的 `global` 对象：源码 util/console.js 在无 window 时
    // 读取 `global.console`，统一把 global 标识符指向 globalThis，Node / 浏览器语义不变。
    define: {
      global: 'globalThis'
    },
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

  // Nitro：WebSocket + 按需启用 Cloudflare Workers 构建
  nitro: {
    experimental: {
      websocket: true,
      // Workers 下需要通过请求级 async context（useEvent）读取 binding；
      // Node/Docker 下同样生效但无副作用，保证两套环境共用一份代码。
      asyncContext: true
    },
    // 仅显式设置 CF_WORKERS=1 时才切到 Cloudflare 构建，
    // 本地 npm run dev / Docker 构建仍走默认 node-server preset，行为不变。
    // （也可直接用 NITRO_PRESET=cloudflare_module 触发，Nitro 原生支持）
    preset: process.env.CF_WORKERS === '1' ? 'cloudflare_module' : undefined,
    // jimp 的 browser 条件导出是空壳（export {}），Workers 构建打包会报 Jimp 未导出；
    // 且其 Node 实现依赖 fs/path、体积偏大，不适合 Workers。CF 构建改用空实现，
    // 图标压缩由 icon-to-dataurl 的 try/catch 静默跳过。
    alias: isCloudflareWorkersBuild
      ? {
          jimp: fileURLToPath(new URL('./server/utils/jimp.workers-stub.ts', import.meta.url))
        }
      : {},
    // Workers 构建（CF_WORKERS=1）时移除 server 产物中的全部 console/debugger 语句。
    // 注意：Nitro 服务端打包不走 vite.build.terserOptions，且其内置 minify 的
    // terser 参数是硬编码的（不读 nitro.terser），所以这里直接挂自定义 terser 插件。
    // 本地 npm run dev / Docker 构建不注入该插件，日志完整可查。
    minify: false,
    rollupConfig: {
      plugins:
        process.env.CF_WORKERS === '1'
          ? [
              terser({
                compress: {
                  drop_console: true,
                  drop_debugger: true,
                  passes: 2
                },
                format: { comments: false },
                mangle: { keep_fnames: true, keep_classnames: true }
              }) as any
            ]
          : []
    },
    cloudflare: {
      // Workers 需要 Node.js API 兼容（postgres.js / node:* 模块）
      nodeCompat: true,
      // 部署配置以仓库根目录 wrangler.jsonc 为唯一来源，不在 .output 内重复生成
      deployConfig: false
    },

    // 公共目录（/bg-images、/logo.svg 等）构建期预压缩：命中时直接返回 .br / .gz，
    // 省掉运行期压缩的 CPU。SSR 生成的 HTML 不受影响（见 server/plugins/ssr-gzip.server.ts）。
    compressPublicAssets: {
      gzip: true,
      brotli: true
    }
  }
})
