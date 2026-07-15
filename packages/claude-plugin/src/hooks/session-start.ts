import { readStdin, safePost, parseStdinJson, type SessionStartPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<SessionStartPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'SessionStart',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    cwd: payload.cwd ?? null,
    source: payload.source ?? null,
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
