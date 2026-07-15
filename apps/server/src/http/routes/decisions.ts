import { Hono } from 'hono'
import { randomUUID } from 'crypto'
import { db } from '../../db/client'
import { decisions } from '../../db/schema'
import { eq, desc, like, and } from 'drizzle-orm'

export const decisionsRouter = new Hono()

// GET /api/decisions?search=&storyId=&sessionId=&limit=200
decisionsRouter.get('/', c => {
  const search = c.req.query('search')
  const storyId = c.req.query('storyId')
  const sessionId = c.req.query('sessionId')
  const limit = Math.min(Number(c.req.query('limit') ?? 200), 500)

  const conditions = []
  if (sessionId) conditions.push(eq(decisions.sessionId, sessionId))
  if (storyId) conditions.push(eq(decisions.storyId, storyId))
  if (search) {
    const pattern = `%${search}%`
    conditions.push(like(decisions.title, pattern))
  }

  const rows = db
    .select()
    .from(decisions)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(decisions.extractedAt))
    .limit(limit)
    .all()

  return c.json(rows)
})

// POST /api/decisions
decisionsRouter.post('/', async c => {
  const body = await c.req.json<{
    sessionId: string
    taskId: string
    storyId: string
    title: string
    rationale: string
    alternatives?: string[]
    confidence?: number
    source?: string
  }>()

  if (!body.sessionId || !body.taskId || !body.storyId || !body.title || !body.rationale) {
    return c.json({ error: 'sessionId, taskId, storyId, title, rationale required' }, 400)
  }

  const row = {
    id: randomUUID(),
    sessionId: body.sessionId,
    taskId: body.taskId,
    storyId: body.storyId,
    title: body.title.trim(),
    rationale: body.rationale.trim(),
    alternatives: JSON.stringify(body.alternatives ?? []),
    confidence: body.confidence ?? 0.8,
    source: body.source ?? 'bridge',
    extractedAt: Date.now(),
  }

  db.insert(decisions).values(row).run()
  return c.json(row, 201)
})

// GET /api/decisions/:id
decisionsRouter.get('/:id', c => {
  const row = db
    .select()
    .from(decisions)
    .where(eq(decisions.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()
  return c.json(row)
})

// DELETE /api/decisions/:id
decisionsRouter.delete('/:id', c => {
  const id = c.req.param('id')
  const row = db.select({ id: decisions.id }).from(decisions).where(eq(decisions.id, id)).get()
  if (!row) return c.notFound()
  db.delete(decisions).where(eq(decisions.id, id)).run()
  return c.json({ ok: true })
})
