import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, type OverviewData } from '../lib/api'
import { useLiveSessions } from '../hooks/useLiveSessions'
import { useLiveIssues } from '../hooks/useLiveIssues'
import { formatCost, formatTokens, formatTime } from '../lib/format'
import { Card, CardContent } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'

// ── Helpers ───────────────────────────────────────────────────────────────────

const PROVIDER_COLORS: Record<string, string> = {
  'claude-code': '#b45309',
  gemini: '#0d9488',
  codex: '#3b82f6',
  cursor: '#7c3aed',
  windsurf: '#0891b2',
}
const FALLBACK_COLOR = '#6b7280'

function providerColor(name: string) {
  return PROVIDER_COLORS[name] ?? FALLBACK_COLOR
}

function heatCell(count: number) {
  if (count === 0) return 'bg-muted'
  if (count <= 5) return 'bg-primary/20'
  if (count <= 20) return 'bg-primary/40'
  if (count <= 50) return 'bg-primary/70'
  return 'bg-primary'
}

function severityColor(sev: string) {
  if (sev === 'CRITICAL') return 'text-destructive'
  if (sev === 'WARNING') return 'text-amber-500 dark:text-amber-400'
  return 'text-muted-foreground'
}

// ── Stat card ─────────────────────────────────────────────────────────────────

interface StatCardProps {
  label: string
  value: string | number
  sub?: string
  accent?: boolean
  pulse?: boolean
  onClick?: () => void
}

function StatCard({ label, value, sub, accent, pulse, onClick }: StatCardProps) {
  return (
    <Card
      className={cn('p-4', onClick && 'cursor-pointer hover:bg-muted/50 transition-colors')}
      onClick={onClick}
    >
      <CardContent className="p-0">
        <div className="flex items-center gap-1.5 mb-1">
          {pulse && <span className="pulse-dot" />}
          <span className="text-xs uppercase tracking-wider font-medium text-muted-foreground">{label}</span>
        </div>
        <div className={cn('text-[26px] font-semibold leading-tight tracking-tight', accent && 'text-destructive')}>
          {value}
        </div>
        {sub && <div className="text-[11.5px] text-muted-foreground mt-1">{sub}</div>}
      </CardContent>
    </Card>
  )
}

// ── Stories at a glance ───────────────────────────────────────────────────────

function StoriesGlance({ stories }: { stories: OverviewData['stories']['list'] }) {
  const navigate = useNavigate()
  if (stories.length === 0) {
    return <p className="text-sm text-muted-foreground py-2">No stories yet — sessions on non-main branches will appear here.</p>
  }
  return (
    <div className="flex flex-col gap-2.5">
      {stories.map(s => (
        <div
          key={s.id}
          className="cursor-pointer group"
          onClick={() => navigate(`/stories`)}
        >
          <div className="flex items-center justify-between mb-1">
            <span className="text-[13px] font-medium truncate mr-2 group-hover:text-primary transition-colors">{s.name}</span>
            <div className="flex items-center gap-2 flex-shrink-0">
              <Badge
                variant={s.state === 'ACTIVE' ? 'default' : 'secondary'}
                className="text-[10px] px-1.5 py-0"
              >
                {s.state}
              </Badge>
              <span className="text-[11.5px] text-muted-foreground tabular-nums">{formatCost(s.costUsd)}</span>
            </div>
          </div>
          <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={cn('h-full rounded-full transition-all', s.budgetUsd && s.pct >= 90 ? 'bg-destructive' : 'bg-primary')}
              style={{ width: `${s.pct}%` }}
            />
          </div>
          {s.budgetUsd && (
            <div className="text-[10.5px] text-muted-foreground mt-0.5">{s.pct}% of {formatCost(s.budgetUsd)} budget</div>
          )}
        </div>
      ))}
    </div>
  )
}

// ── Needs attention ───────────────────────────────────────────────────────────

