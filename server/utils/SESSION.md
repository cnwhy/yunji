# Session 管理工具

统一的 Session 管理模块，提供完整的会话生命周期管理功能。

## 功能特性

- ✅ 创建和验证 Session
- ✅ Session 过期自动清理
- ✅ 批量清除所有 Session
- ✅ 获取活跃 Session 统计
- ✅ 基于 Cookie 的会话跟踪
- ✅ TypeScript 类型安全

## API 接口

### createSession(event, user, maxAge?)
创建新的 Session 并设置 Cookie。

```typescript
import { createSession } from '../utils/session'

createSession(event, {
  id: user.id,
  username: user.username,
  role: user.role,
  is_disabled: 0,
  is_public: 0,
  is_default: 0
}, 24 * 60 * 60) // 24小时
```

### verifySession(event)
验证 Session 并返回用户信息，如果 Session 无效或过期则返回 null。

```typescript
import { verifySession } from '../utils/session'

const user = verifySession(event)
if (user) {
  console.log('已登录用户:', user.username)
}
```

### destroySession(event)
删除当前用户的 Session（登出）。

```typescript
import { destroySession } from '../utils/session'

destroySession(event)
```

### clearAllSessions()
清除所有活跃的 Session（用于数据恢复等场景）。

```typescript
import { clearAllSessions } from '../utils/session'

clearAllSessions()
```

### cleanupExpiredSessions()
清理所有过期的 Session，返回清理数量。

```typescript
import { cleanupExpiredSessions } from '../utils/session'

const cleanedCount = cleanupExpiredSessions()
console.log(`清理了 ${cleanedCount} 个过期会话`)
```

### getActiveSessionCount()
获取当前活跃的 Session 数量。

```typescript
import { getActiveSessionCount } from '../utils/session'

const count = getActiveSessionCount()
console.log(`当前有 ${count} 个活跃会话`)
```

## 使用示例

### 登录接口
```typescript
// server/api/auth/login.post.ts
import { createSession } from '../../utils/session'

export default defineEventHandler(async (event) => {
  const user = await authenticateUser(username, password)
  
  createSession(event, {
    id: user.id,
    username: user.username,
    role: user.role
  })
  
  return { success: true }
})
```

### 登出接口
```typescript
// server/api/auth/logout.post.ts
import { destroySession } from '../../utils/session'

export default defineEventHandler((event) => {
  destroySession(event)
  return { success: true }
})
```

### 认证中间件
```typescript
// server/middleware/auth.ts
import { verifySession } from '../utils/session'

export default defineEventHandler((event) => {
  const user = verifySession(event)
  event.context.user = user
})
```

### 数据恢复后清除所有会话
```typescript
// server/api/restore.post.ts
import { clearAllSessions } from '../utils/session'

// 恢复数据库后
reinitializeDatabase()
clearAllSessions() // 强制所有用户重新登录
```

## 技术实现

- **存储方式**: 使用 `globalThis.__sessions` Map 存储在内存中
- **过期机制**: 每个 Session 包含 `expiresAt` 时间戳，验证时自动检查
- **安全性**: 
  - Session ID 使用 `crypto.randomBytes(16)` 生成
  - Cookie 设置为 `httpOnly` 防止 XSS 攻击
  - 默认 24 小时过期时间

## 注意事项

1. Session 存储在内存中，服务器重启后会丢失所有会话
2. 在生产环境中，建议使用 Redis 等持久化存储
3. 定期调用 `cleanupExpiredSessions()` 清理过期会话以释放内存
4. 数据恢复、用户权限变更等场景应调用 `clearAllSessions()` 确保安全
