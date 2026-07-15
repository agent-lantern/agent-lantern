import { randomUUID } from 'crypto'
import { db } from '../db/client'
import { lifecycleEvents, sessions, tasks, issues } from '../db/schema'
import { and, eq, isNull, inArray } from 'drizzle-orm'
import { broadcast } from '../http/ws'

export function recordTaskTransition(
  taskId: string,
  fromState: string,
  toState: string,
  trigger: string,
  triggeredBy: string | null = null,
): void {
  if (fromState === toState) return
  db.insert(lifecycleEvents)
    .values({
      id: randomUUID(),
      entityType: 'task',
      entityId: taskId,
      fromState,
      toState,
      trigger,
      triggeredBy,
      ts: Date.now(),
    })
    .run()
}

// Re-derive task state from live session + issue data after any change
export function reevaluateTask(taskId: string) {
  const taskSessions = db.select().from(sessions).where(eq(sessions.taskId, taskId)).all()
  const openIssues = db
    .select()
    .from(issues)
    .where(and(eq(issues.taskId, taskId), isNull(issues.resolvedAt)))
    .all()

  const hasActive = taskSessions.some(s => ['ACTIVE', 'IDLE'].includes(s.state))
  const hasCritical = openIssues.some(i => i.severity === 'CRITICAL')
  const allClosed = taskSessions.every(s => ['CLOSED', 'CRASHED', 'TIMED_OUT'].includes(s.state))

  const newState = hasCritical
    ? 'BLOCKED'
    : hasActive
      ? 'ACTIVE'
      : allClosed && openIssues.length === 0
        ? 'DONE'
        : 'PAUSED'

  const task = db.select().from(tasks).where(eq(tasks.id, taskId)).get()
  if (task && task.state !== newState) {
    db.update(tasks)
      .set({ state: newState, updatedAt: Date.now() })
      .where(eq(tasks.id, taskId))
      .run()
    recordTaskTransition(taskId, task.state, newState, 'cascade')
    broadcast({ type: 'task:updated', payload: { id: taskId, state: newState } })
  }
}

// A task that was marked DONE and later moved to any other state — the static
// plan said this was finished, but a harness or human had to reopen it. That's
// the clearest "dynamic workflow diverged from the plan" signal the current
// data model supports without guessing at free-text rework indicators.
export function wasReopened(taskId: string): boolean {
  const row = db
    .select({ id: lifecycleEvents.id })
    .from(lifecycleEvents)
    .where(
      and(
        eq(lifecycleEvents.entityType, 'task'),
        eq(lifecycleEvents.entityId, taskId),
        eq(lifecycleEvents.fromState, 'DONE'),
      ),
    )
    .get()
  return !!row
}
