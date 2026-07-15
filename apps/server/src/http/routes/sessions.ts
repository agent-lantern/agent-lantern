import { Hono } from 'hono'
import { db } from '../../db/client'
import { sessions, events } from '../../db/schema'
import { eq, desc, and, like } from 'drizzle-orm'
import { loadTranscript } from '../../transcript'
import type { Provider } from '@am/shared'

export const sessionsRouter = new Hono()

sessionsRouter.get('/', c => {
  const { state, provider, limit } = c.req.query()

  let query = db.select().from(sessions).$dynamic()

  const filters = []
  if (state) filters.push(eq(sessions.state, state))
  if (provider) filters.push(eq(sessions.provider, provider))

  if (filters.length) query = query.where(and(...filters))

  const rows = query
    .orderBy(desc(sessions.startedAt))
    .limit(limit ? Number(limit) : 100)
    .all()

  return c.json(rows)
})

sessionsRouter.get('/:id', c => {
  const row = db
    .select()
    .from(sessions)
    .where(eq(sessions.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()
  return c.json(row)
})

sessionsRouter.get('/:id/events', c => {
  const { type, limit } = c.req.query()

  let query = db
    .select()
    .from(events)
    .where(eq(events.sessionId, c.req.param('id')))
    .$dynamic()

  if (type)
    query = query.where(
      and(eq(events.sessionId, c.req.param('id')), like(events.type, `%${type}%`)),
    )

  const rows = query
    .orderBy(events.ts)
    .limit(limit ? Number(limit) : 500)
    .all()

  return c.json(rows)
})

sessionsRouter.get('/:id/transcript', c => {
  const row = db
    .select({ provider: sessions.provider, transcriptPath: sessions.transcriptPath })
    .from(sessions)
    .where(eq(sessions.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()

  const entries = loadTranscript(row.provider as Provider, row.transcriptPath)
  return c.json(entries)
})

sessionsRouter.patch('/:id', async c => {
  const body = await c.req.json<Record<string, unknown>>()
  const allowed = ['state', 'taskId', 'handoffBrief', 'continuation', 'transcriptPath']
  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }
  if (!Object.keys(update).length) return c.json({ ok: false, error: 'no valid fields' }, 400)

  db.update(sessions)
    .set(update as never)
    .where(eq(sessions.id, c.req.param('id')))
    .run()
  return c.json({ ok: true })
})
