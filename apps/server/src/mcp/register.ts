import fs from 'fs'
import path from 'path'
import os from 'os'

const CLAUDE_SETTINGS = path.join(os.homedir(), '.claude', 'settings.json')
const MCP_KEY = 'agent-lantern'

export function registerMcpServer(port: number) {
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(CLAUDE_SETTINGS, 'utf8'))
  } catch {
    /* file may not exist yet */
  }

  const mcpServers = (settings.mcpServers ?? {}) as Record<string, unknown>

  if (!mcpServers[MCP_KEY]) {
    mcpServers[MCP_KEY] = {
      type: 'sse',
      url: `http://localhost:${port}/mcp`,
    }
    settings.mcpServers = mcpServers
    fs.mkdirSync(path.dirname(CLAUDE_SETTINGS), { recursive: true })
    fs.writeFileSync(CLAUDE_SETTINGS, JSON.stringify(settings, null, 2))
    console.log(`[mcp] Registered agent-lantern MCP server at http://localhost:${port}/mcp`)
  } else {
    console.log('[mcp] MCP server already registered')
  }
}

export function unregisterMcpServer() {
  try {
    const settings = JSON.parse(fs.readFileSync(CLAUDE_SETTINGS, 'utf8')) as Record<string, unknown>
    const mcpServers = settings.mcpServers as Record<string, unknown> | undefined
    if (mcpServers?.[MCP_KEY]) {
      delete mcpServers[MCP_KEY]
      if (Object.keys(mcpServers).length === 0) delete settings.mcpServers
      fs.writeFileSync(CLAUDE_SETTINGS, JSON.stringify(settings, null, 2))
      console.log('[mcp] MCP server entry removed')
    }
  } catch {
    /* nothing to remove */
  }
}
