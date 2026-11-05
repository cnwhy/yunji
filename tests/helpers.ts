import { fetch as serverFetch } from '@nuxt/test-utils/e2e'

export interface ApiResult<T = unknown> {
  status: number
  body: T
  /** 响应中 Set-Cookie 解析后的键值（不含过期/路径等属性） */
  setCookies: Record<string, string>
}

/**
 * 带 Cookie 持久化的 API 客户端。
 * 登录/登出等接口通过 Set-Cookie 维护会话，测试间需要保持 cookie 状态。
 */
export class TestClient {
  private cookies = new Map<string, string>()
  private bearerToken = ''

  setCookie(name: string, value: string): void {
    this.cookies.set(name, value)
  }

  setBearerToken(token: string): void {
    this.bearerToken = token
  }

  clearAuth(): void {
    this.cookies.clear()
    this.bearerToken = ''
  }

  getCookie(name: string): string | undefined {
    return this.cookies.get(name)
  }

  async request(path: string, options: RequestInit = {}): Promise<Response> {
    const headers = new Headers(options.headers)
    const cookieHeader = [...this.cookies.entries()]
      .map(([name, value]) => `${name}=${value}`)
      .join('; ')
    if (cookieHeader) headers.set('cookie', cookieHeader)
    if (this.bearerToken) headers.set('authorization', `Bearer ${this.bearerToken}`)

    const response = await serverFetch(path, { ...options, headers })

    // 记录 Set-Cookie（undici 支持 getSetCookie 一次取全）
    const rawCookies = (response.headers as Headers).getSetCookie?.() ?? []
    for (const raw of rawCookies) {
      const [pair] = raw.split(';')
      const idx = pair.indexOf('=')
      if (idx === -1) continue
      const name = pair.slice(0, idx).trim()
      const value = pair.slice(idx + 1).trim()
      if (value === '') {
        this.cookies.delete(name)
      } else {
        this.cookies.set(name, value)
      }
    }
    return response
  }

  async json<T = unknown>(path: string, options: RequestInit = {}): Promise<ApiResult<T>> {
    const response = await this.request(path, options)
    const setCookies = this.cookieSnapshot()
    const body = await response.json().catch(() => null)
    return { status: response.status, body: body as T, setCookies }
  }

  get(path: string): Promise<ApiResult> {
    return this.json(path)
  }

  post(path: string, body?: unknown): Promise<ApiResult> {
    return this.json(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  }

  put(path: string, body?: unknown): Promise<ApiResult> {
    return this.json(path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body)
    })
  }

  delete(path: string): Promise<ApiResult> {
    return this.json(path, { method: 'DELETE' })
  }

  /** 登录并把 sessionid cookie 记入当前客户端 */
  async login(username: string, password: string, keepLoggedIn = false): Promise<ApiResult> {
    return this.post('/api/auth/login', { username, password, keepLoggedIn })
  }

  private cookieSnapshot(): Record<string, string> {
    return Object.fromEntries(this.cookies)
  }
}

export interface AuthMe {
  user: { id: string; username: string; role: string; isLoggedIn: boolean } | null
  sessionUser: { id: string; username: string; role: string; site_name: string } | null
  isViewingAsPublic: boolean
}
