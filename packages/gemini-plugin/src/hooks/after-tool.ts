import { readStdin, safePost, parseStdinJson, type GeminiHookPayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<GeminiHookPayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'AfterTool',
    sessionId: payload.session_id,
    toolName: payload.tool_name ?? null,
    toolInput: payload.tool_input ?? null,
    toolResult: payload.tool_response ?? null,
    ts: Date.now(),
    provider: 'gemini',
  })
  process.exit(0)
}

main()
