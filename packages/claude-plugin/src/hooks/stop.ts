import { readStdin, safePost, parseStdinJson, type StopPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<StopPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'Stop',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    stopReason: payload.stop_reason,
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
