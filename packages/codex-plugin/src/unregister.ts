import fs from 'fs'
import { HOOKS_PATH, AL_MARKER } from './register'

export function unregister() {
  let existing: Record<string, unknown[]> = {}
  try {
    existing = JSON.parse(fs.readFileSync(HOOKS_PATH, 'utf8'))
  } catch {
    console.log('[@agent-lantern/codex] No hooks file found — nothing to remove')
    return
  }

  for (const event of Object.keys(existing)) {
    existing[event] = existing[event].filter(e => !JSON.stringify(e).includes(AL_MARKER))
    if (existing[event].length === 0) delete existing[event]
  }

  fs.writeFileSync(HOOKS_PATH, JSON.stringify(existing, null, 2))
  console.log('[@agent-lantern/codex] Hooks removed')
}
