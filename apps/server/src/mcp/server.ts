import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { z } from 'zod'
import { randomUUID } from 'crypto'
import { db } from '../db/client.js'
import { sessions, decisions, issues, tasks, stories } from '../db/schema.js'
import { eq, desc } from 'drizzle-orm'
import { broadcast } from '../http/ws.js'
import {
  getContextBlocksForSession,
  getHandoffForSession,
  getPriorDecisions,
} from '../context/resolver.js'
import { getConfig } from '../db/config.js'
import { resolveClaudeSession } from './session-map.js'
import { recordTaskTransition } from '../lifecycle/tasks.js'
import { renameTask, renameStory } from './actions.js'

function getActiveSession(mcpSessionId: string | null) {
  const claudeId = mcpSessionId ? resolveClaudeSession(mcpSessionId) : null
  if (claudeId) {
    return db.select().from(sessions).where(eq(sessions.id, claudeId)).get() ?? null
  }
  // Fall back to most recent active session
  return (
    db.select().from(sessions).where(eq(sessions.state, 'ACTIVE')).orderBy(desc(sessions.startedAt)).limit(1).get() ??
    null
  )
}

export function createMcpServer(): McpServer {
  const server = new McpServer({
    name: 'agent-lantern',
    version: '0.1.0',
  })

  // ── get_context ────────────────────────────────────────────────────────────
  server.tool(
    'get_context',
    'Retrieve context blocks, handoff brief, and prior decisions relevant to the current session',
    {
      repo: z.string().optional().describe('Repository name'),
      branch: z.string().optional().describe('Git branch'),
    },
    async ({ repo, branch }, extra) => {
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)

      const syntheticSession = session ?? {
        id: '',
        repo: repo ?? null,
        branch: branch ?? null,
        cwd: null,
        taskId: null,
        handoffBrief: null,
      }

      const blocks = getContextBlocksForSession(syntheticSession)
      const handoff = getHandoffForSession(syntheticSession)
      const prior = syntheticSession.taskId ? getPriorDecisions(syntheticSession.taskId, 5) : []
      const order = getConfig<string[]>('context_inject_order', [
        'global',
        'project',
        'repo',
        'handoff',
        'decisions',
      ])

      const parts: string[] = []
      for (const block of blocks) {
        const scope = block.scope
        if (!order.includes(scope === 'task' ? 'repo' : scope)) continue
        parts.push(`### ${block.title}${block.stale ? ' ⚠️ (may be outdated)' : ''}\n${block.body}`)
      }
      if (order.includes('handoff') && handoff) {
        parts.push(`---\n${handoff}`)
      }
      if (order.includes('decisions') && prior.length > 0) {
        const lines = prior.map(d => `- **${d.title}**: ${d.rationale}`).join('\n')
        parts.push(`### Prior Decisions\n${lines}`)
      }

      if (session?.taskId) {
        const task = db.select().from(tasks).where(eq(tasks.id, session.taskId)).get()
        const story = task ? db.select().from(stories).where(eq(stories.id, task.storyId)).get() : null
        if (task?.autoNamed || story?.autoNamed) {
          const names = [
            task?.autoNamed ? `task "${task.name}"` : null,
            story?.autoNamed ? `story "${story.name}"` : null,
          ].filter(Boolean).join(' and ')
          parts.push(
            `### Naming\nThe ${names} tracking this work still has a placeholder name ` +
              `(auto-generated from the repo directory, not from what this session is actually doing). ` +
              `Once you understand the goal — no need to wait until the end — call \`rename_task\` ` +
              `(and \`rename_story\` if this represents a distinct feature/initiative spanning more than ` +
              `this one task) with a short, descriptive name. Do this once; it won't be asked again.`,
          )
        }
      }

      return {
        content: [
          {
            type: 'text' as const,
            text: parts.length > 0 ? parts.join('\n\n') : 'No context available for this session.',
          },
        ],
      }
    },
  )

  // ── get_prior_decisions ────────────────────────────────────────────────────
  server.tool(
    'get_prior_decisions',
    'Get architectural decisions made in previous sessions on this task',
    {
      limit: z.number().int().min(1).max(20).optional().default(10),
    },
    async ({ limit }, extra) => {
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)
      if (!session?.taskId) return { content: [{ type: 'text' as const, text: '[]' }] }

      const rows = getPriorDecisions(session.taskId, limit)
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify(
              rows.map(d => ({
                title: d.title,
                rationale: d.rationale,
                alternatives: JSON.parse(d.alternatives as string),
              })),
            ),
          },
        ],
      }
    },
  )

  // ── record_decision ────────────────────────────────────────────────────────
  server.tool(
    'record_decision',
    'Record an architectural or technical decision made during this session',
    {
      title: z.string().max(80).describe('Short description of the decision'),
      rationale: z.string().describe('Why this choice was made'),
      alternatives: z.array(z.string()).optional().describe('Other options considered'),
    },
    async ({ title, rationale, alternatives }, extra) => {
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)
      const task = session?.taskId
        ? db.select().from(tasks).where(eq(tasks.id, session.taskId)).get()
        : null

      const row = {
        id: randomUUID(),
        sessionId: session?.id ?? 'mcp-unknown',
        taskId: task?.id ?? '',
        storyId: task?.storyId ?? '',
        title: title.trim(),
        rationale: rationale.trim(),
        alternatives: JSON.stringify(alternatives ?? []),
        confidence: 1.0,
        source: 'mcp_tool',
        extractedAt: Date.now(),
      }

      db.insert(decisions).values(row).run()
      broadcast({ type: 'decision:new', payload: row as never })

      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ ok: true, decision_id: row.id }) }],
      }
    },
  )

  // ── flag_issue ─────────────────────────────────────────────────────────────
  server.tool(
    'flag_issue',
    'Flag a problem or blocker encountered during this session',
    {
      category: z.string().describe('Issue category (e.g. paralysis, env-missing, approval-pending)'),
      detail: z.string().describe('Specific description of the problem'),
      suggested: z.string().describe('Recommended action for the tech lead'),
    },
    async ({ category, detail, suggested }, extra) => {
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)

      const row = {
        id: randomUUID(),
        sessionId: session?.id ?? 'mcp-unknown',
        taskId: session?.taskId ?? null,
        category,
        severity: 'WARNING' as const,
        detail,
        suggested,
        autoResolved: 0,
        resolvedAt: null,
        resolvedBy: null,
        detectedAt: Date.now(),
      }

      db.insert(issues).values(row as never).run()
      broadcast({ type: 'issue:new', payload: row as never })

      return {
        content: [{ type: 'text' as const, text: JSON.stringify({ ok: true, issue_id: row.id }) }],
      }
    },
  )

  // ── update_task_status ─────────────────────────────────────────────────────
  server.tool(
    'update_task_status',
    'Report progress on the current task',
    {
      status: z.enum(['in_progress', 'blocked', 'done']),
      summary: z.string().describe('Brief description of current state or what was completed'),
    },
    async ({ status }, extra) => {
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)

      if (session?.taskId) {
        const stateMap = { in_progress: 'ACTIVE', blocked: 'BLOCKED', done: 'DONE' } as const
        const newState = stateMap[status]
        const current = db.select({ state: tasks.state }).from(tasks).where(eq(tasks.id, session.taskId)).get()
        if (current) recordTaskTransition(session.taskId, current.state, newState, 'mcp_tool')
        db.update(tasks)
          .set({ state: newState, updatedAt: Date.now() })
          .where(eq(tasks.id, session.taskId))
          .run()
        broadcast({ type: 'task:updated', payload: { id: session.taskId, state: newState } as never })
      }

      return { content: [{ type: 'text' as const, text: JSON.stringify({ ok: true }) }] }
    },
  )

  // ── rename_task ────────────────────────────────────────────────────────────
  server.tool(
    'rename_task',
    'Replace this task\'s auto-generated placeholder name with a short, descriptive one. ' +
      'Only works once — has no effect if the task was already renamed (by you or a human).',
    {
      name: z.string().min(1).max(80).describe('Short, descriptive task name (e.g. "Fix Story Board task detection")'),
    },
    async ({ name }, extra) => {
      // Best-effort only — this almost never resolves the right session with more
      // than one concurrent session (see mcp/session-map.ts). The hook-bridge
      // (apps/server/src/http/routes/hook.ts, watching PostToolUse for this same
      // tool call) is what reliably applies this in practice; renameTask's
      // autoNamed guard makes it safe to also attempt it here.
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)
      const result = session ? renameTask(session.id, name) : { ok: false, reason: 'no active session' }
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] }
    },
  )

  // ── rename_story ───────────────────────────────────────────────────────────
  server.tool(
    'rename_story',
    'Replace this story\'s auto-generated placeholder name with a short, descriptive one. ' +
      'Only use this when the work spans a distinct feature/initiative, not just this one task. ' +
      'Only works once — has no effect if the story was already renamed.',
    {
      name: z.string().min(1).max(80).describe('Short, descriptive story name (e.g. "Session search and history")'),
    },
    async ({ name }, extra) => {
      // Same caveat as rename_task above — this is the fallback path, the
      // hook-bridge is the reliable one.
      const mcpId = (extra as { sessionId?: string }).sessionId ?? null
      const session = getActiveSession(mcpId)
      const result = session ? renameStory(session.id, name) : { ok: false, reason: 'no active session' }
      return { content: [{ type: 'text' as const, text: JSON.stringify(result) }] }
    },
  )

  return server
}
