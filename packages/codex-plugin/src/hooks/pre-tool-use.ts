import { readStdin, safePost, parseStdinJson, type CodexHookPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<CodexHookPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: payload.hook_event_name,
    sessionId: payload.session_id,
    toolName: payload.tool_name ?? null,
    toolInput: payload.tool_input ?? null,
    cwd: payload.cwd ?? null,
    model: payload.model ?? null,
    ts: Date.now(),
    provider: 'codex',
  })
  process.exit(0)
}

main()
