// Maps MCP transport session IDs to Claude session IDs so tools know which session is calling
const map = new Map<string, string>()

export function linkMcpSession(mcpSessionId: string, claudeSessionId: string) {
  map.set(mcpSessionId, claudeSessionId)
}

export function resolveClaudeSession(mcpSessionId: string): string | null {
  return map.get(mcpSessionId) ?? null
}

export function unlinkMcpSession(mcpSessionId: string) {
  map.delete(mcpSessionId)
}
