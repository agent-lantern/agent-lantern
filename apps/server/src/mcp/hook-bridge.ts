import { renameTask, renameStory } from './actions.js'

// Claude Code's PostToolUse hook fires for MCP tools too, named
// `mcp__<server-name>__<tool-name>` — and unlike the MCP transport's own session
// tracking (never actually wired up, see mcp/session-map.ts), the hook's sessionId
// is always the real one. This is what actually makes rename_task/rename_story work
// reliably, especially with multiple concurrent sessions where the MCP-side
// `getActiveSession` fallback can't tell which session is calling.
const TOOL_PREFIX = 'mcp__agent-lantern__'

export function handleMcpToolCall(sessionId: string, toolName: string | null, toolInput: unknown): void {
  if (!toolName || !toolName.startsWith(TOOL_PREFIX)) return
  const tool = toolName.slice(TOOL_PREFIX.length)
  const args = toolInput && typeof toolInput === 'object' ? (toolInput as Record<string, unknown>) : {}

  if (tool === 'rename_task' && typeof args.name === 'string') {
    renameTask(sessionId, args.name)
  } else if (tool === 'rename_story' && typeof args.name === 'string') {
    renameStory(sessionId, args.name)
  }
}
