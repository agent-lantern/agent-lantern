import { randomUUID } from 'crypto'
import { db } from '../db/client'
import { issues, detectionRules, sessions, events } from '../db/schema'
import { and, eq, gt, ne, desc } from 'drizzle-orm'
import { broadcast } from '../http/ws'
import type { DetectionRule } from '@am/shared'
import {
  extractFilePath,
  extractWriteContent,
  looksAbsolute,
  matchesCredentialPath,
  matchesPermissionEscalation,
  matchesVerificationCommand,
  SETTINGS_PATH_RE,
  WRITE_TOOLS,
} from './paths'

interface EventContext {
  sessionId: string
  event: StoredEvent
  payload: Record<string, unknown>
}

interface StoredEvent {
  id: string
  type: string
  toolName: string | null
  payload: string
  filePath?: string | null
  ts: number
}

// Producing the human-readable detail string is payload-shape-dependent and stays
// in code. Whether a rule fires at all, at what severity, and whether repeated
// firings escalate it — that's all governed by the `detection_rules` row, editable
// in Settings > Configuration > Escalation rules.
const RULE_DETAIL: Record<string, (ctx: EventContext) => string> = {
  'rule:permission_request': ctx =>
    `Agent requested permission: ${ctx.payload.message ?? ctx.payload.toolName ?? 'unknown'}`,
  'rule:context_high': ctx => `Context window is ${ctx.payload.contextUsedPct}% full.`,
  'rule:context_critical': ctx =>
    `Context window is ${ctx.payload.contextUsedPct}% full — approaching hard limit.`,
  'rule:rate_limit_warning': ctx => `5-hour rate limit at ${ctx.payload.rateLimitFiveHourPct}%.`,
  'rule:rate_limit_critical': ctx => {
    const resetsAt = ctx.payload.rateLimitResetsAt
    const when = resetsAt
      ? ` Resets at ${new Date(resetsAt as number).toLocaleTimeString()}.`
      : ''
    return `Rate limit critical: ${ctx.payload.rateLimitFiveHourPct}%.${when}`
  },
  'rule:rate_limit_7d_warning': ctx => `7-day rate limit at ${ctx.payload.rateLimitSevenDayPct}%.`,
  'rule:scope_drift': ctx => `Agent wrote to ${ctx.payload.filePath}, outside the session working directory.`,
  'rule:file_conflict': ctx =>
    `${ctx.payload.filePath} was also written by session ${ctx.payload.otherSession} in the last few minutes.`,
  'rule:credential_access': ctx => `Agent accessed ${ctx.payload.filePath}.`,
  'rule:permission_escalation': ctx =>
    `${ctx.payload.filePath} changed to widen tool-approval permissions.`,
  'rule:unverified_completion': ctx =>
    `Session ended with no test/build/curl command in the last ${ctx.payload.lookbackCount} tool calls.`,
}

// ── Rule lookup: 5s in-memory cache, same pattern as hook.ts's provider-adapter cache ──
const ruleCache = new Map<string, { rule: DetectionRule | null; expires: number }>()

function getRule(id: string): DetectionRule | null {
  const cached = ruleCache.get(id)
  if (cached && cached.expires > Date.now()) return cached.rule
  const row = (db.select().from(detectionRules).where(eq(detectionRules.id, id)).get() ??
    null) as DetectionRule | null
  ruleCache.set(id, { rule: row, expires: Date.now() + 5000 })
  return row
}

// Called by the detection-rules route after a PATCH so an edit takes effect immediately
export function invalidateRuleCache(id: string): void {
  ruleCache.delete(id)
}

// ── Dedup: check if same rule fired for same session within window ─────────────
function isDuplicate(sessionId: string, ruleId: string, windowMs: number): boolean {
  const since = Date.now() - windowMs
  const row = db
    .select({ id: issues.id })
    .from(issues)
    .where(
      and(
        eq(issues.sessionId, sessionId),
        eq(issues.category, ruleId),
        gt(issues.detectedAt, since),
      ),
    )
    .get()
  return !!row
}

// Total times this rule has fired for this session before (across dedup windows) —
// used to decide whether a repeat-offender rule should escalate its severity.
function countOccurrences(sessionId: string, ruleId: string): number {
  return db
    .select({ id: issues.id })
    .from(issues)
    .where(and(eq(issues.sessionId, sessionId), eq(issues.category, ruleId)))
    .all().length
}

function fireIssue(ctx: EventContext, ruleId: string) {
  const rule = getRule(ruleId)
  if (!rule || !rule.enabled) return
  if (isDuplicate(ctx.sessionId, ruleId, rule.dedupWindowMs)) return

  const detailFn = RULE_DETAIL[ruleId]
  const detail = detailFn ? detailFn(ctx) : rule.detailTemplate

  const priorCount = countOccurrences(ctx.sessionId, ruleId)
  const severity =
    rule.autoEscalate && priorCount + 1 >= rule.escalateAfter ? rule.escalateTo : rule.severity

  const now = Date.now()
  const row = {
    id: randomUUID(),
    sessionId: ctx.sessionId,
    taskId: null as string | null,
    category: ruleId,
    severity,
    detail,
    suggested: rule.suggested,
    autoResolved: 0,
    resolvedAt: null as number | null,
    resolvedBy: null as string | null,
    detectedAt: now,
  }

  db.insert(issues).values(row).run()
  broadcast({ type: 'issue:new', payload: row })
}

