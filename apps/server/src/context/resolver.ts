import { db } from '../db/client.js'
import { contextBlocks, decisions } from '../db/schema.js'
import { eq, desc, or, and, inArray } from 'drizzle-orm'

type SessionLike = {
  id: string
  repo: string | null
  branch: string | null
  cwd: string | null
  taskId: string | null
  handoffBrief?: string | null
}

export function getContextBlocksForSession(session: SessionLike) {
  const scopes: ReturnType<typeof eq>[] = [eq(contextBlocks.scope, 'global')]

  if (session.repo) {
    scopes.push(and(eq(contextBlocks.scope, 'repo'), eq(contextBlocks.scopeRef, session.repo))!)
  }

  scopes.push(eq(contextBlocks.scope, 'project'))

  if (session.taskId) {
    scopes.push(and(eq(contextBlocks.scope, 'task'), eq(contextBlocks.scopeRef, session.taskId))!)
  }

  const rows = db
    .select()
    .from(contextBlocks)
    // on_demand blocks are excluded from automatic injection — they're only
    // returned when a session explicitly asks for them by name.
    .where(and(eq(contextBlocks.injectionMode, 'always'), or(...scopes)))
    .orderBy(desc(contextBlocks.updatedAt))
    .all()

  return rows
}

export function getHandoffForSession(session: SessionLike): string | null {
  return session.handoffBrief ?? null
}

export function getPriorDecisions(taskId: string, limit: number) {
  return db
    .select()
    .from(decisions)
    .where(eq(decisions.taskId, taskId))
    .orderBy(desc(decisions.extractedAt))
    .limit(limit)
    .all()
}
