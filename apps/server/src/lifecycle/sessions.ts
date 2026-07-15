import { randomUUID } from 'crypto'
import { eq, and } from 'drizzle-orm'
import { db } from '../db/client.js'
import { stories, tasks, sessions } from '../db/schema.js'
import { getConfig } from '../db/config.js'
import { broadcast } from '../http/ws.js'
import { detectStoryKey } from '../intel/story-detection/registry.js'
import { recordTaskTransition, reevaluateTask } from './tasks.js'
import type { StoryState } from '@am/shared'

export interface SessionMeta {
  id: string
  provider: string
  model?: string | null
  cwd?: string | null
  branch?: string | null
  repo?: string | null
  transcriptPath?: string | null
  [key: string]: unknown
}

export async function onSessionStart(meta: SessionMeta) {
  const storyKey = detectStoryKey({
    branch: meta.branch ?? null,
    cwd: meta.cwd ?? null,
    repo: meta.repo ?? null,
  })

  if (!storyKey) {
    console.log(`[session] started: ${meta.id} (no story key — unassigned)`)
    return
  }

  const now = Date.now()

  // 1. Find or create Story keyed by branch
  let story = db.select().from(stories).where(eq(stories.branch, storyKey)).get()

  if (!story) {
    const nameTemplate = getConfig<string>('story_name_template', '{{branch}}')
    const name = nameTemplate
      .replace('{{branch}}', storyKey)
      .replace('{{date}}', new Date().toISOString().slice(0, 10))
    story = {
      id: randomUUID(),
      name,
      branch: storyKey,
      state: 'DETECTED' as const,
      autoNamed: 1,
      tokensUsed: 0,
      costUsd: 0,
      budgetUsd: null,
      createdAt: now,
      updatedAt: now,
    }
    db.insert(stories).values(story).run()
    broadcast({ type: 'story:updated', payload: { ...story, state: story.state as StoryState } })
  }

  // 2. Find or create Task grouped by story + repo
  const repo = meta.repo ?? ''
  let task = db
    .select()
    .from(tasks)
    .where(and(eq(tasks.storyId, story.id), eq(tasks.repo, repo)))
    .get()

  if (!task) {
    const taskTemplate = getConfig<string>('task_name_template', '{{repo}} on {{branch}}')
    const taskName = taskTemplate
      .replace('{{repo}}', repo)
      .replace('{{branch}}', storyKey)
    task = {
      id: randomUUID(),
      storyId: story.id,
      name: taskName || storyKey,
      repo,
      branch: storyKey,
      provider: meta.provider,
      model: meta.model ?? null,
      state: 'ACTIVE' as const,
      autoNamed: 1,
      createdAt: now,
      updatedAt: now,
    }
    db.insert(tasks).values(task).run()
  } else if (task.state !== 'ACTIVE') {
    db.update(tasks)
      .set({ state: 'ACTIVE', updatedAt: now })
      .where(eq(tasks.id, task.id))
      .run()
    recordTaskTransition(task.id, task.state, 'ACTIVE', 'event')
  }

  // 3. Link session → task
  db.update(sessions).set({ taskId: task.id }).where(eq(sessions.id, meta.id)).run()

  // 4. Transition story DETECTED → ACTIVE (or keep updatedAt fresh)
  if (story.state === 'DETECTED') {
    db.update(stories)
      .set({ state: 'ACTIVE', updatedAt: now })
      .where(eq(stories.id, story.id))
      .run()
    broadcast({ type: 'story:updated', payload: { id: story.id, state: 'ACTIVE' } })
  } else {
    db.update(stories).set({ updatedAt: now }).where(eq(stories.id, story.id)).run()
  }

  broadcast({ type: 'task:updated', payload: { id: task.id, state: 'ACTIVE' } })

  console.log(
    `[session] started: ${meta.id} (${meta.branch ?? 'no branch'}, ${meta.provider})` +
    ` → story:${story.id} task:${task.id}`,
  )
}

export async function onSessionStop(sessionId: string) {
  db.update(sessions)
    .set({ state: 'CLOSED', endedAt: Date.now() })
    .where(eq(sessions.id, sessionId))
    .run()

  broadcast({ type: 'session:closed', payload: { id: sessionId } })
  console.log(`[session] closed: ${sessionId}`)

  // Re-evaluate the task state now that a session has closed
  const session = db
    .select({ taskId: sessions.taskId })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .get()

  if (session?.taskId) {
    reevaluateTask(session.taskId)
  }
}
