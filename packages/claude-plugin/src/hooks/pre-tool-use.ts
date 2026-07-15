import { readStdin, safePost, parseStdinJson, type PreToolUsePayload } from '../shared'

async function main() {
  const raw = await readStdin()
  const payload = parseStdinJson<PreToolUsePayload>(raw)
  if (!payload?.session_id) {
    process.exit(0)
  }

  await safePost('/hook', {
    hook: 'PreToolUse',
    sessionId: payload.session_id,
    transcriptPath: payload.transcript_path ?? null,
    toolName: payload.tool_name,
    toolInput: payload.tool_input,
    cwd: payload.cwd ?? null,
    model: payload.model ?? null,
    providerVersion: payload.claude_version ?? null,
    ts: Date.now(),
    provider: 'claude-code',
  })
  process.exit(0)
}

main()
