import { describe, it, expect } from 'vitest'
import { setup } from '@nuxt/test-utils/e2e'
import path from 'node:path'
import fs from 'node:fs'
import { TestClient, type ApiResult } from './helpers'

// ---------------------------------------------------------------------------
// 测试环境：独立的 SQLite 测试库（data/test/ 已被 .gitignore 忽略）
// ---------------------------------------------------------------------------
const testDbDir = path.resolve(process.cwd(), 'data', 'test')
const mainDbPath = path.join(testDbDir, 'api-test.db')
const sessionDbPath = path.join(testDbDir, 'api-test-sessions.db')

// 清理上次运行残留（上一进程已退出，文件可安全删除）
for (const file of [mainDbPath, sessionDbPath, `${mainDbPath}-wal`, `${mainDbPath}-shm`, `${sessionDbPath}-wal`, `${sessionDbPath}-shm`]) {
  try {
    fs.rmSync(file, { force: true })
  } catch {
    // Windows 上文件被占用时忽略，留给下一次运行清理
  }
}

await setup({
  rootDir: process.cwd(),
  server: true,
  setupTimeout: 360_000,
  env: {
    DB_TYPE: 'sqlite',
    DB_FILE_PATH: mainDbPath,
    SESSION_DB_FILE_PATH: sessionDbPath
  }
})

// ---------------------------------------------------------------------------
// 常量与公共客户端
// ---------------------------------------------------------------------------
const ADMIN_USERNAME = 'admin'
const ADMIN_PASSWORD = 'admin123'
const USER1_USERNAME = 'user1'
const USER1_PASSWORD = 'user1pass'
const USER2_USERNAME = 'user2'
const USER2_PASSWORD = 'user2pass'

const admin = new TestClient()
const anon = new TestClient()
const user1 = new TestClient()
const user2 = new TestClient()

// 跨 describe 共享的状态（test-utils 的 beforeEach/afterEach 会切换上下文，
// 因此所有请求都放在测试用例内执行，共享数据通过模块级变量传递）
let adminId = ''
let firstCategoryId = ''
let internalEnvId = ''
let siteId = ''
let siteWithUrlsId = ''
let user1Id = ''
let user2Id = ''

function expectThrownError(res: ApiResult, status: number): void {
  expect(res.status).toBe(status)
  expect(res.body).toBeTruthy()
  const body = res.body as { message?: string; error?: string }
  expect(body.message || body.error).toBeTruthy()
}

function expectReturnedError(res: ApiResult): void {
  expect(res.status).toBe(200)
  expect((res.body as { error?: string }).error).toBeTruthy()
}

// ---------------------------------------------------------------------------
// 初始化
// ---------------------------------------------------------------------------
describe('初始化 setup', () => {
  it('全新数据库返回需要初始化', async () => {
    const res = await anon.get('/api/setup/status')
    expect(res.status).toBe(200)
    // isNewDatabase 取决于服务启动时插件是否已建库文件，只断言 needsSetup
    expect((res.body as { needsSetup: boolean }).needsSetup).toBe(true)
  })

  it('缺少用户名时初始化失败', async () => {
    const res = await anon.post('/api/setup/init', { password: ADMIN_PASSWORD })
    expectReturnedError(res)
  })

  it('密码过短时初始化失败', async () => {
    const res = await anon.post('/api/setup/init', { username: ADMIN_USERNAME, password: '123' })
    expectReturnedError(res)
  })

  it('用户名格式非法时初始化失败', async () => {
    const res = await anon.post('/api/setup/init', { username: 'a', password: ADMIN_PASSWORD })
    expectReturnedError(res)
  })

  it('初始化成功并自动登录', async () => {
    const res = await admin.post('/api/setup/init', { username: ADMIN_USERNAME, password: ADMIN_PASSWORD })
    expect(res.status).toBe(200)
    expect((res.body as { success?: boolean }).success).toBe(true)
    expect((res.body as { user: { role: string } }).user.role).toBe('admin')
    expect(res.setCookies.sessionid).toBeTruthy()
  })

  it('重复初始化被拒绝', async () => {
    const res = await anon.post('/api/setup/init', { username: 'other', password: ADMIN_PASSWORD })
    expectReturnedError(res)
  })

  it('初始化后状态不再需要初始化', async () => {
    const res = await anon.get('/api/setup/status')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ needsSetup: false, isNewDatabase: false })
  })
})