// Claude Code's Notification hook only carries a free-text message — permission
// prompts arrive through this channel, not as a distinct event type (that only
// exists for Codex's dedicated PermissionRequest hook).
const PERMISSION_MESSAGE_RE = /permission|approv|waiting for your (input|response)/i

function checkScopeDrift(ctx: EventContext, filePath: string) {
  if (!looksAbsolute(filePath)) return // relative → toRepoRelativePath already resolved it inside cwd
  fireIssue({ ...ctx, payload: { ...ctx.payload, filePath } }, 'rule:scope_drift')
}

function checkFileConflict(ctx: EventContext, filePath: string) {
  const session = db.select({ repo: sessions.repo }).from(sessions).where(eq(sessions.id, ctx.sessionId)).get()
  if (!session?.repo) return

  const windowMs = 300_000
  const cutoff = Date.now() - windowMs

  const other = db
    .select({ sessionId: events.sessionId, ts: events.ts })
    .from(events)
    .innerJoin(sessions, eq(events.sessionId, sessions.id))
    .where(
      and(
        eq(events.filePath, filePath),
        eq(sessions.repo, session.repo),
        ne(events.sessionId, ctx.sessionId),
        gt(events.ts, cutoff),
      ),
    )
    .orderBy(desc(events.ts))
    .limit(1)
    .get()

  if (other) {
    fireIssue({ ...ctx, payload: { ...ctx.payload, filePath, otherSession: other.sessionId } }, 'rule:file_conflict')
  }
}

function checkCredentialAccess(ctx: EventContext, value: string) {
  if (!matchesCredentialPath(value)) return
  fireIssue({ ...ctx, payload: { ...ctx.payload, filePath: value } }, 'rule:credential_access')
}

function checkPermissionEscalation(ctx: EventContext, filePath: string, toolInput: unknown) {
  if (!SETTINGS_PATH_RE.test(filePath)) return
  const content = extractWriteContent(toolInput)
  if (!content || !matchesPermissionEscalation(content)) return
  fireIssue({ ...ctx, payload: { ...ctx.payload, filePath } }, 'rule:permission_escalation')
}

// ── Main entry point called by hook.ts ──────────────────────────────────────
export function onEvent(sessionId: string, event: StoredEvent): void {
  let payload: Record<string, unknown> = {}
  try {
    payload = JSON.parse(event.payload) as Record<string, unknown>
  } catch {
    /* empty */
  }

  const ctx: EventContext = { sessionId, event, payload }

  if (event.type === 'permission_request') {
    fireIssue(ctx, 'rule:permission_request')
    return
  }

  if (event.type === 'notification') {
    const message = String(payload.message ?? '')
    if (PERMISSION_MESSAGE_RE.test(message)) {
      fireIssue(ctx, 'rule:permission_request')
    }

    const ctxPct = Number(payload.contextUsedPct ?? payload.context_used_pct ?? 0)
    const rlPct = Number(payload.rateLimitFiveHourPct ?? payload.rate_limit_5h_pct ?? 0)
    const rlPct7d = Number(payload.rateLimitSevenDayPct ?? payload.rate_limit_7d_pct ?? 0)
    const resetsAt = payload.rateLimitResetsAt ?? payload.rate_limit_resets_at

    const enrichedCtx = {
      ...ctx,
      payload: {
        ...payload,
        contextUsedPct: ctxPct,
        rateLimitFiveHourPct: rlPct,
        rateLimitSevenDayPct: rlPct7d,
        rateLimitResetsAt: resetsAt,
      },
    }

    if (ctxPct >= 95) fireIssue(enrichedCtx, 'rule:context_critical')
    else if (ctxPct >= 85) fireIssue(enrichedCtx, 'rule:context_high')

    if (rlPct >= 95) fireIssue(enrichedCtx, 'rule:rate_limit_critical')
    else if (rlPct >= 80) fireIssue(enrichedCtx, 'rule:rate_limit_warning')

    if (rlPct7d >= 80) fireIssue(enrichedCtx, 'rule:rate_limit_7d_warning')
    return
  }

  if (event.type === 'post_tool_use' && event.toolName) {
    const toolInput = payload.toolInput

    if (WRITE_TOOLS.has(event.toolName)) {
      const filePath = event.filePath ?? extractFilePath(toolInput)
      if (filePath) {
        checkScopeDrift(ctx, filePath)
        checkFileConflict(ctx, filePath)
        checkPermissionEscalation(ctx, filePath, toolInput)
      }
    }

    if (event.filePath) {
      checkCredentialAccess(ctx, event.filePath)
    }
  }
}

// Called from hook.ts on turn:end (Claude Code's Stop hook — end of a turn, not end
// of the session) — "runs locally" and "verified working" get conflated unless
// something observable (test/build/curl/health-check) ran before the agent called
// this step done.
export function checkUnverifiedCompletion(sessionId: string): void {
  const lookback = 20
  const recent = db
    .select({ toolName: events.toolName, filePath: events.filePath })
    .from(events)
    .where(and(eq(events.sessionId, sessionId), eq(events.toolName, 'Bash')))
    .orderBy(desc(events.ts))
    .limit(lookback)
    .all()

  const verified = recent.some(e => e.filePath && matchesVerificationCommand(e.filePath))
  if (verified) return

  const ctx: EventContext = {
    sessionId,
    event: { id: '', type: 'session:end', toolName: null, payload: '{}', ts: Date.now() },
    payload: { lookbackCount: lookback },
  }
  fireIssue(ctx, 'rule:unverified_completion')
}
