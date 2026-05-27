import { defineEventHandler } from 'h3'
import { destroySession } from '#server/utils'

export default defineEventHandler((event) => {
  destroySession(event)
  return { success: true }
})