// ---------------------------------------------------------------------------
// 认证
// ---------------------------------------------------------------------------
describe('认证 auth', () => {
  it('管理员登录并持有会话 Cookie', async () => {
    const res = await admin.login(ADMIN_USERNAME, ADMIN_PASSWORD, true)
    expect((res.body as { success?: boolean }).success).toBe(true)
    expect(res.setCookies.sessionid).toBeTruthy()
  })

  it('未登录时 me 返回空身份', async () => {
    const res = await anon.get('/api/auth/me')
    expect(res.status).toBe(200)
    expect((res.body as { user: unknown; sessionUser: unknown }).user).toBeNull()
    expect((res.body as { user: unknown; sessionUser: unknown }).sessionUser).toBeNull()
  })

  it('缺少用户名或密码时登录失败', async () => {
    const res = await anon.login(ADMIN_USERNAME, '')
    expectReturnedError(res)
  })

  it('密码错误时登录失败', async () => {
    const res = await anon.login(ADMIN_USERNAME, 'wrong-password')
    expectReturnedError(res)
  })

  it('登录成功返回用户并写入会话 Cookie', async () => {
    const temp = new TestClient()
    const res = await temp.login(ADMIN_USERNAME, ADMIN_PASSWORD)
    expect(res.status).toBe(200)
    expect((res.body as { success?: boolean }).success).toBe(true)
    expect((res.body as { user: { username: string } }).user.username).toBe(ADMIN_USERNAME)
    expect(res.setCookies.sessionid).toBeTruthy()
  })

  it('me 返回当前登录身份', async () => {
    const res = await admin.get('/api/auth/me')
    expect(res.status).toBe(200)
    const body = res.body as { user: { username: string; isLoggedIn: boolean }; sessionUser: { username: string } }
    expect(body.user.username).toBe(ADMIN_USERNAME)
    expect(body.user.isLoggedIn).toBe(true)
    expect(body.sessionUser.username).toBe(ADMIN_USERNAME)
  })

  it('token 接口签发 Bearer 会话', async () => {
    const temp = new TestClient()

    // 密码错误 → 401
    const bad = await temp.post('/api/auth/token', { username: ADMIN_USERNAME, password: 'wrong' })
    expectThrownError(bad, 401)

    const res = await temp.post('/api/auth/token', { username: ADMIN_USERNAME, password: ADMIN_PASSWORD })
    expect(res.status).toBe(200)
    const { sessionId } = res.body as { sessionId: string }
    expect(sessionId).toBeTruthy()

    // 未认证访问受保护接口 → 401（此时还没有公开用户兜底）
    const anonymous = new TestClient()
    const noAuth = await anonymous.get('/api/sites')
    expectThrownError(noAuth, 401)

    // Bearer 会话可访问受保护接口
    temp.setBearerToken(sessionId)
    const withToken = await temp.get('/api/sites')
    expect(withToken.status).toBe(200)
    temp.clearAuth()
  })

  it('登出后会话失效', async () => {
    const temp = new TestClient()
    await temp.login(ADMIN_USERNAME, ADMIN_PASSWORD)
    expect((await temp.get('/api/auth/me')).body as unknown).toBeTruthy()

    const logout = await temp.post('/api/auth/logout')
    expect((logout.body as { success?: boolean }).success).toBe(true)

    const me = await temp.get('/api/auth/me')
    expect((me.body as { sessionUser: unknown }).sessionUser).toBeNull()

    const write = await temp.post('/api/categories', { name: '不应创建' })
    expectThrownError(write, 401)
  })
})

