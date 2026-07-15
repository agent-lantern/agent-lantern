import { Hono } from 'hono'
import { db } from '../../db/client'
import { events } from '../../db/schema'
import { inArray } from 'drizzle-orm'
import { scanInstalledSkills } from '../../claude/skills'

export const skillsRouter = new Hono()

// Same best-effort tool names and payload-key matching SessionDetail uses
// client-side for its per-session "skills used" chips — kept in sync manually
// since there's no shared convention table for this yet.
const SKILL_TOOL_NAMES = ['Skill', 'Task', 'Agent']

// GET /api/skills — installed Skills (filesystem scan), each cross-referenced
// against event history for a best-effort usage count across all sessions.
skillsRouter.get('/', c => {
  const installed = scanInstalledSkills()

  const rows = db
    .select({ payload: events.payload })
    .from(events)
    .where(inArray(events.toolName, SKILL_TOOL_NAMES))
    .all()

  const counts = new Map<string, number>()
  for (const row of rows) {
    try {
      const { toolInput } = JSON.parse(row.payload) as { toolInput?: Record<string, unknown> }
      const input = toolInput ?? {}
      const name = String(input.subagent_type ?? input.skill ?? input.name ?? input.command ?? '')
      if (name) counts.set(name, (counts.get(name) ?? 0) + 1)
    } catch {
      /* unparseable payload, skip */
    }
  }

  const skills = installed.map(s => ({ ...s, usedCount: counts.get(s.name) ?? 0 }))
  return c.json(skills)
})
