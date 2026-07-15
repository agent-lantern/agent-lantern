import { db } from '../db/client'
import { sessions, events } from '../db/schema'
import { isNull, eq, desc } from 'drizzle-orm'
import { onSessionStop } from '../lifecycle/sessions'

// 4 hours of no activity — not 4 hours since the session started. A session that's
// still actively producing events well past its start time (long multi-turn
// conversations easily run this long) must not get force-closed out from under
// whoever is using it; only genuine inactivity should count as stale.
const STALE_TIMEOUT_MS = 4 * 60 * 60 * 1000

export function startProcessWatcher(intervalMs = 60_000) {
  setInterval(() => {
    const cutoff = Date.now() - STALE_TIMEOUT_MS

    const open = db
      .select({ id: sessions.id, startedAt: sessions.startedAt })
      .from(sessions)
      .where(isNull(sessions.endedAt))
      .all()

    for (const { id, startedAt } of open) {
      const lastEvent = db
        .select({ ts: events.ts })
        .from(events)
        .where(eq(events.sessionId, id))
        .orderBy(desc(events.ts))
        .limit(1)
        .get()

      // Falls back to startedAt only for a session that has never produced a
      // single event — a genuinely dead one, not an active long-running one.
      const lastActivity = lastEvent?.ts ?? startedAt
      if (lastActivity < cutoff) {
        console.log(`[process-watcher] closing stale session: ${id} (idle since ${new Date(lastActivity).toISOString()})`)
        onSessionStop(id).catch(console.error)
      }
    }
  }, intervalMs)
}
