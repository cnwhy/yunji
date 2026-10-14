import { defineEventHandler } from 'h3'
import { destroySession } from '#server/utils'

export default defineEventHandler(async (event) => {
  await destroySession(event)
  return { success: true }
})