function NeedsAttention({ issues }: { issues: OverviewData['issues']['preview'] }) {
  const navigate = useNavigate()
  if (issues.length === 0) {
    return <p className="text-sm text-muted-foreground py-2">No open issues.</p>
  }
  return (
    <div className="flex flex-col">
      {issues.map((issue, i) => (
        <div
          key={issue.id}
          onClick={() => navigate('/escalations')}
          className={cn(
            'flex items-start gap-2.5 py-2.5 cursor-pointer hover:bg-muted/50 -mx-2 px-2 rounded transition-colors',
            i < issues.length - 1 && 'border-b border-border',
          )}
        >
          <span className={cn('text-[11px] font-semibold mt-0.5 flex-shrink-0', severityColor(issue.severity))}>
            {issue.severity === 'CRITICAL' ? '●' : '○'}
          </span>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] leading-snug truncate">{issue.detail}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{issue.category}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Recent decisions ──────────────────────────────────────────────────────────

function RecentDecisions({ decisions }: { decisions: OverviewData['decisions']['recent'] }) {
  const navigate = useNavigate()
  if (decisions.length === 0) {
    return <p className="text-sm text-muted-foreground py-2">No decisions extracted yet.</p>
  }
  return (
    <div className="flex flex-col">
      {decisions.map((d, i) => (
        <div
          key={d.id}
          onClick={() => navigate('/harness/decisions')}
          className={cn(
            'flex items-start gap-2.5 py-2.5 cursor-pointer hover:bg-muted/50 -mx-2 px-2 rounded transition-colors',
            i < decisions.length - 1 && 'border-b border-border',
          )}
        >
          <span className="text-muted-foreground text-[11px] mt-0.5 flex-shrink-0">→</span>
          <div className="flex-1 min-w-0">
            <div className="text-[13px] leading-snug line-clamp-2">{d.title}</div>
            <div className="text-[11px] text-muted-foreground mt-0.5">{formatTime(d.extractedAt)}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Token trend bar chart ─────────────────────────────────────────────────────

function TokenTrendChart({ trend }: { trend: OverviewData['tokenTrend'] }) {
  const max = Math.max(...trend.map(t => t.tokens), 1)
  return (
    <div className="flex items-end gap-1 h-20">
      {trend.map((t, i) => (
        <div key={i} className="flex-1 flex flex-col items-center gap-1">
          <div
            className={cn('w-full rounded-t-sm transition-all', i === trend.length - 1 ? 'bg-primary' : 'bg-primary/40')}
            style={{ height: `${Math.max((t.tokens / max) * 100, t.tokens > 0 ? 4 : 0)}%`, minHeight: 0 }}
          />
          <span className="text-[10px] text-muted-foreground">{t.label}</span>
        </div>
      ))}
    </div>
  )
}

// ── Active/idle horizontal bar ────────────────────────────────────────────────

function ActiveIdleBar({ activePct, activeCount, idleCount }: { activePct: number; activeCount: number; idleCount: number }) {
  const idlePct = 100 - activePct
  return (
    <div>
      {/* Track approach: muted background, primary fill for active */}
      <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
        {activePct > 0 && (
          <div className="h-full bg-primary rounded-full transition-all" style={{ width: `${activePct}%` }} />
        )}
      </div>
      <div className="flex items-center gap-4 mt-2.5 text-[11.5px]">
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-sm bg-primary" />
          <span className="text-muted-foreground">{activeCount} active ({activePct}%)</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-2 h-2 rounded-sm bg-muted-foreground/40" />
          <span className="text-muted-foreground">{idleCount} idle ({idlePct}%)</span>
        </div>
      </div>
    </div>
  )
}

// ── Activity heatmap ──────────────────────────────────────────────────────────

function ActivityHeatmap({ heatmap }: { heatmap: OverviewData['heatmap'] }) {
  return (
    <div>
      <div className="flex gap-[3px]">
        {heatmap.map((week, w) => (
          <div key={w} className="flex flex-col gap-[3px]">
            {week.days.map((day, d) => (
              <div
                key={d}
                title={`${day.count} events`}
                className={cn('w-2.5 h-2.5 rounded-[2px]', heatCell(day.count))}
              />
            ))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1 mt-2 justify-end text-[10px] text-muted-foreground">
        <span>Less</span>
        <div className="w-2 h-2 rounded-[2px] bg-muted" />
        <div className="w-2 h-2 rounded-[2px] bg-primary/20" />
        <div className="w-2 h-2 rounded-[2px] bg-primary/40" />
        <div className="w-2 h-2 rounded-[2px] bg-primary/70" />
        <div className="w-2 h-2 rounded-[2px] bg-primary" />
        <span>More</span>
      </div>
    </div>
  )
}

// ── Provider breakdown ────────────────────────────────────────────────────────

function ProviderBreakdown({ providers }: { providers: OverviewData['providerBreakdown'] }) {
  if (providers.length === 0) {
    return <p className="text-sm text-muted-foreground">No provider data yet.</p>
  }
  return (
    <div className="flex flex-col gap-3">
      {/* Stacked bar */}
      <div className="flex h-3 rounded overflow-hidden gap-px">
        {providers.map(p => (
          <div key={p.name} style={{ width: `${p.pct}%`, backgroundColor: providerColor(p.name) }} />
        ))}
      </div>
      {/* Legend */}
      {providers.map(p => (
        <div key={p.name} className="flex items-center justify-between text-[12.5px]">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ backgroundColor: providerColor(p.name) }} />
            <span className="font-medium">{p.name}</span>
          </div>
          <div className="flex items-center gap-3 text-muted-foreground tabular-nums">
            <span>{p.sessions} sess</span>
            <span>{formatTokens(p.tokens)}</span>
            <span className="font-semibold text-foreground w-8 text-right">{p.pct}%</span>
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Issue frequency ───────────────────────────────────────────────────────────

function IssueFrequency({ frequency }: { frequency: OverviewData['issueFrequency'] }) {
  if (frequency.length === 0) {
    return <p className="text-sm text-muted-foreground">No issues this week.</p>
  }
  return (
    <div className="flex flex-col gap-2.5">
      {frequency.map(item => (
        <div key={item.label}>
          <div className="flex justify-between text-[12.5px] mb-1">
            <span className="truncate mr-2">{item.label}</span>
            <span className="text-muted-foreground tabular-nums flex-shrink-0">{item.count}</span>
          </div>
          <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-destructive/70 rounded-full" style={{ width: `${item.pct}%` }} />
          </div>
        </div>
      ))}
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export function Overview() {
  const navigate = useNavigate()
  const { active, idle } = useLiveSessions()
  const { critical } = useLiveIssues()
  const { data } = useQuery<OverviewData>({
    queryKey: ['overview'],
    queryFn: () => api.overview(),
    refetchInterval: 30_000,
  })

  const liveActive = active.length
  const liveIdle = idle.length

  const emptyHeatmap = Array.from({ length: 12 }, () => ({ days: Array(7).fill({ count: 0 }) }))

  return (
    <div>
      <div className="flex items-baseline justify-between mb-5">
        <h2 className="text-xl font-bold tracking-tight">Overview</h2>
        <span className="text-xs text-muted-foreground">Updates every 30s</span>
      </div>

      {/* ── Stat cards ─────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-5 gap-3 mb-5">
        <StatCard
          label="Active sessions"
          value={liveActive}
          sub={liveIdle > 0 ? `${liveIdle} idle` : 'none idle'}
          pulse={liveActive > 0}
          onClick={() => navigate('/live')}
        />
        <StatCard
          label="Open issues"
          value={data?.issues.open ?? '—'}
          sub={critical.length > 0 ? `${critical.length} critical` : 'none critical'}
          accent={critical.length > 0}
          onClick={() => navigate('/escalations')}
        />
        <StatCard
          label="Tokens today"
          value={data ? formatTokens(data.spend.todayTokens) : '—'}
          sub={data ? formatCost(data.spend.todayCostUsd) : undefined}
        />
        <StatCard
          label="Spend today"
          value={data ? formatCost(data.spend.todayCostUsd) : '—'}
          sub={data ? `all-time ${formatCost(data.spend.allTimeCostUsd)}` : undefined}
        />
        <StatCard
          label="Decisions today"
          value={data?.decisions.today ?? '—'}
          sub="auto-extracted"
          onClick={() => navigate('/harness/decisions')}
        />
      </div>

      {/* ── Middle: 3 equal columns (each card independent height) ─────────── */}
      <div className="grid grid-cols-3 gap-4 mb-4 items-start">
        {/* Stories */}
        <Card className="p-4">
          <CardContent className="p-0">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[13px] font-semibold">Stories</h4>
              <button
                onClick={() => navigate('/stories')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                {data?.stories.active ?? 0} active · view all →
              </button>
            </div>
            <div className="h-72 overflow-y-auto pr-1">
              <StoriesGlance stories={data?.stories.list ?? []} />
            </div>
          </CardContent>
        </Card>

        {/* Needs attention */}
        <Card className="p-4">
          <CardContent className="p-0">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[13px] font-semibold">Needs attention</h4>
              <button
                onClick={() => navigate('/escalations')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                view all →
              </button>
            </div>
            <div className="h-72 overflow-y-auto pr-1">
              <NeedsAttention issues={data?.issues.preview ?? []} />
            </div>
          </CardContent>
        </Card>

        {/* Recent decisions */}
        <Card className="p-4">
          <CardContent className="p-0">
            <div className="flex items-center justify-between mb-3">
              <h4 className="text-[13px] font-semibold">Recent decisions</h4>
              <button
                onClick={() => navigate('/harness/decisions')}
                className="text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                view all →
              </button>
            </div>
            <div className="h-72 overflow-y-auto pr-1">
              <RecentDecisions decisions={data?.decisions.recent ?? []} />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Telemetry: 3 columns ────────────────────────────────────────────── */}
      <div className="grid grid-cols-3 gap-4 mb-4 items-start">
        <Card className="p-4">
          <CardContent className="p-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-3">
              Tokens — last 7 days
            </div>
            <TokenTrendChart trend={data?.tokenTrend ?? []} />
          </CardContent>
        </Card>

        <Card className="p-4">
          <CardContent className="p-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-3">
              Provider breakdown
            </div>
            <ProviderBreakdown providers={data?.providerBreakdown ?? []} />
          </CardContent>
        </Card>

        <Card className="p-4">
          <CardContent className="p-0">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-3">
              Issue frequency — this week
            </div>
            <IssueFrequency frequency={data?.issueFrequency ?? []} />
          </CardContent>
        </Card>
      </div>

      {/* ── Activity heatmap + active/idle — single card, side by side ──────── */}
      <Card className="p-4">
        <CardContent className="p-0">
          <div className="flex items-start gap-8">
            {/* Heatmap */}
            <div className="flex-shrink-0">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground">
                  Activity — last 12 weeks
                </span>
                <span className="text-[11px] text-muted-foreground ml-4">
                  {data?.events.today ?? 0} today
                </span>
              </div>
              <ActivityHeatmap heatmap={data?.heatmap ?? emptyHeatmap} />
            </div>

            {/* Divider */}
            <div className="self-stretch w-px bg-border flex-shrink-0" />

            {/* Active vs idle */}
            <div className="flex-1 min-w-0">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-muted-foreground mb-3">
                Active vs idle
              </div>
              {liveActive + liveIdle > 0 ? (
                <ActiveIdleBar
                  activePct={Math.round(liveActive / (liveActive + liveIdle) * 100)}
                  activeCount={liveActive}
                  idleCount={liveIdle}
                />
              ) : (
                <p className="text-sm text-muted-foreground">No sessions running.</p>
              )}
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
