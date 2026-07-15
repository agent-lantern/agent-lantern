import fs from 'fs'
import path from 'path'
import os from 'os'
import { getPort } from './shared'

export const SETTINGS_PATH = path.join(os.homedir(), '.claude', 'settings.json')
export const AL_MARKER = '@agent-lantern/claude'
export const MCP_KEY = 'agent-lantern'

const HOOK_SCRIPT_DIR = path.join(__dirname, 'hooks')
const SKILL_DIR = path.join(os.homedir(), '.claude', 'skills', 'agent-lantern')

function isOwnedEntry(entry: unknown): boolean {
  return JSON.stringify(entry).includes(AL_MARKER)
}

// Same skill shipped by the server's inline registration (apps/server/src/claude/register.ts)
// — kept in sync manually since this package and the server's built-in registration are
// two independent ways to register Agent Lantern with Claude Code.
const AGENT_LANTERN_SKILL = `---
name: agent-lantern
description: Use when agent-lantern MCP tools are available (get_context, record_decision, flag_issue, update_task_status, rename_task, rename_story) — explains what each does and when to call it during a coding session.
---

# Agent Lantern

Agent Lantern is an external tool tracking this session's work as a Task under a Story. It exposes MCP tools you should use proactively, without being asked.

## get_context
Call this once, early in the session, before you start working. It returns project conventions, the handoff brief from the last session on this task, and prior architectural decisions. Skip it if you've already called it this session.

## record_decision
Call this whenever you make a non-obvious architectural or technical choice — picking a library, choosing an approach when there were real alternatives, a tradeoff a reviewer would want explained. Include what you considered and rejected, not just what you picked.

## flag_issue
Call this if you hit something a human should know about even if you work around it: a broken assumption, a missing dependency, an environment problem, something that took real effort to resolve.

## update_task_status
Call this when you finish the task, or when you're blocked and can't proceed without human input.

## rename_task / rename_story
The task and story tracking this work start with placeholder names (usually just the repo directory name, not descriptive of the actual work). If \`get_context\`'s response includes a "Naming" section, the current name is still a placeholder. Once you understand what this session is actually about — no need to wait until the end — call \`rename_task\` with a short, specific name (e.g. "Fix Story Board task detection", not "agentmanager" or "bug fix"). Only call \`rename_story\` too if the work represents a distinct feature or initiative broader than this one task. Each only works once; calling it again after it's already been named has no effect.
`

const AL_HOOKS = {
  PreToolUse: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'pre-tool-use.js')}"` }],
    },
  ],
  PostToolUse: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'post-tool-use.js')}"` }],
    },
  ],
  Stop: [{ hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'stop.js')}"` }] }],
  Notification: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'notification.js')}"` }] },
  ],
  SessionStart: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'session-start.js')}"` }] },
  ],
  SessionEnd: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'session-end.js')}"` }] },
  ],
}

export function register() {
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
  } catch { /* first run */ }

  // Hooks — reconcile (drop anything we've registered before, re-add exactly the
  // current canonical set) rather than append-if-missing, so a version bump that
  // changes the hook script path can't silently accumulate duplicate registrations.
  const hooks = (settings.hooks ?? {}) as Record<string, unknown[]>
  const eventKeys = new Set([...Object.keys(hooks), ...Object.keys(AL_HOOKS)])
  let hooksChanged = false
  for (const event of eventKeys) {
    const existing = (hooks[event] ?? []) as unknown[]
    const kept = existing.filter(e => !isOwnedEntry(e))
    const canonical = (AL_HOOKS as Record<string, unknown[]>)[event] ?? []
    const next = [...kept, ...canonical]
    if (JSON.stringify(next) !== JSON.stringify(existing)) {
      hooks[event] = next
      hooksChanged = true
    }
  }

  // Skill — tells Claude when to use the MCP tools below
  fs.mkdirSync(SKILL_DIR, { recursive: true })
  fs.writeFileSync(path.join(SKILL_DIR, 'SKILL.md'), AGENT_LANTERN_SKILL)

  // MCP — write into settings.json (Claude Code), not claude_desktop_config.json (Claude Desktop)
  const mcpServers = (settings.mcpServers ?? {}) as Record<string, unknown>
  let mcpChanged = false
  if (!mcpServers[MCP_KEY]) {
    mcpServers[MCP_KEY] = { type: 'sse', url: `http://localhost:${getPort()}/mcp` }
    mcpChanged = true
  }

  if (hooksChanged || mcpChanged) {
    settings.hooks = hooks
    settings.mcpServers = mcpServers
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true })
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2))
    if (hooksChanged) console.log(`[@agent-lantern/claude] Hooks registered`)
    if (mcpChanged) console.log(`[@agent-lantern/claude] MCP registered`)
  } else {
    console.log('[@agent-lantern/claude] Already registered')
  }
}
