import fs from 'fs'
import { SETTINGS_PATH, AL_MARKER } from './register'

export function status() {
  let raw = ''
  try {
    raw = fs.readFileSync(SETTINGS_PATH, 'utf8')
  } catch {
    console.log('[@agent-lantern/gemini] Settings file not found (~/.gemini/settings.json)')
    console.log('Run: npx @agent-lantern/gemini register')
    return
  }

  const hooksOk = raw.includes(AL_MARKER)
  console.log(`[@agent-lantern/gemini] Hooks: ${hooksOk ? '✓ registered' : '✗ not registered'}`)
  if (!hooksOk) console.log('\nRun: npx @agent-lantern/gemini register')
}
