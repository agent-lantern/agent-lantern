import { Hono } from 'hono'
import { db } from '../../db/client'
import { issues } from '../../db/schema'
import { eq, and, isNull, desc } from 'drizzle-orm'
import { broadcast } from '../ws'

export const issuesRouter = new Hono()

// GET /api/issues?sessionId=&severity=&resolved=false&limit=100
issuesRouter.get('/', c => {
  const sessionId = c.req.query('sessionId')
  const severity = c.req.query('severity')
  const resolved = c.req.query('resolved')
  const limit = Math.min(Number(c.req.query('limit') ?? 200), 500)

  const conditions = []
  if (sessionId) conditions.push(eq(issues.sessionId, sessionId))
  if (severity) conditions.push(eq(issues.severity, severity))
  if (resolved === 'false') conditions.push(isNull(issues.resolvedAt))
  if (resolved === 'true') conditions.push(eq(issues.autoResolved, 0)) // placeholder — refine if needed

  const rows = db
    .select()
    .from(issues)
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(issues.detectedAt))
    .limit(limit)
    .all()

  return c.json(rows)
})

// GET /api/issues/:id
issuesRouter.get('/:id', c => {
  const row = db
    .select()
    .from(issues)
    .where(eq(issues.id, c.req.param('id')))
    .get()
  if (!row) return c.json({ error: 'not found' }, 404)
  return c.json(row)
})

// PATCH /api/issues/:id  — resolve
issuesRouter.patch('/:id', async c => {
  const id = c.req.param('id')
  const body = await c.req.json<{ resolvedBy?: string }>()
  const now = Date.now()

  const row = db.select({ id: issues.id }).from(issues).where(eq(issues.id, id)).get()
  if (!row) return c.json({ error: 'not found' }, 404)

  db.update(issues)
    .set({ resolvedAt: now, resolvedBy: body.resolvedBy ?? 'user' })
    .where(eq(issues.id, id))
    .run()

  broadcast({ type: 'issue:resolved', payload: { id } })
  return c.json({ ok: true })
})
