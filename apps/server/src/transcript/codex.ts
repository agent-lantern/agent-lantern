import { TranscriptAdapter } from './base'
import type { TranscriptEntry } from '@am/shared'

interface CodexContentPart {
  type?: string
  text?: string
}

interface CodexItem {
  type?: string
  role?: string
  content?: string | CodexContentPart[]
  name?: string
  arguments?: unknown
  output?: unknown
  timestamp?: string
  ts?: number
  payload?: CodexItem
}

function joinContent(content: string | CodexContentPart[] | undefined): string {
  if (!content) return ''
  if (typeof content === 'string') return content
  return content
    .map(part => part.text ?? '')
    .filter(Boolean)
    .join('\n')
}

function stringifyOutput(output: unknown): string {
  if (typeof output === 'string') return output
  if (output && typeof output === 'object' && 'output' in output) {
    return String((output as { output?: unknown }).output ?? '')
  }
  return output ? JSON.stringify(output) : ''
}

// Codex CLI's rollout format is not publicly documented and has shifted across
// releases, so this adapter is deliberately tolerant: it unwraps a `payload` envelope
// if present, recognizes the item shapes seen in practice (message / function_call /
// function_call_output), and silently skips anything it doesn't recognize rather than
// failing the whole transcript over one unexpected line.
export class CodexTranscriptAdapter extends TranscriptAdapter {
  parse(filePath: string): TranscriptEntry[] {
    const entries: TranscriptEntry[] = []

    for (const line of this.readLines(filePath)) {
      let raw: CodexItem
      try {
        raw = JSON.parse(line) as CodexItem
      } catch {
        continue
      }

      const item = raw.payload ?? raw
      const ts = this.tsFromIso(item.timestamp ?? raw.timestamp) ?? item.ts ?? raw.ts ?? null
      const itemType = item.type ?? (item.role ? 'message' : undefined)

      if (itemType === 'message' && item.role) {
        const text = joinContent(item.content)
        if (!text.trim()) continue
        entries.push({
          role: item.role === 'assistant' ? 'assistant' : item.role === 'user' ? 'user' : 'system',
          text,
          toolName: null,
          ts,
        })
      } else if (itemType === 'function_call' || itemType === 'tool_call') {
        entries.push({
          role: 'tool_use',
          text: item.arguments ? (typeof item.arguments === 'string' ? item.arguments : JSON.stringify(item.arguments)) : '',
          toolName: item.name ?? null,
          ts,
        })
      } else if (itemType === 'function_call_output' || itemType === 'tool_result') {
        entries.push({ role: 'tool_result', text: stringifyOutput(item.output), toolName: null, ts })
      } else if (itemType === 'reasoning' && item.content) {
        const text = joinContent(item.content)
        if (text.trim()) entries.push({ role: 'thinking', text, toolName: null, ts })
      }
    }

    return entries
  }
}
