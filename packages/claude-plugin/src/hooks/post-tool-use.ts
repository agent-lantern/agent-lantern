import { readStdin, safePost, parseStdinJson, type PostToolUsePayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<PostToolUsePayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'PostToolUse',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    toolName: payload.tool_name,
    toolInput: payload.tool_input,
    toolResult: payload.tool_response,
    exitCode: payload.exit_code ?? null,
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
