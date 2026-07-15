import { Hono } from 'hono'
import { db } from '../../db/client'
import { hookRegistrations } from '../../db/schema'
import { eq } from 'drizzle-orm'
import { registerClaudeHooks, unregisterClaudeHooks } from '../../claude/register'

export const providersRouter = new Hono()

// GET /api/providers — list all hook registration rows
providersRouter.get('/', c => {
  const rows = db.select().from(hookRegistrations).all()
  return c.json(rows)
})

// POST /api/providers/:id/register
providersRouter.post('/:id/register', c => {
  const id = c.req.param('id')
  const now = Date.now()
  const port = Number(process.env.AL_PORT ?? 7842)

  if (id === 'claude-code') {
    try {
      registerClaudeHooks(port)
    } catch (err) {
      return c.json({ ok: false, error: String(err) }, 500)
    }
  }
  // gemini / codex: mark active in DB; actual plugin registration done externally via CLI

  db.update(hookRegistrations)
    .set({ status: 'active', registeredAt: now })
    .where(eq(hookRegistrations.providerId, id))
    .run()

  return c.json({ ok: true })
})

// POST /api/providers/:id/unregister
providersRouter.post('/:id/unregister', c => {
  const id = c.req.param('id')

  if (id === 'claude-code') {
    try {
      unregisterClaudeHooks()
    } catch {
      /* settings.json may not exist */
    }
  }

  db.update(hookRegistrations)
    .set({ status: 'inactive', registeredAt: null })
    .where(eq(hookRegistrations.providerId, id))
    .run()

  return c.json({ ok: true })
})
