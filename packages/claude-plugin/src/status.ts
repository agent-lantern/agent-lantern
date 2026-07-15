import fs from 'fs'
import { SETTINGS_PATH, AL_MARKER, MCP_KEY } from './register'

export function status() {
  let raw = ''
  try {
    raw = fs.readFileSync(SETTINGS_PATH, 'utf8')
  } catch {
    console.log('[@agent-lantern/claude] Settings file not found (~/.claude/settings.json)')
    return
  }

  const hooksOk = raw.includes(AL_MARKER)
  let mcpOk = false
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const mcp = parsed.mcpServers as Record<string, unknown> | undefined
    mcpOk = !!(mcp?.[MCP_KEY])
  } catch { /* invalid JSON */ }

  console.log(`[@agent-lantern/claude] Hooks:  ${hooksOk ? '✓ registered' : '✗ not registered'}`)
  console.log(`[@agent-lantern/claude] MCP:    ${mcpOk ? '✓ registered' : '✗ not registered'}`)

  if (!hooksOk || !mcpOk) {
    console.log('\nRun: npx @agent-lantern/claude register')
  }
}
