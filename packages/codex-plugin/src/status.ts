import fs from 'fs'
import { HOOKS_PATH, AL_MARKER } from './register'

export function status() {
  let raw = ''
  try {
    raw = fs.readFileSync(HOOKS_PATH, 'utf8')
  } catch {
    console.log('[@agent-lantern/codex] Hooks file not found (~/.codex/hooks.json)')
    console.log('Run: npx @agent-lantern/codex register')
    return
  }

  const hooksOk = raw.includes(AL_MARKER)
  console.log(`[@agent-lantern/codex] Hooks: ${hooksOk ? '✓ registered' : '✗ not registered'}`)
  if (!hooksOk) console.log('\nRun: npx @agent-lantern/codex register')
}