// ---------------------------------------------------------------------------
// 分类
// ---------------------------------------------------------------------------
describe('分类 categories', () => {
  let categoryId = ''

  it('未登录创建分类被拒绝', async () => {
    const res = await anon.post('/api/categories', { name: 'x' })
    expectThrownError(res, 401)
  })

  it('初始化时已创建默认分类', async () => {
    const res = await admin.get('/api/categories')
    expect(res.status).toBe(200)
    const list = res.body as Array<{ id: string; name: string; sort_order: number }>
    expect(list.length).toBe(3)
    expect(list.map(c => c.sort_order)).toEqual([100, 200, 300])
    firstCategoryId = list[0]!.id
    categoryId = firstCategoryId
  })

  it('创建分类', async () => {
    const res = await admin.post('/api/categories', { name: '测试分类', sort_order: 400 })
    expect(res.status).toBe(200)
    expect((res.body as { id: string }).id).toBeTruthy()
  })

  it('创建分类失败时返回 500', async () => {
    const res = await admin.post('/api/categories', {})
    expect(res.status).toBe(500)
  })

  it('重命名分类', async () => {
    const res = await admin.put(`/api/categories/${categoryId}`, { name: '常用工具' })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/categories')).body as Array<{ id: string; name: string }>
    expect(list.find(c => c.id === categoryId)?.name).toBe('常用工具')
  })

  it('删除分类', async () => {
    const before = (await admin.get('/api/categories')).body as unknown[]
    const target = before[3] as { id: string }
    const res = await admin.delete(`/api/categories/${target.id}`)
    expect((res.body as { success?: boolean }).success).toBe(true)

    const after = (await admin.get('/api/categories')).body as unknown[]
    expect(after.length).toBe(before.length - 1)
  })
})

// ---------------------------------------------------------------------------
// 环境
// ---------------------------------------------------------------------------
describe('环境 environments', () => {
  let envId = ''

  it('初始化时已创建默认环境', async () => {
    const res = await admin.get('/api/environments')
    expect(res.status).toBe(200)
    const list = res.body as Array<{ id: string; name: string; color: string; sort_order: number }>
    expect(list.length).toBe(2)
    expect(list.map(e => e.sort_order)).toEqual([100, 200])
    internalEnvId = list[0]!.id
  })

  it('创建环境', async () => {
    const res = await admin.post('/api/environments', { name: '测试环境', color: '#ef4444', sort_order: 300 })
    expect(res.status).toBe(200)
    envId = (res.body as { id: string }).id
    expect(envId).toBeTruthy()
  })

  it('更新环境', async () => {
    const res = await admin.put(`/api/environments/${envId}`, { name: '测试环境-改', color: '#3b82f6' })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/environments')).body as Array<{ id: string; name: string; color: string }>
    const updated = list.find(e => e.id === envId)
    expect(updated?.name).toBe('测试环境-改')
    expect(updated?.color).toBe('#3b82f6')
  })

  it('删除环境', async () => {
    const res = await admin.delete(`/api/environments/${envId}`)
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/environments')).body as Array<{ id: string }>
    expect(list.find(e => e.id === envId)).toBeUndefined()
  })
})

