import { Hono } from 'hono'
import { db } from '../../db/client'
import { sessions } from '../../db/schema'
import { desc, isNotNull } from 'drizzle-orm'
import { loadTranscript, searchEntries, toSearchResult } from '../../transcript'
import type { Provider } from '@am/shared'

export const searchRouter = new Hono()

const DEFAULT_SESSION_SCAN_LIMIT = 200
const DEFAULT_RESULT_LIMIT = 20

// Scans the N most recent sessions with a transcript on disk, parses each (cached by
// mtime — see transcript/index.ts), and returns the sessions whose transcript actually
// contains the query. Bounded scan + cache is what keeps this safe to call on every
// debounced keystroke from the Sessions list search box.
searchRouter.get('/transcripts', c => {
  const q = c.req.query('q')?.trim()
  if (!q || q.length < 2) return c.json([])

  const scanLimit = Math.min(Number(c.req.query('scanLimit') ?? DEFAULT_SESSION_SCAN_LIMIT), 500)
  const resultLimit = Math.min(Number(c.req.query('limit') ?? DEFAULT_RESULT_LIMIT), 100)

  const rows = db
    .select({ id: sessions.id, provider: sessions.provider, transcriptPath: sessions.transcriptPath })
    .from(sessions)
    .where(isNotNull(sessions.transcriptPath))
    .orderBy(desc(sessions.startedAt))
    .limit(scanLimit)
    .all()

  const results = []
  for (const row of rows) {
    const entries = loadTranscript(row.provider as Provider, row.transcriptPath)
    if (entries.length === 0) continue
    const matches = searchEntries(entries, q)
    if (matches.length > 0) results.push(toSearchResult(row.id, matches))
    if (results.length >= resultLimit) break
  }

  return c.json(results)
})
