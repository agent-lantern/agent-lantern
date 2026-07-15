import { Hono } from 'hono'
import { randomUUID } from 'crypto'
import os from 'os'
import path from 'path'
import { db } from '../../db/client'
import { events, sessions, providerAdapters } from '../../db/schema'
import { eq, and, isNull } from 'drizzle-orm'
import { broadcast } from '../ws'
import { onEvent, checkUnverifiedCompletion } from '../../intel/engine'
import { handleMcpToolCall } from '../../mcp/hook-bridge'
import { onSessionStart, onSessionStop, type SessionMeta } from '../../lifecycle/sessions'
import { getBranchFromCwd, getRepoName } from '../../watchers/git'
import type { Provider } from '@am/shared'
import { computeCost } from '../../pricing'
import { extractFilePath, extractBashCommand, toRepoRelativePath, PATH_RELEVANT_TOOLS } from '../../intel/paths'
import { getConfig } from '../../db/config'

// Codex doesn't send its transcript path in hook payloads (unlike Claude Code and
// Gemini, which do) — fall back to the configured on-disk convention instead.
function resolveTranscriptPath(provider: string, sessionId: string, provided: string | null): string | null {
  if (provided) return provided
  if (provider !== 'codex') return null
  const template = getConfig<string>('codex_transcript_path_template', '~/.codex/logs/{{session_id}}.jsonl')
  const expanded = template.replace(/^~(?=[/\\]|$)/, os.homedir()).replace('{{session_id}}', sessionId)
  return path.normalize(expanded)
}

export const hookRouter = new Hono()

interface ParsedAdapter {
  eventMap: Record<string, string>
  fieldMap: Record<string, string>
}

// 5-second in-memory cache to avoid per-request DB reads
const adapterCache = new Map<string, { adapter: ParsedAdapter; expires: number }>()

function getAdapter(providerId: string): ParsedAdapter | null {
  const cached = adapterCache.get(providerId)
  if (cached && cached.expires > Date.now()) return cached.adapter

  const row = db
    .select()
    .from(providerAdapters)
    .where(and(eq(providerAdapters.providerId, providerId), eq(providerAdapters.enabled, 1)))
    .get()

  if (!row) return null

  const adapter: ParsedAdapter = {
    eventMap: JSON.parse(row.eventMap) as Record<string, string>,
    fieldMap: JSON.parse(row.fieldMap) as Record<string, string>,
  }
  adapterCache.set(providerId, { adapter, expires: Date.now() + 5000 })
  return adapter
}

interface CanonicalEvent {
  type: string
  provider: string
  sessionId: string
  toolName?: string | null
  toolInput?: unknown
  toolResult?: unknown
  stopReason?: string | null
  transcriptPath?: string | null
  model?: string | null
  providerVersion?: string | null
  cwd?: string | null
  ts: number
  [key: string]: unknown
}

function normalise(raw: Record<string, unknown>): CanonicalEvent | null {
  const provider = String(raw.provider ?? 'claude-code')
  const adapter = getAdapter(provider)

  // Translate event name
  const hookEvent = String(raw.hook ?? raw.hook_event_name ?? '')
  const eventType = adapter?.eventMap[hookEvent] ?? hookEvent

  // Apply field map: canonical → providerField, copy raw[providerField] → out[canonical]
  const out: Record<string, unknown> = { ...raw }
  if (adapter) {
    for (const [canonical, actual] of Object.entries(adapter.fieldMap)) {
      if (actual in raw) out[canonical] = raw[actual]
    }
  }

  // sessionId must be present
  const sessionId = String(out.sessionId ?? out.session_id ?? '')
  if (!sessionId) return null

  return {
    ...out,
    type: eventType,
    provider,
    sessionId,
    ts: typeof out.ts === 'number' ? out.ts : Date.now(),
  } as CanonicalEvent
}

function computeFilePath(canonical: CanonicalEvent): string | null {
  const toolName = canonical.toolName ?? null
  if (!toolName || !PATH_RELEVANT_TOOLS.has(toolName)) return null

  const raw = toolName === 'Bash' ? extractBashCommand(canonical.toolInput) : extractFilePath(canonical.toolInput)
  if (!raw) return null

  const session = db
    .select({ cwd: sessions.cwd })
    .from(sessions)
    .where(eq(sessions.id, canonical.sessionId))
    .get()

  // For Bash we store the raw command text (conflict/credential matching runs regexes
  // against it directly) — only Write/Edit/Read paths get repo-relative normalization.
  return toolName === 'Bash' ? raw : toRepoRelativePath(session?.cwd ?? null, raw)
}

function storeEvent(canonical: CanonicalEvent) {
  const row = {
    id: randomUUID(),
    sessionId: canonical.sessionId,
    type: canonical.type,
    toolName: canonical.toolName ?? null,
    payload: JSON.stringify({
      toolInput: canonical.toolInput,
      toolResult: canonical.toolResult,
    }),
    filePath: computeFilePath(canonical),
    inputTokens: null,
    outputTokens: null,
    ts: canonical.ts,
  }
  db.insert(events).values(row).run()
  return row
}

