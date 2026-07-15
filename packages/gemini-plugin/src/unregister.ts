import fs from 'fs'
import { SETTINGS_PATH, AL_MARKER } from './register'

export function unregister() {
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'))
  } catch {
    console.log('[@agent-lantern/gemini] No settings file found — nothing to remove')
    return
  }

  const hooks = settings.hooks as Record<string, unknown[]> | undefined
  if (hooks) {
    for (const event of Object.keys(hooks)) {
      hooks[event] = hooks[event].filter(e => !JSON.stringify(e).includes(AL_MARKER))
      if (hooks[event].length === 0) delete hooks[event]
    }
    if (Object.keys(hooks).length === 0) delete settings.hooks
  }

  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2))
  console.log('[@agent-lantern/gemini] Hooks removed')
}
