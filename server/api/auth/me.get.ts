import { defineEventHandler } from 'h3'
import { requireAuth } from '../../utils/auth'

export default defineEventHandler((event) => {
    const user = event.context.user
    if (!user) return { user: null };
    return {
        user: {
            id: user.userId,
            username: user.username,
            role: user.role,
            isLoggedIn: user.isLoggedIn
        }
    }
})
