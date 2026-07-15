import { Hono } from 'hono'
import { db } from '../../db/client'
import { sessions, stories, issues, events, decisions } from '../../db/schema'
import { gte, isNull, eq, and, sum, count, desc } from 'drizzle-orm'

export const overviewRouter = new Hono()

const DAY_LABELS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

overviewRouter.get('/', c => {
  const now = Date.now()
  const todayStart = new Date()
  todayStart.setHours(0, 0, 0, 0)
  const midnight = todayStart.getTime()
  const sevenDaysAgo = now - 7 * 86_400_000
  const eightyFourDaysAgo = now - 84 * 86_400_000

  // ── Sessions ────────────────────────────────────────────────────────────────

  const todaySessions = db
    .select({ cost: sum(sessions.costUsd), tokens: sum(sessions.tokensUsed), count: count() })
    .from(sessions)
    .where(gte(sessions.startedAt, midnight))
    .get()

  const activeSessions = db
    .select({ count: count() })
    .from(sessions)
    .where(eq(sessions.state, 'ACTIVE'))
    .get()

  const idleSessions = db
    .select({ count: count() })
    .from(sessions)
    .where(eq(sessions.state, 'IDLE'))
    .get()

  const activeCount = activeSessions?.count ?? 0
  const idleCount = idleSessions?.count ?? 0
  const activeIdlePct = (activeCount + idleCount) > 0
    ? Math.round((activeCount / (activeCount + idleCount)) * 100)
    : 0

  // ── Issues ──────────────────────────────────────────────────────────────────

  const openIssues = db
    .select({ count: count() })
    .from(issues)
    .where(isNull(issues.resolvedAt))
    .get()

  const criticalIssues = db
    .select({ count: count() })
    .from(issues)
    .where(and(isNull(issues.resolvedAt), eq(issues.severity, 'CRITICAL')))
    .get()

  const issuesPreview = db
    .select({ id: issues.id, detail: issues.detail, severity: issues.severity, category: issues.category })
    .from(issues)
    .where(isNull(issues.resolvedAt))
    .orderBy(desc(issues.detectedAt))
    .limit(3)
    .all()

  // Issue frequency this week — bucketed in JS
  const recentIssueRows = db
    .select({ category: issues.category })
    .from(issues)
    .where(gte(issues.detectedAt, sevenDaysAgo))
    .all()

  const issueCatMap = new Map<string, number>()
  for (const i of recentIssueRows) {
    issueCatMap.set(i.category, (issueCatMap.get(i.category) ?? 0) + 1)
  }
  const maxIssueCat = Math.max(...issueCatMap.values(), 1)
  const issueFrequency = [...issueCatMap.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([label, cnt]) => ({ label, count: cnt, pct: Math.round((cnt / maxIssueCat) * 100) }))

  // ── Stories ─────────────────────────────────────────────────────────────────

  const storiesActive = db
    .select({ count: count() })
    .from(stories)
    .where(eq(stories.state, 'ACTIVE'))
    .get()

  const storiesRows = db
    .select({ id: stories.id, name: stories.name, costUsd: stories.costUsd, budgetUsd: stories.budgetUsd, state: stories.state })
    .from(stories)
    .orderBy(desc(stories.updatedAt))
    .limit(6)
    .all()

  const maxCost = Math.max(...storiesRows.map(s => s.costUsd), 0.001)
  const storiesList = storiesRows.map(s => ({
    id: s.id,
    name: s.name,
    costUsd: s.costUsd,
    budgetUsd: s.budgetUsd,
    pct: s.budgetUsd
      ? Math.min(Math.round((s.costUsd / s.budgetUsd) * 100), 100)
      : Math.round((s.costUsd / maxCost) * 100),
    state: s.state,
  }))

  // ── Decisions ───────────────────────────────────────────────────────────────

  const decisionsToday = db
    .select({ count: count() })
    .from(decisions)
    .where(gte(decisions.extractedAt, midnight))
    .get()

  const decisionsRecent = db
    .select({ id: decisions.id, title: decisions.title, extractedAt: decisions.extractedAt })
    .from(decisions)
    .orderBy(desc(decisions.extractedAt))
    .limit(3)
    .all()

  // ── Spend ───────────────────────────────────────────────────────────────────

  const allTime = db
    .select({ cost: sum(sessions.costUsd), tokens: sum(sessions.tokensUsed) })
    .from(sessions)
    .get()

  // ── Events today ────────────────────────────────────────────────────────────

  const eventsToday = db
    .select({ count: count() })
    .from(events)
    .where(gte(events.ts, midnight))
    .get()

  // ── Token trend + provider breakdown (last 7 days, bucketed in JS) ───────────

  const recentSessions = db
    .select({ startedAt: sessions.startedAt, tokensUsed: sessions.tokensUsed, provider: sessions.provider })
    .from(sessions)
    .where(gte(sessions.startedAt, sevenDaysAgo))
    .all()

  const tokenTrend = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - 6 + i)
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
    const dayEnd = dayStart + 86_400_000
    const tokens = recentSessions
      .filter(s => s.startedAt >= dayStart && s.startedAt < dayEnd)
      .reduce((acc, s) => acc + (s.tokensUsed ?? 0), 0)
    return { label: DAY_LABELS[d.getDay()], tokens }
  })

  // Provider breakdown — use all-time sessions for a meaningful distribution
  const allSessionProviders = db
    .select({ provider: sessions.provider, tokensUsed: sessions.tokensUsed })
    .from(sessions)
    .all()

  const providerMap = new Map<string, { sessions: number; tokens: number }>()
  for (const s of allSessionProviders) {
    const p = providerMap.get(s.provider) ?? { sessions: 0, tokens: 0 }
    providerMap.set(s.provider, { sessions: p.sessions + 1, tokens: p.tokens + (s.tokensUsed ?? 0) })
  }
  const totalPSessions = [...providerMap.values()].reduce((a, v) => a + v.sessions, 0) || 1
  const providerBreakdown = [...providerMap.entries()]
    .sort((a, b) => b[1].sessions - a[1].sessions)
    .map(([name, v]) => ({
      name,
      sessions: v.sessions,
      tokens: v.tokens,
      pct: Math.round((v.sessions / totalPSessions) * 100),
    }))

  // ── Activity heatmap (last 84 days = 12 weeks) ───────────────────────────────

  const heatmapEvents = db
    .select({ ts: events.ts })
    .from(events)
    .where(gte(events.ts, eightyFourDaysAgo))
    .all()

  const dayCountMap = new Map<string, number>()
  for (const e of heatmapEvents) {
    const d = new Date(e.ts)
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`
    dayCountMap.set(key, (dayCountMap.get(key) ?? 0) + 1)
  }

  const heatmap = Array.from({ length: 12 }, (_, w) => ({
    days: Array.from({ length: 7 }, (_, d) => {
      const date = new Date()
      date.setDate(date.getDate() - (11 - w) * 7 - (6 - d))
      const key = `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`
      return { count: dayCountMap.get(key) ?? 0 }
    }),
  }))

  // ── Response ────────────────────────────────────────────────────────────────

  return c.json({
    sessions: { active: activeCount, idle: idleCount, today: todaySessions?.count ?? 0 },
    issues: { open: openIssues?.count ?? 0, critical: criticalIssues?.count ?? 0, preview: issuesPreview },
    stories: { active: storiesActive?.count ?? 0, list: storiesList },
    decisions: { today: decisionsToday?.count ?? 0, recent: decisionsRecent },
    spend: {
      todayCostUsd: Number(todaySessions?.cost ?? 0),
      todayTokens: Number(todaySessions?.tokens ?? 0),
      allTimeCostUsd: Number(allTime?.cost ?? 0),
      allTimeTokens: Number(allTime?.tokens ?? 0),
    },
    events: { today: eventsToday?.count ?? 0 },
    tokenTrend,
    providerBreakdown,
    issueFrequency,
    heatmap,
    activeIdlePct,
  })
})
