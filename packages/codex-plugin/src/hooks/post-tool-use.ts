import { readStdin, safePost, parseStdinJson, type CodexHookPayload } from '../shared'

interface CodexPostToolPayload extends CodexHookPayload {
  tool_response?: unknown
}

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<CodexPostToolPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: payload.hook_event_name,
    sessionId: payload.session_id,
    toolName: payload.tool_name ?? null,
    toolInput: payload.tool_input ?? null,
    toolResult: payload.tool_response ?? null,
    ts: Date.now(),
    provider: 'codex',
  })
  process.exit(0)
}

main()
