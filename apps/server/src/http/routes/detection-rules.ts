import { Hono } from 'hono'
import { db } from '../../db/client'
import { detectionRules } from '../../db/schema'
import { eq } from 'drizzle-orm'
import { invalidateRuleCache } from '../../intel/engine'

export const detectionRulesRouter = new Hono()

// GET /api/detection-rules — governance rules for auto-escalation, one row per built-in detector
detectionRulesRouter.get('/', c => {
  const rows = db.select().from(detectionRules).all()
  return c.json(rows)
})

// PATCH /api/detection-rules/:id — toggle enabled/autoEscalate, edit escalateAfter/escalateTo
detectionRulesRouter.patch('/:id', async c => {
  const body = await c.req.json<Record<string, unknown>>()
  const allowed = ['enabled', 'autoEscalate', 'escalateAfter', 'escalateTo']
  const update: Record<string, unknown> = {}
  for (const key of allowed) {
    if (key in body) update[key] = body[key]
  }
  if (!Object.keys(update).length) return c.json({ ok: false, error: 'no valid fields' }, 400)
  update.updatedAt = Date.now()

  db.update(detectionRules)
    .set(update as never)
    .where(eq(detectionRules.id, c.req.param('id')))
    .run()
  invalidateRuleCache(c.req.param('id'))
  return c.json({ ok: true })
})
