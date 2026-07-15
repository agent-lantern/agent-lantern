import { readStdin, safePost, parseStdinJson, type CodexHookPayload } from '../shared'

interface CodexPromptPayload extends CodexHookPayload {
  prompt?: string
}

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<CodexPromptPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: payload.hook_event_name,
    sessionId: payload.session_id,
    message: payload.prompt ?? null,
    ts: Date.now(),
    provider: 'codex',
  })
  process.exit(0)
}

main()
