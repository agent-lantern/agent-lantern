import { readStdin, safePost, parseStdinJson, type NotificationPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<NotificationPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'Notification',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    message: payload.message,
    level: payload.level ?? 'info',
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
