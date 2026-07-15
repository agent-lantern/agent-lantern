import { readStdin, safePost, parseStdinJson, type SessionEndPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<SessionEndPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'SessionEnd',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    reason: payload.reason ?? null,
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
