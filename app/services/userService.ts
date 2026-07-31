import type { User } from '~/types/database'

// 定义 fetch 函数的类型，兼容 $fetch 和 useRequestFetch
type FetchFunction = <T = any>(url: string, options?: any) => Promise<T>

export interface CreateUserPayload {
  username: string
  password: string
  role: 'admin' | 'user'
  is_public?: boolean
  is_default?: boolean
}

export interface UpdateUserPayload {
  username?: string
  role?: 'admin' | 'user'
  is_disabled?: number
  is_public?: number
  is_default?: number
}

export interface ChangePasswordPayload {
  oldPassword?: string
  newPassword: string
}

export class UserService {
  private fetch: FetchFunction

  constructor(fetchFn?: FetchFunction) {
    this.fetch = fetchFn || $fetch
  }

  /**
   * 获取用户列表
   */
  async getUsers(): Promise<{ users: User[] }> {
    const res = await this.fetch('/api/users') as any
    return res
  }

  /**
   * 创建用户
   */
  async createUser(payload: CreateUserPayload): Promise<void> {
    await this.fetch('/api/users', {
      method: 'POST',
      body: payload
    })
  }

  /**
   * 更新用户
   */
  async updateUser(userId: string, payload: UpdateUserPayload): Promise<void> {
    await this.fetch(`/api/users/${userId}`, {
      method: 'PUT',
      body: payload
    })
  }

  /**
   * 删除用户
   */
  async deleteUser(userId: string): Promise<void> {
    await this.fetch(`/api/users/${userId}`, {
      method: 'DELETE'
    })
  }

  /**
   * 修改密码
   */
  async changePassword(userId: string, payload: ChangePasswordPayload): Promise<void> {
    await this.fetch(`/api/users/${userId}/password`, {
      method: 'PUT',
      body: payload
    })
  }
}
