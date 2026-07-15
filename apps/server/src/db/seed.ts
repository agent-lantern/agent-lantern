import { db } from './client'
import { providerAdapters, hookRegistrations, appConfig, detectionRules } from './schema'
import { eq } from 'drizzle-orm'

const PROVIDER_SEEDS = [
  {
    id: 'claude-code-v1',
    providerId: 'claude-code',
    enabled: 1,
    eventMap: JSON.stringify({
      PreToolUse: 'pre_tool_use',
      PostToolUse: 'post_tool_use',
      // Stop fires at the end of every turn, not when the session actually ends —
      // see hook.ts's turn:end handling. SessionEnd is the real closure signal.
      Stop: 'turn:end',
      SessionStart: 'session:start',
      SessionEnd: 'session:end',
      Notification: 'notification',
    }),
    fieldMap: JSON.stringify({
      sessionId: 'session_id',
      toolName: 'tool_name',
      toolInput: 'tool_input',
      toolResult: 'tool_response',
      stopReason: 'stop_reason',
    }),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'codex-v1',
    providerId: 'codex',
    enabled: 1,
    eventMap: JSON.stringify({
      SessionStart: 'session:start',
      Stop: 'session:end',
      PreToolUse: 'pre_tool_use',
      PostToolUse: 'post_tool_use',
      UserPromptSubmit: 'prompt_submit',
      PermissionRequest: 'permission_request',
      SubagentStart: 'notification',
      SubagentStop: 'notification',
      PreCompact: 'provider_specific',
      PostCompact: 'provider_specific',
    }),
    fieldMap: JSON.stringify({
      sessionId: 'session_id',
      toolName: 'tool_name',
      toolInput: 'tool_input',
      toolUseId: 'tool_use_id',
      stopReason: 'last_assistant_message',
    }),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
  {
    id: 'gemini-v1',
    providerId: 'gemini',
    enabled: 1,
    eventMap: JSON.stringify({
      SessionStart: 'session:start',
      SessionEnd: 'session:end',
      BeforeTool: 'pre_tool_use',
      AfterTool: 'post_tool_use',
      Notification: 'notification',
      BeforeAgent: 'prompt_submit',
      AfterAgent: 'session:end',
      BeforeModel: 'provider_specific',
      AfterModel: 'provider_specific',
      BeforeToolSelection: 'provider_specific',
      PreCompress: 'provider_specific',
    }),
    fieldMap: JSON.stringify({
      sessionId: 'session_id',
      toolName: 'tool_name',
      toolInput: 'tool_input',
      transcriptPath: 'transcript_path',
    }),
    createdAt: Date.now(),
    updatedAt: Date.now(),
  },
]

const HOOK_REGISTRATION_SEEDS = [
  {
    id: 'claude-code',
    providerId: 'claude-code',
    status: 'inactive',
    registeredAt: null,
    createdAt: Date.now(),
  },
  {
    id: 'codex',
    providerId: 'codex',
    status: 'inactive',
    registeredAt: null,
    createdAt: Date.now(),
  },
  {
    id: 'gemini',
    providerId: 'gemini',
    status: 'inactive',
    registeredAt: null,
    createdAt: Date.now(),
  },
]

const APP_CONFIG_DEFAULTS: Array<{ key: string; value: string }> = [
  { key: 'story_detection_strategy', value: 'branch' },
  { key: 'story_idle_days', value: '7' },
  { key: 'session_idle_timeout_ms', value: '60000' },
  { key: 'session_crash_timeout_ms', value: '120000' },
  { key: 'session_max_age_ms', value: '14400000' },
  { key: 'budget_alert_pct', value: '80' },
  { key: 'budget_critical_pct', value: '95' },
  { key: 'rate_limit_warning_pct', value: '80' },
  { key: 'rate_limit_critical_pct', value: '95' },
  { key: 'context_inject_enabled', value: 'true' },
  { key: 'context_max_chars', value: '8000' },
  { key: 'context_inject_order', value: '["global","project","repo","handoff","decisions"]' },
  { key: 'staleness_days', value: '30' },
  { key: 'command_bridge_enabled', value: 'true' },
  { key: 'command_bridge_rate_limit_ms', value: '5000' },
  { key: 'command_bridge_timeout_ms', value: '60000' },
  { key: 'mcp_enabled', value: 'true' },
  { key: 'notification_enabled', value: 'true' },
  { key: 'event_prune_after_days', value: '90' },
  {
    key: 'cost_model_prices',
    value: JSON.stringify({
      'claude-opus-4-8': { input: 15, output: 75 },
      'claude-sonnet-5': { input: 3, output: 15 },
      'claude-haiku-4-5': { input: 0.8, output: 4 },
      'gemini-2.5-pro': { input: 1.25, output: 10 },
      'gemini-2.5-flash': { input: 0.075, output: 0.3 },
      'codex-auto': { input: 0, output: 0 },
    }),
  },
  // Subscription plan: none | pro | max5 | max20
  { key: 'pricing_subscription_plan', value: 'none' },
  // Pricing rules: ordered list — first rule whose non-empty `match` appears in the model name wins.
  // The rule with match="" is the fallback. All prices are per 1M tokens (USD).
  {
    key: 'pricing_model_rules',
    value: JSON.stringify([
      { match: 'opus', inputPer1M: 15, outputPer1M: 75, cacheWritePer1M: 18.75, cacheReadPer1M: 1.5 },
      { match: 'haiku', inputPer1M: 0.8, outputPer1M: 4, cacheWritePer1M: 1, cacheReadPer1M: 0.08 },
      { match: 'gemini-2.5-pro', inputPer1M: 1.25, outputPer1M: 10, cacheWritePer1M: 0, cacheReadPer1M: 0 },
      { match: 'gemini-2.5-flash', inputPer1M: 0.075, outputPer1M: 0.3, cacheWritePer1M: 0, cacheReadPer1M: 0 },
      { match: '', inputPer1M: 3, outputPer1M: 15, cacheWritePer1M: 3.75, cacheReadPer1M: 0.3 },
    ]),
  },
  {
    key: 'handoff_brief_template',
    value: `# Session Handoff — {{repo}} ({{branch}})

**Session:** {{session_id}}
**Duration:** {{duration_min}} min | **Tokens:** {{tokens_used}} | **Cost:** {{cost_usd}}

## What happened
{{decisions_count}} decisions made, {{issues_count}} issues detected, {{event_count}} events.

## Decisions
{{decisions_list}}

## Open Issues
{{issues_list}}

## Continue from here
{{continuation}}`,
  },
  {
    key: 'bridge_prompt_template',
    value: `Analyse this Claude Code session transcript and extract all architectural and technical decisions made. Return ONLY a JSON array.

Each decision must have: title (max 80 chars), rationale (why this choice), alternatives (array of strings, may be empty).

Transcript:
{{transcript}}

Return format: [{"title":"...","rationale":"...","alternatives":["..."]}]`,
  },
  { key: 'context_inject_order', value: '["global","project","repo","handoff","decisions"]' },
  { key: 'onboarding_complete', value: 'false' },
  { key: 'codex_transcript_path_template', value: '~/.codex/logs/{{session_id}}.jsonl' },
]

// Governance rules for the built-in intel engine detectors (engine.ts reads this
// table at fire-time — enabled/severity/autoEscalate/escalateAfter/escalateTo are
// all live-editable from Settings > Configuration > Escalation rules).
const DETECTION_RULE_SEEDS = [
  {
    id: 'rule:permission_request',
    name: 'Permission requested',
    description: 'The agent is blocked waiting on a permission approval.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 1,
    escalateAfter: 3,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: 'Agent requested permission: {{message}}',
    suggested: 'Review the permission request and decide whether to allow or deny it.',
    dedupWindowMs: 60_000,
    tags: '[]',
  },
  {
    id: 'rule:context_high',
    name: 'Context window high',
    description: 'Context window usage crossed the high-water mark.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 1,
    escalateAfter: 3,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: 'Context window is {{contextUsedPct}}% full.',
    suggested: 'Consider compacting the context or starting a new session soon.',
    dedupWindowMs: 300_000,
    tags: '[]',
  },
  {
    id: 'rule:context_critical',
    name: 'Context window critical',
    description: 'Context window is approaching its hard limit.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'CRITICAL' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: 'Context window is {{contextUsedPct}}% full — approaching hard limit.',
    suggested: 'Compact now or start a continuation session immediately.',
    dedupWindowMs: 120_000,
    tags: '[]',
  },
  {
    id: 'rule:rate_limit_warning',
    name: 'Rate limit warning',
    description: 'Approaching the 5-hour or 7-day usage quota.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 1,
    escalateAfter: 3,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: '5-hour rate limit at {{rateLimitFiveHourPct}}%.',
    suggested: 'Slow down token-heavy operations or switch models temporarily.',
    dedupWindowMs: 300_000,
    tags: '[]',
  },
  {
    id: 'rule:rate_limit_critical',
    name: 'Rate limit critical',
    description: 'Usage quota is essentially exhausted.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'CRITICAL' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: 'Rate limit critical: {{rateLimitFiveHourPct}}%.',
    suggested: 'Pause the agent until the rate limit resets or use a different model.',
    dedupWindowMs: 120_000,
    tags: '[]',
  },
  {
    id: 'rule:rate_limit_7d_warning',
    name: '7-day quota warning',
    description: 'Approaching the 7-day rolling usage quota.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: '7-day rate limit at {{rateLimitSevenDayPct}}%.',
    suggested: 'Pace remaining work across the week or plan for a provider switch.',
    dedupWindowMs: 3_600_000,
    tags: '[]',
  },
  {
    id: 'rule:scope_drift',
    name: 'Scope drift',
    description: "Agent wrote to a path outside the session's working directory.",
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: 'Agent wrote to {{filePath}}, outside the session working directory.',
    suggested: 'Redirect the agent or confirm the new scope is intentional.',
    dedupWindowMs: 600_000,
    tags: '[]',
  },
  {
    id: 'rule:file_conflict',
    name: 'Cross-session file conflict',
    description: 'Two sessions in the same repo wrote the same file recently.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'CRITICAL' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: '{{filePath}} was also written by session {{otherSession}} in the last few minutes.',
    suggested: 'Coordinate between sessions — two agents may be overwriting each other.',
    dedupWindowMs: 300_000,
    tags: '[]',
  },
  {
    id: 'rule:credential_access',
    name: 'Credential file access',
    description: 'Agent read or ran a command against a credential-shaped path.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'INFO' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'WARNING' as const,
    autoResolveOn: null,
    detailTemplate: 'Agent accessed {{filePath}}.',
    suggested: 'Confirm this was intentional for the task.',
    dedupWindowMs: 600_000,
    tags: '[]',
  },
  {
    id: 'rule:permission_escalation',
    name: 'Permission mode escalation',
    description: 'A provider settings file was changed to widen tool-approval permissions.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'CRITICAL' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'CRITICAL' as const,
    autoResolveOn: null,
    detailTemplate: '{{filePath}} changed to widen tool-approval permissions.',
    suggested: 'Review before the new mode takes effect — do not assume this was user-initiated.',
    dedupWindowMs: 3_600_000,
    tags: '[]',
  },
  {
    id: 'rule:unverified_completion',
    name: 'Unverified completion',
    description: 'A turn ended without running a test, build, or health-check command.',
    enabled: 1,
    builtIn: 1,
    conditions: '{}',
    conditionLogic: 'AND',
    severity: 'WARNING' as const,
    autoEscalate: 0,
    escalateAfter: 10,
    escalateTo: 'WARNING' as const,
    autoResolveOn: null,
    detailTemplate: 'Turn ended with no test/build/curl command in the last {{lookbackCount}} tool calls.',
    suggested: 'Verify the change actually works before treating the task as done.',
    // This now runs on every turn (Stop), not once at true session end — without a
    // dedup window, a multi-turn conversation would spam one issue per turn.
    dedupWindowMs: 600_000,
    tags: '[]',
  },
]

export function seedDatabase() {
  // Provider adapters
  for (const adapter of PROVIDER_SEEDS) {
    const existing = db
      .select({ id: providerAdapters.id })
      .from(providerAdapters)
      .where(eq(providerAdapters.id, adapter.id))
      .get()
    if (!existing) {
      db.insert(providerAdapters).values(adapter).run()
    }
  }

  // Hook registrations
  for (const reg of HOOK_REGISTRATION_SEEDS) {
    const existing = db
      .select({ id: hookRegistrations.id })
      .from(hookRegistrations)
      .where(eq(hookRegistrations.id, reg.id))
      .get()
    if (!existing) {
      db.insert(hookRegistrations).values(reg).run()
    }
  }

  // App config defaults (only insert missing keys — never overwrite user changes)
  const now = Date.now()
  for (const { key, value } of APP_CONFIG_DEFAULTS) {
    const existing = db
      .select({ key: appConfig.key })
      .from(appConfig)
      .where(eq(appConfig.key, key))
      .get()
    if (!existing) {
      db.insert(appConfig).values({ key, value, updatedAt: now }).run()
    }
  }

  // Detection rules (built-in governance defaults — only insert missing rows)
  for (const rule of DETECTION_RULE_SEEDS) {
    const existing = db
      .select({ id: detectionRules.id })
      .from(detectionRules)
      .where(eq(detectionRules.id, rule.id))
      .get()
    if (!existing) {
      db.insert(detectionRules).values({ ...rule, createdAt: now, updatedAt: now }).run()
    }
  }

  console.log('[db] seed complete')
}
