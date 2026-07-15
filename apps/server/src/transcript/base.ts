import fs from 'fs'
import type { TranscriptEntry } from '@am/shared'

// One adapter per provider — each knows how to turn its own on-disk transcript
// format into the normalized TranscriptEntry[] the session page renders. Adding a
// fourth provider means adding a fourth adapter here, nothing else changes.
export abstract class TranscriptAdapter {
  abstract parse(filePath: string): TranscriptEntry[]

  protected readLines(filePath: string): string[] {
    return fs
      .readFileSync(filePath, 'utf8')
      .split('\n')
      .map(line => line.trim())
      .filter(Boolean)
  }

  protected readJson(filePath: string): unknown {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'))
  }

  protected tsFromIso(value: unknown): number | null {
    if (typeof value !== 'string') return null
    const t = Date.parse(value)
    return Number.isNaN(t) ? null : t
  }
}
