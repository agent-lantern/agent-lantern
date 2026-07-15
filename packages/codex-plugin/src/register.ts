import fs from 'fs'
import path from 'path'
import os from 'os'

export const HOOKS_PATH = path.join(os.homedir(), '.codex', 'hooks.json')
export const AL_MARKER = '@agent-lantern/codex'

const HOOK_SCRIPT_DIR = path.join(__dirname, 'hooks')

const AL_HOOKS = {
  SessionStart: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'session-start.js')}"` }],
    },
  ],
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
  Stop: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'stop.js')}"` }] },
  ],
  UserPromptSubmit: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOK_SCRIPT_DIR, 'prompt-submit.js')}"` }] },
  ],
}

export function register() {
  if (process.platform === 'win32') {
    console.warn('[@agent-lantern/codex] Codex hooks are not supported on Windows. Skipping.')
    return
  }

  let existing: Record<string, unknown> = {}
  try {
    existing = JSON.parse(fs.readFileSync(HOOKS_PATH, 'utf8'))
  } catch { /* first run */ }

  let changed = false
  for (const [event, entries] of Object.entries(AL_HOOKS)) {
    const current = (existing[event] ?? []) as unknown[]
    const hasAl = current.some(e => JSON.stringify(e).includes(AL_MARKER))
    if (!hasAl) {
      existing[event] = [...current, ...entries]
      changed = true
    }
  }

  if (changed) {
    fs.mkdirSync(path.dirname(HOOKS_PATH), { recursive: true })
    fs.writeFileSync(HOOKS_PATH, JSON.stringify(existing, null, 2))
    console.log('[@agent-lantern/codex] Hooks registered')
  } else {
    console.log('[@agent-lantern/codex] Already registered')
  }
}
