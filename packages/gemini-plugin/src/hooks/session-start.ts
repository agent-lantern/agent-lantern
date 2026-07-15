import { readStdin, safePost, parseStdinJson, type GeminiHookPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<GeminiHookPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'SessionStart',
    sessionId: payload.session_id,
    model: payload.model ?? null,
    cwd: payload.cwd ?? null,
    ts: Date.now(),
    provider: 'gemini',
  })
  process.exit(0)
}

main()
