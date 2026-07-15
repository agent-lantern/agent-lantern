import { TranscriptAdapter } from './base'
import type { TranscriptEntry, TranscriptRole } from '@am/shared'

interface ClaudeContentBlock {
  type: string
  text?: string
  thinking?: string
  name?: string
  input?: unknown
  tool_use_id?: string
  content?: unknown
}

interface ClaudeLine {
  type: string
  message?: { role: string; content: string | ClaudeContentBlock[] }
  timestamp?: string
}

function stringifyToolResultContent(content: unknown): string {
  if (typeof content === 'string') return content
  if (Array.isArray(content)) {
    return content
      .map(block => (typeof block === 'object' && block && 'text' in block ? String((block as { text?: unknown }).text ?? '') : ''))
      .filter(Boolean)
      .join('\n')
  }
  return content ? JSON.stringify(content) : ''
}

// Claude Code writes one JSON object per line to ~/.claude/projects/<cwd-hash>/<session-id>.jsonl.
// `type: "user"/"assistant"` lines carry the actual conversation; content is either a
// plain string or an array of blocks (text, tool_use, tool_result, thinking).
export class ClaudeTranscriptAdapter extends TranscriptAdapter {
  parse(filePath: string): TranscriptEntry[] {
    const entries: TranscriptEntry[] = []

    for (const line of this.readLines(filePath)) {
      let parsed: ClaudeLine
      try {
        parsed = JSON.parse(line) as ClaudeLine
      } catch {
        continue
      }

      if (parsed.type !== 'user' && parsed.type !== 'assistant') continue
      const message = parsed.message
      if (!message) continue

      const ts = this.tsFromIso(parsed.timestamp)
      const role: TranscriptRole = message.role === 'assistant' ? 'assistant' : 'user'

      if (typeof message.content === 'string') {
        if (message.content.trim()) entries.push({ role, text: message.content, toolName: null, ts })
        continue
      }

      for (const block of message.content ?? []) {
        if (block.type === 'text' && block.text?.trim()) {
          entries.push({ role, text: block.text, toolName: null, ts })
        } else if (block.type === 'thinking' && block.thinking?.trim()) {
          entries.push({ role: 'thinking', text: block.thinking, toolName: null, ts })
        } else if (block.type === 'tool_use') {
          entries.push({
            role: 'tool_use',
            text: block.input ? JSON.stringify(block.input) : '',
            toolName: block.name ?? null,
            ts,
          })
        } else if (block.type === 'tool_result') {
          entries.push({
            role: 'tool_result',
            text: stringifyToolResultContent(block.content),
            toolName: null,
            ts,
          })
        }
      }
    }

    return entries
  }
}