async function ensureSession(canonical: CanonicalEvent) {
  const { sessionId, provider, model, providerVersion, cwd, transcriptPath } = canonical

  const existing = db
    .select({ id: sessions.id, state: sessions.state })
    .from(sessions)
    .where(eq(sessions.id, sessionId))
    .get()

  if (!existing) {
    const branch = getBranchFromCwd(cwd ?? null)
    const repo = getRepoName(cwd ?? null)
    const now = Date.now()

    const validProviders: Provider[] = ['claude-code', 'gemini', 'codex']
    const typedProvider: Provider = validProviders.includes(provider as Provider)
      ? (provider as Provider)
      : 'claude-code'

    const row = {
      id: sessionId,
      taskId: null as string | null,
      provider: typedProvider,
      model: (model as string | null) ?? null,
      harnessVersion: (providerVersion as string | null) ?? null,
      state: 'INITIALIZING' as const,
      cwd: (cwd as string | null) ?? null,
      branch: branch as string | null,
      repo: repo as string | null,
      pid: null as number | null,
      tokensUsed: 0,
      costUsd: 0,
      startedAt: now,
      endedAt: null as number | null,
      handoffBrief: null as string | null,
      continuation: null as string | null,
      transcriptPath: resolveTranscriptPath(typedProvider, sessionId, (transcriptPath as string | null) ?? null),
    }
    db.insert(sessions).values(row).run()
    broadcast({ type: 'session:created', payload: row })

    const meta: SessionMeta = { ...row }
    await onSessionStart(meta)
  } else if (existing.state === 'INITIALIZING') {
    db.update(sessions).set({ state: 'ACTIVE' }).where(eq(sessions.id, sessionId)).run()
    broadcast({ type: 'session:updated', payload: { id: sessionId, state: 'ACTIVE' } })
  }
}

hookRouter.post('/', async c => {
  let raw: Record<string, unknown>
  try {
    raw = await c.req.json()
  } catch {
    return c.json({ ok: false, error: 'invalid JSON' }, 400)
  }

  const canonical = normalise(raw)
  if (!canonical) {
    // Missing sessionId — ignore silently (hooks must not block the agent)
    return c.json({ ok: true })
  }

  const { type, sessionId } = canonical

  if (type === 'session:start') {
    await ensureSession(canonical)
    return c.json({ ok: true })
  }

  // Claude Code's Stop hook fires at the end of every turn, not when the session
  // actually ends — there's no "the whole terminal session is over" signal there.
  // We treat it as a turn boundary: persist whatever usage this turn's payload
  // carries, and check whether the agent called something done without verifying
  // it. Actual closure is driven by the real SessionEnd hook below.
  if (type === 'turn:end') {
    await ensureSession(canonical)
    storeEvent(canonical)

    const usage = canonical.usage as Record<string, number> | undefined
    if (usage) {
      const inputTokens = usage.input_tokens ?? 0
      const outputTokens = usage.output_tokens ?? 0
      const cacheWriteTokens = usage.cache_creation_input_tokens ?? 0
      const cacheReadTokens = usage.cache_read_input_tokens ?? 0
      const totalTokens = inputTokens + outputTokens + cacheWriteTokens + cacheReadTokens
      const model = (canonical.model as string | null) ?? null
      const { costUsd } = computeCost(model, inputTokens, outputTokens, cacheWriteTokens, cacheReadTokens)

      db.update(sessions)
        .set({
          tokensUsed: totalTokens,
          costUsd,
          ...(model ? { model } : {}),
        })
        .where(eq(sessions.id, sessionId))
        .run()
    } else if (canonical.model) {
      db.update(sessions)
        .set({ model: canonical.model as string })
        .where(and(eq(sessions.id, sessionId), isNull(sessions.model)))
        .run()
    }

    checkUnverifiedCompletion(sessionId)
    return c.json({ ok: true })
  }

  // The real "this session is over" signal (Claude Code's SessionEnd hook, or
  // whatever a provider maps to this canonical type) — this is what actually
  // closes the session, unlike turn:end above.
  if (type === 'session:end') {
    await ensureSession(canonical)
    storeEvent(canonical)
    await onSessionStop(sessionId)
    return c.json({ ok: true })
  }

  // All other events: ensure session, store, broadcast, run engine
  await ensureSession(canonical)
  const ev = storeEvent(canonical)
  broadcast({
    type: 'event:new',
    payload: {
      id: ev.id,
      sessionId: ev.sessionId,
      type: ev.type as import('@am/shared').EventType,
      toolName: ev.toolName,
      payload: ev.payload,
      inputTokens: ev.inputTokens,
      outputTokens: ev.outputTokens,
      ts: ev.ts,
    },
  })

  if (type !== 'provider_specific') {
    onEvent(sessionId, ev)
  }

  if (type === 'post_tool_use') {
    handleMcpToolCall(sessionId, canonical.toolName ?? null, canonical.toolInput)
  }

  // Store transcript path if Gemini provides it
  if (canonical.transcriptPath) {
    db.update(sessions)
      .set({ transcriptPath: canonical.transcriptPath as string })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.transcriptPath)))
      .run()
  }

  // Backfill harness version and model if a later event carries them
  if (canonical.providerVersion) {
    db.update(sessions)
      .set({ harnessVersion: canonical.providerVersion as string })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.harnessVersion)))
      .run()
  }

  if (canonical.model) {
    db.update(sessions)
      .set({ model: canonical.model as string })
      .where(and(eq(sessions.id, sessionId), isNull(sessions.model)))
      .run()
  }

  return c.json({ ok: true })
})
