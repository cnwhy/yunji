import { describe, it, expect } from 'vitest'
import { extractIcon, resolveUrl } from '../shared/utils/icon-extract'

const base = new URL('https://example.com/')

describe('resolveUrl', () => {
  it('绝对 URL 原样返回', () => {
    expect(resolveUrl('https://cdn.example.com/favicon.ico', base)).toBe('https://cdn.example.com/favicon.ico')
  })

  it('相对 URL 基于基准解析', () => {
    expect(resolveUrl('/icons/favicon-64.png', base)).toBe('https://example.com/icons/favicon-64.png')
    expect(resolveUrl('icons/favicon.png', base)).toBe('https://example.com/icons/favicon.png')
  })

  it('data URL 直接透传', () => {
    const data = 'data:image/svg+xml,%3csvg%3e'
    expect(resolveUrl(data, base)).toBe(data)
  })

  it('空值与无效 URL 返回 null', () => {
    expect(resolveUrl('', base)).toBeNull()
    expect(resolveUrl('   ', base)).toBeNull()
    expect(resolveUrl('http://', base)).toBeNull()
  })
})

describe('extractIcon', () => {
  it('提取带引号的 icon href', () => {
    const html = '<html><head><link rel="icon" href="/icons/favicon-64.png"></head></html>'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/icons/favicon-64.png' })
  })

  it('提取绝对地址的 icon', () => {
    const html = '<link rel="icon" href="https://static.example.com/favicon.ico">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://static.example.com/favicon.ico' })
  })

  it('data URL 内部含未编码单引号时不截断（nitro.build 回归）', () => {
    const dataUrl = "data:image/svg+xml,%3csvg%20width='40'%20height='40'%20viewBox='0%200%2040%2040'%3e%3cpath%20d='M1%202'/%3e%3c/svg%3e"
    const html = `<link rel="icon" href="${dataUrl}" type="image/svg+xml">`
    const result = extractIcon(html, base)
    // 关键断言：完整取到以 SVG 闭合结尾（此前被截断在 width= 后）
    expect(result.icon).toBe(dataUrl)
    expect(result.icon).toMatch(/%3c\/svg%3e$/)
  })

  it('无引号属性可提取（kubernetes.io 回归）', () => {
    const html = '<link rel=icon type=image/png sizes=64x64 href=/icons/favicon-64.png>'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/icons/favicon-64.png' })
  })

  it('shortcut icon 识别但优先级垫底', () => {
    const html = `
      <link rel="shortcut icon" type=image/png href=/images/kubernetes.png>
      <link rel=icon type=image/png sizes=64x64 href=/icons/favicon-64.png>
    `
    // shortcut icon 最多 50 分，favicon-64（png + sizes）胜出
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/icons/favicon-64.png' })
  })

  it('alternate icon 识别', () => {
    const html = '<link rel="alternate icon" href="/icons/favicon.ico">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/icons/favicon.ico' })
  })

  it('apple-touch-icon 识别并加分', () => {
    const html = `
      <link rel=icon href=/icons/favicon-16.png>
      <link rel=apple-touch-icon-180x180 href=/icons/apple-touch-icon-180x180.png>
    `
    expect(extractIcon(html, base).icon).toBe('https://example.com/icons/apple-touch-icon-180x180.png')
  })

  it('跳过 mask-icon 与 manifest，回退默认 favicon.ico', () => {
    const html = `
      <link rel="mask-icon" href="/safari-pinned-tab.svg">
      <link rel="manifest" href="/manifest.webmanifest">
    `
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.ico' })
  })

  it('sizes 影响 PNG 优先级（无引号属性也生效）', () => {
    const html = `
      <link rel=icon href=/icons/favicon-16.png sizes=16x16>
      <link rel=icon href=/icons/favicon-64.png sizes=64x64>
    `
    expect(extractIcon(html, base, 64)).toEqual({ icon: 'https://example.com/icons/favicon-64.png' })
  })

  it('SVG 优先于 PNG', () => {
    const html = '<link rel="icon" href="/favicon.svg"><link rel="icon" href="/favicon-64.png">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.svg' })
  })

  it('ICO 低于 PNG', () => {
    const html = '<link rel="icon" href="/favicon.ico"><link rel="icon" href="/favicon.png">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.png' })
  })

  it('空 data URL（data:;base64,=）跳过，回退默认 favicon.ico（36kr 回归）', () => {
    const html = '<link rel="icon" href="data:;base64,=">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.ico' })
  })

  it('空 data URL 不抢占有效候选', () => {
    const html = '<link rel="icon" href="data:;base64,="><link rel="icon" href="/favicon.svg">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.svg' })
  })

  it('data URL 优先于远程图标', () => {
    const data = 'data:image/svg+xml,%3csvg%3e'
    const html = `<link rel="icon" href="${data}"><link rel="icon" href="/favicon.png">`
    expect(extractIcon(html, base)).toEqual({ icon: data })
  })

  it('href 带 query 参数不误判无扩展名（tigerdata 回归）', () => {
    const html = '<link rel="icon" href="/icon.ico?1fba71913669969d" type="image/x-icon" sizes="256x256"/>'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/icon.ico?1fba71913669969d' })
  })

  it('跳过无扩展名的 URL', () => {
    const html = '<link rel="icon" href="/dynamic-icon">'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.ico' })
  })

  it('无 icon 声明时回退默认 favicon.ico', () => {
    const html = '<html><head><title>no icon</title></head></html>'
    expect(extractIcon(html, base)).toEqual({ icon: 'https://example.com/favicon.ico' })
  })

  it('meta refresh 返回重定向', () => {
    const html = '<meta http-equiv="refresh" content="0; url=https://example.com/new-page">'
    expect(extractIcon(html, base)).toEqual({ icon: null, redirectUrl: 'https://example.com/new-page' })
  })
})
