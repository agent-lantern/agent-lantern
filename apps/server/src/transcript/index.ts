import fs from 'fs'
import type { Provider, TranscriptEntry, TranscriptSearchMatch, TranscriptSearchResult } from '@am/shared'
import type { TranscriptAdapter } from './base'
import { ClaudeTranscriptAdapter } from './claude'
import { CodexTranscriptAdapter } from './codex'
import { GeminiTranscriptAdapter } from './gemini'

const adapters: Record<Provider, TranscriptAdapter> = {
  'claude-code': new ClaudeTranscriptAdapter(),
  codex: new CodexTranscriptAdapter(),
  gemini: new GeminiTranscriptAdapter(),
}

// Keyed by transcript path — invalidated by mtime, not time-based TTL, since a
// transcript file only changes while its session is actively being written to.
// Search debounces at ~350ms and can scan a couple hundred sessions per keystroke;
// without this, that's a couple hundred file reads + JSON parses per keystroke.
const cache = new Map<string, { mtimeMs: number; entries: TranscriptEntry[] }>()

// Never throws — a missing file, an unreadable path, or a provider format that shifted
// out from under us should degrade to "no transcript available", not a 500 on the
// session page. Callers that want to distinguish those cases can inspect the DB row's
// transcriptPath themselves; this is the render-safe path.
export function loadTranscript(provider: Provider, transcriptPath: string | null): TranscriptEntry[] {
  if (!transcriptPath) return []
  const adapter = adapters[provider]
  if (!adapter) return []

  try {
    const mtimeMs = fs.statSync(transcriptPath).mtimeMs
    const cached = cache.get(transcriptPath)
    if (cached && cached.mtimeMs === mtimeMs) return cached.entries

    const entries = adapter.parse(transcriptPath)
    cache.set(transcriptPath, { mtimeMs, entries })
    return entries
  } catch (err) {
    console.warn(`[transcript] failed to parse ${transcriptPath} (${provider}):`, (err as Error).message)
    return []
  }
}

const MAX_SNIPPETS_PER_SESSION = 3

// Pure — takes already-loaded entries so the caller controls which sessions to scan
// (and can batch DB/file lookups however makes sense for it).
export function searchEntries(entries: TranscriptEntry[], query: string): TranscriptSearchMatch[] {
  const q = query.toLowerCase()
  const matches: TranscriptSearchMatch[] = []
  entries.forEach((entry, entryIndex) => {
    if (entry.text.toLowerCase().includes(q)) {
      matches.push({ entryIndex, role: entry.role, toolName: entry.toolName, text: entry.text, ts: entry.ts })
    }
  })
  return matches
}

export function toSearchResult(sessionId: string, matches: TranscriptSearchMatch[]): TranscriptSearchResult {
  return { sessionId, matchCount: matches.length, matches: matches.slice(0, MAX_SNIPPETS_PER_SESSION) }
}

export { TranscriptAdapter } from './base'
