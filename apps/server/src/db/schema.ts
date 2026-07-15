import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core'

export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  taskId: text('task_id'),
  provider: text('provider').notNull(),
  model: text('model'),
  harnessVersion: text('harness_version'),
  state: text('state').notNull().default('INITIALIZING'),
  cwd: text('cwd'),
  branch: text('branch'),
  repo: text('repo'),
  pid: integer('pid'),
  tokensUsed: integer('tokens_used').notNull().default(0),
  costUsd: real('cost_usd').notNull().default(0),
  // Context window tracking (from Claude Code status-line Notification payload)
  contextUsedPct: real('context_used_pct'),
  contextWindowSize: integer('context_window_size'),
  // Rate limit tracking (5-hour and 7-day quotas)
  rateLimitFiveHourPct: real('rate_limit_5h_pct'),
  rateLimitSevenDayPct: real('rate_limit_7d_pct'),
  rateLimitResetsAt: integer('rate_limit_resets_at'),
  startedAt: integer('started_at').notNull(),
  endedAt: integer('ended_at'),
  handoffBrief: text('handoff_brief'),
  continuation: text('continuation'),
  transcriptPath: text('transcript_path'),
})

export const events = sqliteTable('events', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  type: text('type').notNull(),
  toolName: text('tool_name'),
  payload: text('payload').notNull().default('{}'),
  // Repo-relative path touched by this event (Write/Edit/Read/Bash), stripped of the
  // session's cwd so cross-session matching works across git worktrees, not just a
  // shared working tree. Null for events with no file/path relevance.
  filePath: text('file_path'),
  inputTokens: integer('input_tokens'),
  outputTokens: integer('output_tokens'),
  cacheCreationTokens: integer('cache_creation_tokens'),
  cacheReadTokens: integer('cache_read_tokens'),
  ts: integer('ts').notNull(),
})

export const stories = sqliteTable('stories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  branch: text('branch').notNull().unique(),
  state: text('state').notNull().default('DETECTED'),
  // True until the name is set by a human (PATCH) or by the rename_story MCP tool —
  // gates the get_context naming nudge and prevents renaming something already named.
  autoNamed: integer('auto_named').notNull().default(1),
  tokensUsed: integer('tokens_used').notNull().default(0),
  costUsd: real('cost_usd').notNull().default(0),
  budgetUsd: real('budget_usd'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const tasks = sqliteTable('tasks', {
  id: text('id').primaryKey(),
  storyId: text('story_id').notNull(),
  name: text('name').notNull(),
  repo: text('repo').notNull(),
  branch: text('branch').notNull(),
  provider: text('provider').notNull(),
  model: text('model'),
  state: text('state').notNull().default('PENDING'),
  autoNamed: integer('auto_named').notNull().default(1),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const decisions = sqliteTable('decisions', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  taskId: text('task_id').notNull(),
  storyId: text('story_id').notNull(),
  title: text('title').notNull(),
  rationale: text('rationale').notNull(),
  alternatives: text('alternatives').notNull().default('[]'),
  confidence: real('confidence').notNull().default(0.8),
  source: text('source').notNull().default('bridge'),
  extractedAt: integer('extracted_at').notNull(),
})

export const issues = sqliteTable('issues', {
  id: text('id').primaryKey(),
  sessionId: text('session_id').notNull(),
  taskId: text('task_id'),
  category: text('category').notNull(),
  severity: text('severity').notNull(),
  detail: text('detail').notNull(),
  suggested: text('suggested').notNull(),
  autoResolved: integer('auto_resolved').notNull().default(0),
  resolvedAt: integer('resolved_at'),
  resolvedBy: text('resolved_by'),
  detectedAt: integer('detected_at').notNull(),
})

export const contextBlocks = sqliteTable('context_blocks', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  scope: text('scope').notNull(),
  scopeRef: text('scope_ref'),
  // 'always': auto-injected into every matching session's context bundle.
  // 'on_demand': excluded from automatic injection, only returned via the MCP
  // get_context lookup path — the progressive-disclosure pattern Agent Skills popularized.
  injectionMode: text('injection_mode').notNull().default('always'),
  version: integer('version').notNull().default(1),
  stale: integer('stale').notNull().default(0),
  tags: text('tags').notNull().default('[]'),
  injectedCount: integer('injected_count').notNull().default(0),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const detectionRules = sqliteTable('detection_rules', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
  enabled: integer('enabled').notNull().default(1),
  builtIn: integer('built_in').notNull().default(0),
  conditions: text('conditions').notNull(),
  conditionLogic: text('condition_logic').notNull().default('AND'),
  severity: text('severity').notNull(),
  autoEscalate: integer('auto_escalate').notNull().default(0),
  escalateAfter: integer('escalate_after').notNull().default(10),
  escalateTo: text('escalate_to').notNull().default('CRITICAL'),
  autoResolveOn: text('auto_resolve_on'),
  detailTemplate: text('detail_template').notNull(),
  suggested: text('suggested').notNull(),
  dedupWindowMs: integer('dedup_window_ms').notNull().default(300000),
  tags: text('tags').notNull().default('[]'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const lifecycleEvents = sqliteTable('lifecycle_events', {
  id: text('id').primaryKey(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  fromState: text('from_state').notNull(),
  toState: text('to_state').notNull(),
  trigger: text('trigger').notNull(),
  triggeredBy: text('triggered_by'),
  ts: integer('ts').notNull(),
})

export const providerAdapters = sqliteTable('provider_adapters', {
  id: text('id').primaryKey(),
  providerId: text('provider_id').notNull().unique(),
  enabled: integer('enabled').notNull().default(1),
  eventMap: text('event_map').notNull().default('{}'),
  fieldMap: text('field_map').notNull().default('{}'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const notificationChannels = sqliteTable('notification_channels', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(),
  enabled: integer('enabled').notNull().default(1),
  config: text('config').notNull(),
  minSeverity: text('min_severity').notNull().default('WARNING'),
  eventTypes: text('event_types').notNull().default('["issue:new","budget:alert"]'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const hookRegistrations = sqliteTable('hook_registrations', {
  id: text('id').primaryKey(),
  providerId: text('provider_id').notNull(),
  status: text('status').notNull().default('inactive'),
  registeredAt: integer('registered_at'),
  createdAt: integer('created_at').notNull(),
})

export const budgetConfigs = sqliteTable('budget_configs', {
  id: text('id').primaryKey(),
  scope: text('scope').notNull(),
  scopeRef: text('scope_ref'),
  limitUsd: real('limit_usd').notNull(),
  alertAtPct: real('alert_at_pct').notNull().default(80),
  blockAtPct: real('block_at_pct'),
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
})

export const appConfig = sqliteTable('app_config', {
  key: text('key').primaryKey(),
  value: text('value').notNull(),
  updatedAt: integer('updated_at').notNull(),
})
