import { Hono } from 'hono'
import { db } from '../../db/client'
import { sessions, events, issues } from '../../db/schema'
import { gte, lt, and } from 'drizzle-orm'

export const pulseRouter = new Hono()

const MONTH_NAMES = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
]

interface BucketDef {
  start: number
  end: number
  label: string
}

function computeBuckets(period: 'day' | 'month' | 'year'): BucketDef[] {
  const now = new Date()
  const buckets: BucketDef[] = []

  if (period === 'day') {
    const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
    for (let h = 0; h < 24; h++) {
      buckets.push({
        start: dayStart + h * 3_600_000,
        end: dayStart + (h + 1) * 3_600_000,
        label: `${String(h).padStart(2, '0')}:00`,
      })
    }
  } else if (period === 'month') {
    const year = now.getFullYear()
    const month = now.getMonth()
    const days = new Date(year, month + 1, 0).getDate()
    for (let d = 1; d <= days; d++) {
      buckets.push({
        start: new Date(year, month, d).getTime(),
        end: new Date(year, month, d + 1).getTime(),
        label: String(d),
      })
    }
  } else {
    const year = now.getFullYear()
    for (let m = 0; m < 12; m++) {
      buckets.push({
        start: new Date(year, m, 1).getTime(),
        end: new Date(year, m + 1, 1).getTime(),
        label: MONTH_NAMES[m],
      })
    }
  }
  return buckets
}

function getBucketIndex(ts: number, period: 'day' | 'month' | 'year', periodStart: number): number {
  if (period === 'day') return Math.floor((ts - periodStart) / 3_600_000)
  if (period === 'month') return new Date(ts).getDate() - 1
  return new Date(ts).getMonth()
}

pulseRouter.get('/', c => {
  const raw = c.req.query('period') ?? 'day'
  const period = (['day', 'month', 'year'].includes(raw) ? raw : 'day') as 'day' | 'month' | 'year'

  const bucketDefs = computeBuckets(period)
  const periodStart = bucketDefs[0].start
  const periodEnd = bucketDefs[bucketDefs.length - 1].end

  // Fetch all rows for the period at once — bucket in JS
  const sessionRows = db
    .select({
      startedAt: sessions.startedAt,
      tokensUsed: sessions.tokensUsed,
      costUsd: sessions.costUsd,
    })
    .from(sessions)
    .where(and(gte(sessions.startedAt, periodStart), lt(sessions.startedAt, periodEnd)))
    .all()

  const eventRows = db
    .select({ ts: events.ts })
    .from(events)
    .where(and(gte(events.ts, periodStart), lt(events.ts, periodEnd)))
    .all()

  const issueRows = db
    .select({ detectedAt: issues.detectedAt, severity: issues.severity })
    .from(issues)
    .where(and(gte(issues.detectedAt, periodStart), lt(issues.detectedAt, periodEnd)))
    .all()

  // Initialise bucket result array
  const result = bucketDefs.map(b => ({
    label: b.label,
    sessions: 0,
    tokens: 0,
    costUsd: 0,
    issues: 0,
    events: 0,
  }))

  // Distribute sessions
  for (const row of sessionRows) {
    const idx = getBucketIndex(row.startedAt, period, periodStart)
    if (idx >= 0 && idx < result.length) {
      result[idx].sessions++
      result[idx].tokens += row.tokensUsed
      result[idx].costUsd += row.costUsd
    }
  }

  // Distribute events
  for (const row of eventRows) {
    const idx = getBucketIndex(row.ts, period, periodStart)
    if (idx >= 0 && idx < result.length) {
      result[idx].events++
    }
  }

  // Distribute issues + tally by severity
  const issuesBySeverity: Record<string, number> = {}
  for (const row of issueRows) {
    const idx = getBucketIndex(row.detectedAt, period, periodStart)
    if (idx >= 0 && idx < result.length) {
      result[idx].issues++
    }
    issuesBySeverity[row.severity] = (issuesBySeverity[row.severity] ?? 0) + 1
  }

  // Summary totals
  const summary = {
    sessions: sessionRows.length,
    tokens: sessionRows.reduce((s, r) => s + r.tokensUsed, 0),
    costUsd: sessionRows.reduce((s, r) => s + r.costUsd, 0),
    issues: issueRows.length,
    events: eventRows.length,
  }

  // Human-readable period label
  const now = new Date()
  let periodLabel: string
  if (period === 'day') {
    periodLabel = now.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  } else if (period === 'month') {
    periodLabel = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  } else {
    periodLabel = String(now.getFullYear())
  }

  return c.json({
    period,
    periodLabel,
    summary,
    issuesBySeverity,
    buckets: result,
  })
})
