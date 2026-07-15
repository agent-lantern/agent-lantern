import fs from 'fs'
import { SETTINGS_PATH, AL_MARKER, MCP_KEY } from './register'

export function unregister() {
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
  } catch {
    console.log('[@agent-lantern/claude] No settings file found — nothing to remove')
    return
  }

  // Remove hooks
  const hooks = settings.hooks as Record<string, unknown[]> | undefined
  if (hooks) {
    for (const event of Object.keys(hooks)) {
      hooks[event] = hooks[event].filter(e => !JSON.stringify(e).includes(AL_MARKER))
      if (hooks[event].length === 0) delete hooks[event]
    }
    if (Object.keys(hooks).length === 0) delete settings.hooks
  }

  // Remove MCP entry
  const mcpServers = settings.mcpServers as Record<string, unknown> | undefined
  if (mcpServers?.[MCP_KEY]) {
    delete mcpServers[MCP_KEY]
    if (Object.keys(mcpServers).length === 0) delete settings.mcpServers
  }

  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2))
  console.log('[@agent-lantern/claude] Removed hooks and MCP registration')
}
