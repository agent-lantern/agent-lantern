import { Hono } from 'hono'
import { randomUUID } from 'crypto'
import { db } from '../../db/client'
import { contextBlocks } from '../../db/schema'
import { eq, desc, and } from 'drizzle-orm'

export const contextBlocksRouter = new Hono()

contextBlocksRouter.get('/', c => {
  const { scope, stale } = c.req.query()

  let query = db.select().from(contextBlocks).$dynamic()

  const filters = []
  if (scope) filters.push(eq(contextBlocks.scope, scope))
  if (stale === 'true') filters.push(eq(contextBlocks.stale, 1))
  if (stale === 'false') filters.push(eq(contextBlocks.stale, 0))

  if (filters.length) query = query.where(and(...filters))

  const rows = query.orderBy(desc(contextBlocks.updatedAt)).all()

  return c.json(rows)
})

contextBlocksRouter.post('/', async c => {
  const body = await c.req.json<{
    title: string
    body: string
    scope: string
    scopeRef?: string
    injectionMode?: string
    tags?: string[]
  }>()

  const now = Date.now()
  const row = {
    id: randomUUID(),
    title: body.title,
    body: body.body,
    scope: body.scope,
    scopeRef: body.scopeRef ?? null,
    injectionMode: body.injectionMode ?? 'always',
    version: 1,
    stale: 0,
    tags: JSON.stringify(body.tags ?? []),
    injectedCount: 0,
    createdAt: now,
    updatedAt: now,
  }

  db.insert(contextBlocks)
    .values(row as never)
    .run()

  return c.json(row, 201)
})

contextBlocksRouter.get('/:id', c => {
  const row = db
    .select()
    .from(contextBlocks)
    .where(eq(contextBlocks.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()
  return c.json(row)
})

contextBlocksRouter.patch('/:id', async c => {
  const body = await c.req.json<Record<string, unknown>>()
  const allowed = ['title', 'body', 'scope', 'scopeRef', 'injectionMode', 'stale', 'tags']
  const update: Record<string, unknown> = {}

  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }

  if (!Object.keys(update).length) {
    return c.json({ ok: false, error: 'no valid fields' }, 400)
  }

  // Fetch current version to bump it
  const current = db
    .select()
    .from(contextBlocks)
    .where(eq(contextBlocks.id, c.req.param('id')))
    .get()
  if (!current) return c.notFound()

  update.version = current.version + 1
  update.updatedAt = Date.now()

  db.update(contextBlocks)
    .set(update as never)
    .where(eq(contextBlocks.id, c.req.param('id')))
    .run()

  return c.json({ ok: true })
})

contextBlocksRouter.delete('/:id', c => {
  db.delete(contextBlocks)
    .where(eq(contextBlocks.id, c.req.param('id')))
    .run()
  return c.json({ ok: true })
})
