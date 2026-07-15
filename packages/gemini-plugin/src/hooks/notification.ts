import { readStdin, safePost, parseStdinJson, type GeminiHookPayload } from '../shared'

interface GeminiNotificationPayload extends GeminiHookPayload {
  message?: string
  level?: 'info' | 'warning' | 'error'
}

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<GeminiNotificationPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'Notification',
    sessionId: payload.session_id,
    message: payload.message ?? '',
    level: payload.level ?? 'info',
    ts: Date.now(),
    provider: 'gemini',
  })
  process.exit(0)
}

main()
