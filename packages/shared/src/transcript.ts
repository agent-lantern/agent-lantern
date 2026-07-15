// Normalized shape every provider adapter parses its on-disk transcript into —
// the session page renders this directly, independent of each provider's raw format.
export type TranscriptRole = 'user' | 'assistant' | 'tool_use' | 'tool_result' | 'thinking' | 'system'

export interface TranscriptEntry {
  role: TranscriptRole
  text: string
  toolName: string | null
  ts: number | null
}

// Response shape for GET /api/search/transcripts
export interface TranscriptSearchMatch {
  entryIndex: number
  role: TranscriptRole
  toolName: string | null
  text: string
  ts: number | null
}

export interface TranscriptSearchResult {
  sessionId: string
  matchCount: number
  matches: TranscriptSearchMatch[]
}
