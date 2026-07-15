import fs from 'fs'
import path from 'path'
import os from 'os'

export const SETTINGS_PATH = path.join(os.homedir(), '.gemini', 'settings.json')
export const AL_MARKER = '@agent-lantern/gemini'

const HOOK_SCRIPT_DIR = path.join(__dirname, 'hooks')

const AL_HOOKS = {
  SessionStart: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'session-start.js')}"` }] },
  ],
  BeforeTool: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'before-tool.js')}"`, timeout: 3000 }],
    },
  ],
  AfterTool: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'after-tool.js')}"`, timeout: 3000 }],
    },
  ],
  SessionEnd: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'session-end.js')}"` }] },
  ],
  Notification: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'notification.js')}"` }] },
  ],
}

export function register() {
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
  } catch { /* first run */ }

  const hooks = (settings.hooks ?? {}) as Record<string, unknown[]>
  let changed = false

  for (const [event, entries] of Object.entries(AL_HOOKS)) {
    const existing = (hooks[event] ?? []) as unknown[]
    const hasAl = existing.some(e => JSON.stringify(e).includes(AL_MARKER))
    if (!hasAl) {
      hooks[event] = [...existing, ...entries]
      changed = true
    }
  }

  if (changed) {
    settings.hooks = hooks
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true })
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2))
    console.log('[@agent-lantern/gemini] Hooks registered')
  } else {
    console.log('[@agent-lantern/gemini] Already registered')
  }
}