// ---------------------------------------------------------------------------
// 网站
// ---------------------------------------------------------------------------
describe('网站 sites', () => {
  it('准备环境与分类 ID', async () => {
    const envs = (await admin.get('/api/environments')).body as Array<{ id: string }>
    internalEnvId = envs[0]!.id
    const cats = (await admin.get('/api/categories')).body as Array<{ id: string }>
    firstCategoryId = cats[0]!.id
    expect(internalEnvId).toBeTruthy()
    expect(firstCategoryId).toBeTruthy()
  })

  it('未登录时被拒绝', async () => {
    const res = await anon.get('/api/sites')
    expectThrownError(res, 401)
  })

  it('初始为空列表', async () => {
    const res = await admin.get('/api/sites')
    expect(res.status).toBe(200)
    expect(res.body).toEqual([])
  })

  it('创建网站（无分类无 URL）', async () => {
    const res = await admin.post('/api/sites', { name: 'GitHub' })
    expect(res.status).toBe(200)
    siteId = (res.body as { id: string }).id
    expect(siteId).toBeTruthy()
  })

  it('创建网站（带环境和 URL）', async () => {
    const res = await admin.post('/api/sites', {
      name: '内部文档',
      urls: [{ environment_id: internalEnvId, url: 'https://docs.internal.example' }]
    })
    expect(res.status).toBe(200)
    siteWithUrlsId = (res.body as { id: string }).id
  })

  it('缺少名称时创建失败', async () => {
    const res = await admin.post('/api/sites', {})
    expect(res.status).toBe(500)
  })

  it('列表包含新创建网站及 URL', async () => {
    const list = (await admin.get('/api/sites')).body as Array<{
      id: string
      name: string
      icon: string
      category_id: string | null
      sort_order: number
      remark: string
      category: { name: string | null }
      site_urls: Array<{ environment_id: string; url: string }>
    }>
    expect(list.length).toBe(2)

    const basic = list.find(s => s.id === siteId)!
    expect(basic.name).toBe('GitHub')
    expect(basic.icon).toBe('')
    expect(basic.category_id).toBeNull()
    expect(basic.sort_order).toBe(100)
    expect(basic.remark).toBe('')
    expect(basic.category.name).toBeNull()
    expect(basic.site_urls).toEqual([])

    const withUrls = list.find(s => s.id === siteWithUrlsId)!
    expect(withUrls.site_urls).toEqual([{ environment_id: internalEnvId, url: 'https://docs.internal.example' }])
  })

  it('更新网站信息与 URL', async () => {
    const res = await admin.put(`/api/sites/${siteId}`, {
      name: 'GitHub 仓库',
      remark: '代码托管',
      urls: [{ environment_id: internalEnvId, url: 'https://github.com' }]
    })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/sites')).body as Array<{
      id: string
      name: string
      remark: string
      site_urls: Array<{ environment_id: string; url: string }>
    }>
    const updated = list.find(s => s.id === siteId)!
    expect(updated.name).toBe('GitHub 仓库')
    expect(updated.remark).toBe('代码托管')
    expect(updated.site_urls).toEqual([{ environment_id: internalEnvId, url: 'https://github.com' }])
  })

  it('名称为空时更新失败', async () => {
    const res = await admin.put(`/api/sites/${siteId}`, { name: '   ' })
    expect(res.status).toBe(500)
  })

  it('更新不存在的网站返回 403', async () => {
    const res = await admin.put('/api/sites/00000000-0000-0000-0000-000000000000', { name: 'x' })
    expectThrownError(res, 403)
  })

  it('移动网站到分类并设置排序', async () => {
    const res = await admin.post(`/api/sites/${siteId}/move`, {
      category_id: firstCategoryId,
      sort_order: 50
    })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/sites')).body as Array<{ id: string; category_id: string | null; sort_order: number }>
    const moved = list.find(s => s.id === siteId)!
    expect(moved.category_id).toBe(firstCategoryId)
    expect(moved.sort_order).toBe(50)
  })

  it('批量更新排序', async () => {
    // updateSortOrders 按数组顺序赋 sort_order = index * 100
    const res = await admin.post('/api/sort-order', {
      table: 'sites',
      items: [{ id: siteWithUrlsId }, { id: siteId }]
    })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/sites')).body as Array<{ id: string; sort_order: number }>
    expect(list[0]!.id).toBe(siteWithUrlsId)
    expect(list[0]!.sort_order).toBe(0)
    expect(list[1]!.id).toBe(siteId)
    expect(list[1]!.sort_order).toBe(100)
  })

  it('排序接口拒绝非法表名', async () => {
    const res = await admin.post('/api/sort-order', { table: 'users', items: [] })
    expectThrownError(res, 400)
  })

  it('排序接口要求 items 为数组', async () => {
    const res = await admin.post('/api/sort-order', { table: 'sites', items: 'oops' })
    expectThrownError(res, 400)
  })

  it('删除网站', async () => {
    const del1 = await admin.delete(`/api/sites/${siteWithUrlsId}`)
    expect((del1.body as { success?: boolean }).success).toBe(true)

    const del2 = await admin.delete(`/api/sites/${siteId}`)
    expect((del2.body as { success?: boolean }).success).toBe(true)

    const list = (await admin.get('/api/sites')).body as unknown[]
    expect(list).toEqual([])
  })

  it('删除不存在的网站同样返回成功', async () => {
    const res = await admin.delete('/api/sites/00000000-0000-0000-0000-000000000000')
    expect((res.body as { success?: boolean }).success).toBe(true)
  })
})

