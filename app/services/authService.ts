import type { User } from '~/types/database'

// 定义 fetch 函数的类型，兼容 $fetch 和 useRequestFetch
type FetchFunction = <T = any>(url: string, options?: any) => Promise<T>

export class AuthService {
  private fetch: FetchFunction

  constructor(fetchFn?: FetchFunction) {
    this.fetch = fetchFn || $fetch
  }

  /**
   * 用户登录
   */
  async login(username: string, password: string, keepLoggedIn: boolean = false): Promise<{ user: User }> {
    const res = await this.fetch('/api/auth/login', {
      method: 'POST',
      body: { username, password, keepLoggedIn }
    }) as any
    
    if (res.error) {
      throw new Error(res.error)
    }
    
    return res
  }

  /**
   * 用户注销
   */
  async logout(): Promise<void> {
    await this.fetch('/api/auth/logout', {
      method: 'POST'
    } as any)
  }

  /**
   * 获取当前用户信息
   */
  async getCurrentUser(): Promise<{ user: User | null; sessionUser: User | null; isViewingAsPublic: boolean }> {
    const res = await this.fetch('/api/auth/me') as any
    return res
  }
}
