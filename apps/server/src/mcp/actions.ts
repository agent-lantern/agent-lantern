import { db } from '../db/client.js'
import { sessions, tasks, stories } from '../db/schema.js'
import { eq } from 'drizzle-orm'
import { broadcast } from '../http/ws.js'

export interface ActionResult {
  ok: boolean
  reason?: string
}

// Shared by both callers: the MCP tool handler's best-effort `getActiveSession`
// resolution, and the hook-bridge's reliable hook-derived sessionId. Whichever
// resolves the real session, this is the one place the actual write happens —
// safe to call from both since autoNamed makes it naturally idempotent.
function getSessionTaskId(sessionId: string): string | null {
  return db.select({ taskId: sessions.taskId }).from(sessions).where(eq(sessions.id, sessionId)).get()?.taskId ?? null
}

export function renameTask(sessionId: string, name: string): ActionResult {
  const taskId = getSessionTaskId(sessionId)
  if (!taskId) return { ok: false, reason: 'no active task' }

  const task = db.select({ autoNamed: tasks.autoNamed }).from(tasks).where(eq(tasks.id, taskId)).get()
  if (!task?.autoNamed) return { ok: false, reason: 'already named' }

  const trimmed = name.trim()
  db.update(tasks).set({ name: trimmed, autoNamed: 0, updatedAt: Date.now() }).where(eq(tasks.id, taskId)).run()
  broadcast({ type: 'task:updated', payload: { id: taskId, name: trimmed } as never })
  return { ok: true }
}

export function renameStory(sessionId: string, name: string): ActionResult {
  const taskId = getSessionTaskId(sessionId)
  const task = taskId ? db.select({ storyId: tasks.storyId }).from(tasks).where(eq(tasks.id, taskId)).get() : null
  if (!task?.storyId) return { ok: false, reason: 'no active story' }

  const story = db.select({ autoNamed: stories.autoNamed }).from(stories).where(eq(stories.id, task.storyId)).get()
  if (!story?.autoNamed) return { ok: false, reason: 'already named' }

  const trimmed = name.trim()
  db.update(stories).set({ name: trimmed, autoNamed: 0, updatedAt: Date.now() }).where(eq(stories.id, task.storyId)).run()
  broadcast({ type: 'story:updated', payload: { id: task.storyId, name: trimmed } as never })
  return { ok: true }
}
