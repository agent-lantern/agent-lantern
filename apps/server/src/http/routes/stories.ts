import { Hono } from 'hono'
import { randomUUID } from 'crypto'
import { db } from '../../db/client'
import { stories, tasks, sessions } from '../../db/schema'
import { eq, desc, and } from 'drizzle-orm'
import { recordTaskTransition, wasReopened } from '../../lifecycle/tasks'

export const storiesRouter = new Hono()
export const tasksRouter = new Hono()

// ── Stories ──────────────────────────────────────────────────────────────────

storiesRouter.get('/', c => {
  const rows = db.select().from(stories).orderBy(desc(stories.updatedAt)).all()
  return c.json(rows)
})

storiesRouter.post('/', async c => {
  const body = await c.req.json<{ name: string; branch: string; budgetUsd?: number }>()
  if (!body.name || !body.branch) return c.json({ error: 'name and branch required' }, 400)
  const now = Date.now()
  const row = {
    id: randomUUID(),
    name: body.name.trim(),
    branch: body.branch.trim(),
    state: 'DETECTED' as const,
    autoNamed: 0, // user chose this name explicitly — never auto-rename it
    tokensUsed: 0,
    costUsd: 0,
    budgetUsd: body.budgetUsd ?? null,
    createdAt: now,
    updatedAt: now,
  }
  db.insert(stories).values(row).run()
  return c.json(row, 201)
})

storiesRouter.get('/:id', c => {
  const row = db
    .select()
    .from(stories)
    .where(eq(stories.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()
  return c.json(row)
})

storiesRouter.patch('/:id', async c => {
  const body = await c.req.json<Record<string, unknown>>()
  const allowed = ['name', 'state', 'budgetUsd']
  const update: Record<string, unknown> = { updatedAt: Date.now() }
  for (const k of allowed) if (k in body) update[k] = body[k]
  if ('name' in body) update.autoNamed = 0

  db.update(stories)
    .set(update as never)
    .where(eq(stories.id, c.req.param('id')))
    .run()
  return c.json({ ok: true })
})

// ── Tasks under a story ───────────────────────────────────────────────────────

storiesRouter.get('/:id/tasks', c => {
  const rows = db
    .select()
    .from(tasks)
    .where(eq(tasks.storyId, c.req.param('id')))
    .orderBy(desc(tasks.createdAt))
    .all()
  const withFlags = rows.map(t => ({ ...t, reopened: wasReopened(t.id) }))
  return c.json(withFlags)
})

storiesRouter.post('/:id/tasks', async c => {
  const body = await c.req.json<{
    name: string
    repo: string
    branch: string
    provider: string
    model?: string
  }>()
  if (!body.name || !body.repo || !body.branch || !body.provider) {
    return c.json({ error: 'name, repo, branch, provider required' }, 400)
  }
  const now = Date.now()
  const row = {
    id: randomUUID(),
    storyId: c.req.param('id'),
    name: body.name.trim(),
    repo: body.repo.trim(),
    branch: body.branch.trim(),
    provider: body.provider,
    model: body.model ?? null,
    state: 'PENDING' as const,
    autoNamed: 0, // user chose this name explicitly — never auto-rename it
    createdAt: now,
    updatedAt: now,
  }
  db.insert(tasks).values(row).run()
  return c.json(row, 201)
})

// ── Standalone tasks ──────────────────────────────────────────────────────────

tasksRouter.get('/:id', c => {
  const row = db
    .select()
    .from(tasks)
    .where(eq(tasks.id, c.req.param('id')))
    .get()
  if (!row) return c.notFound()
  return c.json(row)
})

tasksRouter.patch('/:id', async c => {
  const body = await c.req.json<Record<string, unknown>>()
  const allowed = ['state', 'name', 'model']
  const update: Record<string, unknown> = { updatedAt: Date.now() }
  for (const k of allowed) if (k in body) update[k] = body[k]
  if ('name' in body) update.autoNamed = 0

  if ('state' in body) {
    const current = db
      .select({ state: tasks.state })
      .from(tasks)
      .where(eq(tasks.id, c.req.param('id')))
      .get()
    if (current) recordTaskTransition(c.req.param('id'), current.state, body.state as string, 'manual')
  }

  db.update(tasks)
    .set(update as never)
    .where(eq(tasks.id, c.req.param('id')))
    .run()
  return c.json({ ok: true })
})

tasksRouter.get('/:id/sessions', c => {
  const rows = db
    .select()
    .from(sessions)
    .where(and(eq(sessions.taskId, c.req.param('id'))))
    .orderBy(desc(sessions.startedAt))
    .all()
  return c.json(rows)
})
