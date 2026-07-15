import { db } from '../db/client'
import { sessions, events } from '../db/schema'
import { eq, and, isNull, desc } from 'drizzle-orm'
import { broadcast } from '../http/ws'

export function startIdleTimer(intervalMs = 15_000) {
  const IDLE_THRESHOLD_MS = 60_000

  setInterval(() => {
    const cutoff = Date.now() - IDLE_THRESHOLD_MS

    const activeSessions = db
      .select({ id: sessions.id })
      .from(sessions)
      .where(and(eq(sessions.state, 'ACTIVE'), isNull(sessions.endedAt)))
      .all()

    for (const { id } of activeSessions) {
      const last = db
        .select({ ts: events.ts })
        .from(events)
        .where(eq(events.sessionId, id))
        .orderBy(desc(events.ts))
        .limit(1)
        .get()

      if (!last || last.ts < cutoff) {
        db.update(sessions).set({ state: 'IDLE' }).where(eq(sessions.id, id)).run()
        broadcast({ type: 'session:updated', payload: { id, state: 'IDLE' } })
      }
    }
  }, intervalMs)
}
