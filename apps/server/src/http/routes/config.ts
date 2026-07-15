import { Hono } from 'hono'
import { db } from '../../db/client'
import { appConfig } from '../../db/schema'
import { eq } from 'drizzle-orm'

export const configRouter = new Hono()

configRouter.get('/', c => {
  const rows = db.select().from(appConfig).all()
  const result: Record<string, string> = {}
  for (const r of rows) result[r.key] = r.value
  return c.json(result)
})

configRouter.post('/', async c => {
  const body = await c.req.json<{ key: string; value: string }>()
  if (!body.key) return c.json({ error: 'key required' }, 400)

  const now = Date.now()
  const existing = db
    .select({ key: appConfig.key })
    .from(appConfig)
    .where(eq(appConfig.key, body.key))
    .get()
  if (existing) {
    db.update(appConfig)
      .set({ value: String(body.value), updatedAt: now })
      .where(eq(appConfig.key, body.key))
      .run()
  } else {
    db.insert(appConfig)
      .values({ key: body.key, value: String(body.value), updatedAt: now })
      .run()
  }
  return c.json({ ok: true })
})
