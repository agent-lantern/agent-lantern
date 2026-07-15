import type { TranscriptEntry } from '@am/shared'
import { shortenPath } from './format'

// Tool names whose primary identifier is a file path — shared between the event-log
// fallback view and the richer transcript tool cards.
export const PATH_TOOL_NAMES = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit', 'Read'])

export interface ToolTitle {
  primary: string
  secondary: string | null
}

export function toolTitle(toolName: string, rawInput: string): ToolTitle {
  let input: Record<string, unknown> = {}
  try {
    const parsed = JSON.parse(rawInput)
    if (parsed && typeof parsed === 'object') input = parsed as Record<string, unknown>
  } catch { /* not JSON — e.g. Bash arguments already came through as plain text */ }

  if (PATH_TOOL_NAMES.has(toolName)) {
    const p = String(input.file_path ?? input.filePath ?? input.notebook_path ?? '')
    if (p) {
      const parts = p.split(/[\\/]/).filter(Boolean)
      return { primary: parts[parts.length - 1] ?? p, secondary: shortenPath(p, 3) }
    }
  }
  if (toolName === 'Bash') {
    const cmd = String(input.command ?? rawInput ?? '')
    return { primary: 'Bash', secondary: cmd || null }
  }
  if (toolName === 'Grep' || toolName === 'Glob') {
    const pattern = String(input.pattern ?? '')
    const scope = input.path ? `in ${shortenPath(String(input.path), 2)}` : null
    return { primary: `"${pattern}"`, secondary: scope }
  }
  if (toolName === 'WebFetch' || toolName === 'WebSearch') {
    return { primary: String(input.url ?? input.query ?? toolName), secondary: null }
  }
  if (toolName === 'Task' || toolName === 'Agent') {
    const primary = String(input.subagent_type ?? input.description ?? toolName)
    const desc = input.description && input.subagent_type ? String(input.description) : null
    return { primary, secondary: desc }
  }
  return { primary: toolName, secondary: null }
}

export type DisplayItem =
  | { kind: 'bubble'; key: string; entry: TranscriptEntry }
  | { kind: 'tool'; key: string; call: TranscriptEntry | null; result: TranscriptEntry | null }

// Claude/Codex/Gemini all emit a tool_use immediately followed by its tool_result as
// the next entry — pairing them turns two disconnected pills into one legible card.
// `key` is the original entry index (as a string) so it lines up 1:1 with the
// entryIndex the backend search endpoint reports for a match.
export function groupTranscript(entries: TranscriptEntry[]): DisplayItem[] {
  const items: DisplayItem[] = []
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]
    if (entry.role === 'tool_use') {
      const next = entries[i + 1]
      if (next?.role === 'tool_result') {
        items.push({ kind: 'tool', key: `${i}`, call: entry, result: next })
        i++
      } else {
        items.push({ kind: 'tool', key: `${i}`, call: entry, result: null })
      }
    } else if (entry.role === 'tool_result') {
      items.push({ kind: 'tool', key: `${i}`, call: null, result: entry })
    } else {
      items.push({ kind: 'bubble', key: `${i}`, entry })
    }
  }
  return items
}

// Text a DisplayItem should be matched against when searching this session's history.
export function displayItemSearchText(item: DisplayItem): string {
  if (item.kind === 'bubble') return item.entry.text
  const toolName = item.call?.toolName ?? item.result?.toolName ?? ''
  const { primary, secondary } = item.call ? toolTitle(toolName, item.call.text) : { primary: '', secondary: null }
  return [primary, secondary, item.call?.text, item.result?.text].filter(Boolean).join(' ')
}
