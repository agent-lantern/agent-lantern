import { TranscriptAdapter } from './base'
import type { TranscriptEntry } from '@am/shared'

interface GeminiPart {
  text?: string
  functionCall?: { name?: string; args?: unknown }
  functionResponse?: { name?: string; response?: unknown }
}

interface GeminiContent {
  role?: string
  parts?: GeminiPart[]
  timestamp?: string
}

function entriesFromContent(content: GeminiContent): TranscriptEntry[] {
  const out: TranscriptEntry[] = []
  const ts = typeof content.timestamp === 'string' ? Date.parse(content.timestamp) || null : null
  const role = content.role === 'model' ? 'assistant' : 'user'

  for (const part of content.parts ?? []) {
    if (part.text?.trim()) {
      out.push({ role, text: part.text, toolName: null, ts })
    } else if (part.functionCall) {
      out.push({
        role: 'tool_use',
        text: part.functionCall.args ? JSON.stringify(part.functionCall.args) : '',
        toolName: part.functionCall.name ?? null,
        ts,
      })
    } else if (part.functionResponse) {
      out.push({
        role: 'tool_result',
        text: part.functionResponse.response ? JSON.stringify(part.functionResponse.response) : '',
        toolName: part.functionResponse.name ?? null,
        ts,
      })
    }
  }
  return out
}

// Gemini CLI sends its own transcript_path via the hook payload rather than following a
// fixed convention, and checkpoint files have been seen both as a single JSON array of
// Content objects and as JSONL — try the array form first, fall back to line-by-line.
export class GeminiTranscriptAdapter extends TranscriptAdapter {
  parse(filePath: string): TranscriptEntry[] {
    try {
      const data = this.readJson(filePath)
      if (Array.isArray(data)) {
        return (data as GeminiContent[]).flatMap(entriesFromContent)
      }
    } catch {
      /* not a single JSON document — fall through to JSONL */
    }

    const entries: TranscriptEntry[] = []
    for (const line of this.readLines(filePath)) {
      try {
        entries.push(...entriesFromContent(JSON.parse(line) as GeminiContent))
      } catch {
        continue
      }
    }
    return entries
  }
}