// ---------------------------------------------------------------------------
// 用户管理与权限
// ---------------------------------------------------------------------------
describe('用户管理与权限 users', () => {
  it('获取当前管理员 ID', async () => {
    const me = (await admin.get('/api/auth/me')).body as { sessionUser: { id: string } }
    adminId = me.sessionUser!.id
    expect(adminId).toBeTruthy()
  })

  it('管理员可见用户列表', async () => {
    const res = await admin.get('/api/users')
    expect(res.status).toBe(200)
    const list = (res.body as { users: Array<{ username: string }> }).users
    expect(list.length).toBe(1)
    expect(list[0]!.username).toBe(ADMIN_USERNAME)
  })

  it('创建普通用户', async () => {
    const res = await admin.post('/api/users', {
      username: USER1_USERNAME,
      password: USER1_PASSWORD,
      role: 'user'
    })
    expect(res.status).toBe(200)
    const body = res.body as { success?: boolean; user: { id: string; username: string; role: string } }
    expect(body.success).toBe(true)
    expect(body.user.username).toBe(USER1_USERNAME)
    expect(body.user.role).toBe('user')
    user1Id = body.user.id
  })

  it('用户名重复时创建失败', async () => {
    const res = await admin.post('/api/users', { username: USER1_USERNAME, password: 'x12345' })
    expectThrownError(res, 409)
  })

  it('创建第二个用户', async () => {
    const res = await admin.post('/api/users', { username: USER2_USERNAME, password: USER2_PASSWORD })
    const body = res.body as { user: { id: string } }
    user2Id = body.user.id
    expect(user2Id).toBeTruthy()
  })

  it('设置公开空间', async () => {
    const res = await admin.put(`/api/users/${user1Id}`, { is_public: 1, is_default: 1 })
    expect((res.body as { success?: boolean }).success).toBe(true)
  })

  it('公开空间列表包含新公开用户', async () => {
    const res = await anon.get('/api/users/public')
    expect(res.status).toBe(200)
    const users = (res.body as { users: Array<{ username: string; is_default: number }> }).users
    expect(users.find(u => u.username === USER1_USERNAME)?.is_default).toBe(1)
  })

  it('匿名访问默认落到公开空间', async () => {
    const res = await anon.get('/api/auth/me')
    const body = res.body as { user: { username: string; isLoggedIn: boolean }; sessionUser: unknown }
    expect(body.user.username).toBe(USER1_USERNAME)
    expect(body.user.isLoggedIn).toBe(false)
    expect(body.sessionUser).toBeNull()
  })

  it('数据按空间隔离', async () => {
    // 管理员在自己的空间创建网站
    const created = await admin.post('/api/sites', { name: '仅管理员可见' })
    expect((created.body as { id: string }).id).toBeTruthy()

    const adminSites = (await admin.get('/api/sites')).body as Array<{ name: string }>
    expect(adminSites.some(s => s.name === '仅管理员可见')).toBe(true)

    // 匿名（公开空间 user1）看不到
    const anonSites = (await anon.get('/api/sites')).body as Array<{ name: string }>
    expect(anonSites.some(s => s.name === '仅管理员可见')).toBe(false)

    // 清理
    const list = (await admin.get('/api/sites')).body as Array<{ id: string; name: string }>
    await admin.delete(`/api/sites/${list.find(s => s.name === '仅管理员可见')!.id}`)
  })

  it('普通用户登录', async () => {
    const res = await user1.login(USER1_USERNAME, USER1_PASSWORD, true)
    expect((res.body as { success?: boolean }).success).toBe(true)
  })

  it('普通用户无权访问用户列表', async () => {
    const res = await user1.get('/api/users')
    expectThrownError(res, 403)
  })

  it('普通用户无权修改他人账号', async () => {
    const res = await user1.put(`/api/users/${adminId}`, { role: 'user' })
    expectThrownError(res, 403)
  })

  it('普通用户可修改自己的空间设置', async () => {
    const res = await user1.put('/api/settings', { site_name: 'user1 空间' })
    expect(res.status).toBe(200)
    expect((res.body as { site_name?: string }).site_name).toBe('user1 空间')
  })

  it('空间设置互不影响', async () => {
    const adminSettings = (await admin.get('/api/settings')).body as { site_name?: string }
    expect(adminSettings.site_name).toBeUndefined()

    const user1Settings = (await user1.get('/api/settings')).body as { site_name?: string }
    expect(user1Settings.site_name).toBe('user1 空间')
  })

  it('普通用户修改自己密码需验证旧密码', async () => {
    const res = await user1.put(`/api/users/${user1Id}/password`, {
      oldPassword: USER1_PASSWORD,
      newPassword: 'user1new'
    })
    expect((res.body as { success?: boolean }).success).toBe(true)
  })

  it('修改密码后旧会话失效', async () => {
    const me = await user1.get('/api/auth/me')
    expect((me.body as { sessionUser: unknown }).sessionUser).toBeNull()
  })

  it('旧密码登录失败，新密码登录成功', async () => {
    const old = await user1.login(USER1_USERNAME, USER1_PASSWORD)
    expectReturnedError(old)

    const fresh = new TestClient()
    const res = await fresh.login(USER1_USERNAME, 'user1new', true)
    expect((res.body as { success?: boolean }).success).toBe(true)
  })

  it('管理员可重置他人密码且无需旧密码', async () => {
    const res = await admin.put(`/api/users/${user1Id}/password`, { newPassword: 'adminreset' })
    expect((res.body as { success?: boolean }).success).toBe(true)

    // user1 的会话再次全部失效
    const me = await user1.get('/api/auth/me')
    expect((me.body as { sessionUser: unknown }).sessionUser).toBeNull()
  })

  it('重置后旧密码失效', async () => {
    const stale = new TestClient()
    const res = await stale.login(USER1_USERNAME, 'user1new')
    expectReturnedError(res)
  })

  it('禁用用户后无法登录', async () => {
    const res = await admin.put(`/api/users/${user2Id}`, { is_disabled: 1 })
    expect((res.body as { success?: boolean }).success).toBe(true)

    const login = await user2.login(USER2_USERNAME, USER2_PASSWORD)
    expectReturnedError(login)

    const token = await user2.post('/api/auth/token', { username: USER2_USERNAME, password: USER2_PASSWORD })
    expectThrownError(token, 403)
  })

  it('管理员不能删除自己', async () => {
    const res = await admin.delete(`/api/users/${adminId}`)
    expectThrownError(res, 403)
  })

  it('普通用户不能删除账号', async () => {
    // 前面管理员已把 user1 密码重置为 adminreset，重新登录获取有效会话
    const login = await user1.login(USER1_USERNAME, 'adminreset')
    expect((login.body as { success?: boolean }).success).toBe(true)

    const res = await user1.delete(`/api/users/${user1Id}`)
    expectThrownError(res, 403)
  })

  it('管理员删除用户', async () => {
    const del2 = await admin.delete(`/api/users/${user2Id}`)
    expect((del2.body as { success?: boolean }).success).toBe(true)

    const del1 = await admin.delete(`/api/users/${user1Id}`)
    expect((del1.body as { success?: boolean }).success).toBe(true)
  })

  it('删除不存在的用户返回 404', async () => {
    const res = await admin.delete(`/api/users/${user1Id}`)
    expectThrownError(res, 404)
  })

  it('删除后用户列表只剩管理员', async () => {
    const list = (await admin.get('/api/users')).body as { users: Array<{ username: string }> }
    expect(list.users.length).toBe(1)
    expect(list.users[0]!.username).toBe(ADMIN_USERNAME)
  })

  it('公开用户清空后匿名身份为空', async () => {
    const res = await anon.get('/api/auth/me')
    const body = res.body as { user: unknown; sessionUser: unknown }
    expect(body.user).toBeNull()
    expect(body.sessionUser).toBeNull()
  })
})

