import { defineEventHandler, setResponseHeader } from 'h3'

/**
 * 声明所需的客户端提示（Client Hints）。
 *
 * 浏览器在收到 Accept-CH 后，会在后续请求中携带
 * Sec-CH-Prefers-Color-Scheme，从而让 SSR 在首屏渲染时就能确定系统明暗偏好，
 * 避免「先渲染亮色、hydration 后再切暗色」的闪烁（FOUC）。
 *
 * Critical-CH 会让浏览器在首次导航未携带该提示时自动重试一次并补齐提示，
 * 使首次访问也能生效；不支持的浏览器会忽略它，自动回退到客户端的
 * prefers-color-scheme 判断。
 *
 * 注意：客户端提示仅在安全上下文（HTTPS / localhost）下由浏览器发送。
 */
export default defineEventHandler((event) => {
  setResponseHeader(event, 'Accept-CH', 'Sec-CH-Prefers-Color-Scheme')
  setResponseHeader(event, 'Critical-CH', 'Sec-CH-Prefers-Color-Scheme')
})
