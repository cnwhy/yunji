import { defineEventHandler, readBody } from 'h3'
import { runInTransaction } from '#server/db/client'
import {
  countUsers,
  createUser,
  adoptOrphanData,
  getUserByUsername
} from '#server/db/repositories/users'
import { countEnvironments, createEnvironment } from '#server/db/repositories/environments'
import { countCategories, createCategory } from '#server/db/repositories/categories'
import { createSession, clearPublicUserCache } from '#server/utils'
import { hashPassword } from '#server/utils/password'
import { tServer } from '#server/utils/i18n'
import crypto from 'crypto'

export default defineEventHandler(async (event) => {
  if (event.method !== 'POST') {
    return { error: 'Method not allowed' }
  }

  const body = await readBody(event)
  const { username, password } = body

  // 参数验证
  if (!username || !username.trim()) {
    return { error: tServer(event, 'server.setup.usernameRequired') }
  }
  if (!password || password.length < 6) {
    return { error: tServer(event, 'server.setup.passwordMin') }
  }
  if (!/^[a-zA-Z0-9_\u4e00-\u9fa5]{2,20}$/.test(username.trim())) {
    return { error: tServer(event, 'server.setup.usernameInvalid') }
  }

  // 检查是否已初始化（防止重复初始化）
  if ((await countUsers()) > 0) {
    return { error: tServer(event, 'server.setup.alreadyInitialized') }
  }

  try {
    const adminId = crypto.randomUUID()
    const passwordHash = hashPassword(password)

    // 在事务中执行初始化
    await runInTransaction(async (tx) => {
      // 创建管理员用户
      await createUser(
        { id: adminId, username: username.trim(), password_hash: passwordHash, role: 'admin' },
        tx
      )

      // 将旧数据（user_id 为 NULL）归到新创建的管理员名下
      // 这样旧版本数据库中的已有数据在初始化后也能被新管理员访问
      await adoptOrphanData(adminId, tx)

      // 只有在没有旧数据时才创建默认环境和分类
      const [existingEnvCount, existingCatCount] = await Promise.all([
        countEnvironments(tx),
        countCategories(tx)
      ])

      if (existingEnvCount === 0) {
        const environments = [
          { id: crypto.randomUUID(), name: tServer(event, 'server.setup.envIntranet'), color: '#10b981', sort_order: 100 },
          { id: crypto.randomUUID(), name: tServer(event, 'server.setup.envExternal'), color: '#f59e0b', sort_order: 200 }
        ]
        for (const env of environments) {
          await createEnvironment({ ...env, user_id: adminId }, tx)
        }
      }

      if (existingCatCount === 0) {
        const categories = [
          { id: crypto.randomUUID(), name: tServer(event, 'server.setup.catTools'), sort_order: 100 },
          { id: crypto.randomUUID(), name: tServer(event, 'server.setup.catDevResources'), sort_order: 200 },
          { id: crypto.randomUUID(), name: tServer(event, 'server.setup.catDocs'), sort_order: 300 }
        ]
        for (const cat of categories) {
          await createCategory({ ...cat, user_id: adminId }, tx)
        }
      }
    })

    clearPublicUserCache()

    // 初始化成功后自动登录
    const isDev = process.env.NODE_ENV === 'development'
    const defaultMaxAge = isDev ? 60 : 24 * 60 * 60
    const maxAge = 30 * 24 * 60 * 60 // 保持登录30天

    // 重新获取用户信息
    const admin = await getUserByUsername(username.trim())

    if (admin) {
      await createSession(event, {
        id: admin.id,
        username: admin.username,
        role: admin.role as 'admin' | 'user'
      }, maxAge)
    }

    return {
      success: true,
      message: tServer(event, 'server.setup.initSuccess'),
      user: admin ? {
        id: admin.id,
        username: admin.username,
        role: admin.role
      } : null
    }
  } catch (error: any) {
    console.error('[Setup] 初始化失败:', error)
    return { error: tServer(event, 'server.setup.initFailed', { error: error.message || tServer(event, 'server.setup.unknownError') }) }
  }
})