// ---------------------------------------------------------------------------
// 设置
// ---------------------------------------------------------------------------
describe('设置 settings', () => {
  it('管理员可写入空间设置', async () => {
    const res = await admin.put('/api/settings', { site_name: '测试导航', bg_color: '#123456' })
    expect(res.status).toBe(200)
    const body = res.body as { site_name: string; bg_color: string }
    expect(body.site_name).toBe('测试导航')
    expect(body.bg_color).toBe('#123456')
  })

  it('读取生效设置', async () => {
    const res = await admin.get('/api/settings')
    expect(res.status).toBe(200)
    const body = res.body as { site_name: string; bg_color: string }
    expect(body.site_name).toBe('测试导航')
    expect(body.bg_color).toBe('#123456')
  })

  it('设置同步到 me 的 site_name', async () => {
    const res = await admin.get('/api/auth/me')
    const body = res.body as { sessionUser: { site_name: string } }
    expect(body.sessionUser.site_name).toBe('测试导航')
  })

  it('空设置体被拒绝', async () => {
    const res = await admin.put('/api/settings', {})
    expectThrownError(res, 400)
  })

  it('未知设置键被拒绝', async () => {
    const res = await admin.put('/api/settings', { evil_key: 'x' })
    expectThrownError(res, 400)
  })

  it('非字符串设置值被过滤', async () => {
    const res = await admin.put('/api/settings', { site_name: 123 })
    expectThrownError(res, 400)
  })

  it('未登录写入设置被拒绝', async () => {
    const res = await anon.put('/api/settings', { site_name: '匿名' })
    expectThrownError(res, 401)
  })
})
