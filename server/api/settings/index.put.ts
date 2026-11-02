import { defineEventHandler, readBody, createError } from 'h3'
import { upsertUserSettings } from '#server/db/repositories/settings'
import { requireSessionUser } from '#server/utils'
import { tServer } from '#server/utils/i18n'

const ALLOWED_SETTING_KEYS = new Set([
  'site_name',
  'site_icon',
  'bg_image',
  'bg_color',
  'bg_image_dark',
  'bg_color_dark'
])
const MAX_VALUE_LENGTH = 4096

export default defineEventHandler(async (event) => {
  try {
    // 只能修改当前登录者自己的空间，浏览他人公开空间时不可写
    const user = requireSessionUser(event)

    const body = await readBody<Record<string, unknown>>(event)
    if (!body || typeof body !== 'object') {
      throw createError({ statusCode: 400, message: tServer(event, 'server.settings.empty') })
    }

    const entries: Record<string, string> = {}
    for (const [key, value] of Object.entries(body)) {
      if (!ALLOWED_SETTING_KEYS.has(key) || typeof value !== 'string') continue
      const normalized = key === 'site_name' ? value.trim() : value
      entries[key] = normalized.slice(0, MAX_VALUE_LENGTH)
    }

    if (Object.keys(entries).length === 0) {
      throw createError({ statusCode: 400, message: tServer(event, 'server.settings.noItems') })
    }

    return await upsertUserSettings(user.userId, entries)
  } catch (error: any) {
    if (error.statusCode) {
      throw error
    }
    throw createError({
      statusCode: 500,
      message: tServer(event, 'server.settings.saveFailed', { error: error.message })
    })
  }
})
