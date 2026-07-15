import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { api } from '../lib/api'
import { formatCost, formatTokens } from '../lib/format'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

// ── Types ─────────────────────────────────────────────────────────────────────

export interface PulseBucket {
  label: string; sessions: number; tokens: number; costUsd: number; issues: number; events: number
}
export interface PulseData {
  period: string; periodLabel: string; summary: PulseBucket; issuesBySeverity: Record<string, number>; buckets: PulseBucket[]
}
type Period = 'day' | 'month' | 'year'

// ── Sub-components ─────────────────────────────────────────────────────────────

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card className="flex-[1_1_140px] min-w-[120px] px-4 py-3.5">
      <CardContent className="p-0">
        <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-1">{label}</div>
        <div className="text-[22px] font-semibold leading-tight">{value}</div>
      </CardContent>
    </Card>
  )
}

function BarChart({ buckets, getValue, title, period, formatValue }: { buckets: PulseBucket[]; getValue: (b: PulseBucket) => number; title: string; period: Period; formatValue: (n: number) => string }) {
  const values = buckets.map(getValue)
  const max = Math.max(...values, 1)
  const now = new Date()
  const currentIdx = period === 'day' ? now.getHours() : period === 'month' ? now.getDate() - 1 : now.getMonth()
  const stride = period === 'day' ? 4 : period === 'month' ? 3 : 1

  return (
    <Card className="px-4 py-3.5 mb-3">
      <CardContent className="p-0">
        <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-2">{title}</div>
        {/* Bars */}
        <div className="flex items-end gap-0.5 h-20 px-1">
          {buckets.map((b, i) => {
            const val = getValue(b)
            const isCurrent = i === currentIdx
            return (
              <div
                key={i}
                title={`${b.label}: ${formatValue(val)}`}
                className={cn('flex-1 rounded-t-sm transition-[height]', isCurrent ? 'bg-primary' : 'bg-muted-foreground/30')}
                style={{ height: `${(val / max) * 100}%`, minHeight: val > 0 ? '2px' : '0' }}
              />
            )
          })}
        </div>
        {/* X labels */}
        <div className="flex gap-0.5 px-1 mt-1">
          {buckets.map((b, i) => (
            <div key={i} className="flex-1 text-[10px] text-muted-foreground text-center overflow-hidden whitespace-nowrap">
              {i % stride === 0 ? b.label : ''}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

const SEVERITY_ORDER = ['CRITICAL', 'WARNING', 'INFO']

function IssuesTable({ issuesBySeverity }: { issuesBySeverity: Record<string, number> }) {
  const rows = [
    ...SEVERITY_ORDER.filter(s => issuesBySeverity[s] != null).map(s => [s, issuesBySeverity[s]] as const),
    ...Object.entries(issuesBySeverity).filter(([s]) => !SEVERITY_ORDER.includes(s)),
  ]
  if (rows.length === 0) return null

  type SeverityBadge = 'crashed' | 'muted'
  return (
    <Card className="px-4 py-3.5 mb-3">
      <CardContent className="p-0">
        <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-2.5">Issues by Severity</div>
        <table className="w-full text-[13px]">
          <thead>
            <tr>
              <th className="text-left pb-1.5 text-xs font-medium text-muted-foreground">Severity</th>
              <th className="text-right pb-1.5 text-xs font-medium text-muted-foreground">Count</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(([severity, count]) => (
              <tr key={severity} className="border-t border-border">
                <td className="py-1.5">
                  <Badge variant={(severity === 'CRITICAL' ? 'crashed' : 'muted') as SeverityBadge}>{severity}</Badge>
                </td>
                <td className="py-1.5 text-right tabular-nums">{count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </CardContent>
    </Card>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function Pulse() {
  const [period, setPeriod] = useState<Period>('day')
  const { data, isLoading: loading, error } = useQuery<PulseData>({
    queryKey: ['pulse', period],
    queryFn: () => api.pulse.get(period),
  })
  const hasActivity = data ? data.summary.sessions + data.summary.events + data.summary.issues > 0 : false

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Pulse</h2>
        {/* Segmented period control */}
        <div className="flex rounded-md border border-border overflow-hidden">
          {(['day', 'month', 'year'] as const).map(p => (
            <button
              key={p}
              onClick={() => setPeriod(p)}
              className={cn(
                'px-3 py-1.5 text-xs font-medium capitalize transition-colors',
                period === p ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted',
              )}
            >
              {p.charAt(0).toUpperCase() + p.slice(1)}
            </button>
          ))}
        </div>
      </div>

      <p className="text-sm text-muted-foreground max-w-[640px] mb-6">{data?.periodLabel ?? ' '}</p>

      {loading && <p className="text-sm text-muted-foreground">Loading…</p>}
      {!loading && error && <p className="text-sm text-muted-foreground">Error: {(error as Error).message}</p>}
      {!loading && !error && data && (
        <>
          <div className="flex gap-3 mb-5 flex-wrap">
            <SummaryCard label="Sessions" value={String(data.summary.sessions)} />
            <SummaryCard label="Tokens" value={formatTokens(data.summary.tokens)} />
            <SummaryCard label="Spend" value={formatCost(data.summary.costUsd)} />
            <SummaryCard label="Issues" value={String(data.summary.issues)} />
          </div>
          {!hasActivity ? (
            <p className="text-sm text-muted-foreground">No activity yet for this period.</p>
          ) : (
            <>
              <BarChart buckets={data.buckets} getValue={b => b.sessions} title="Sessions per bucket" period={period} formatValue={n => String(n)} />
              <BarChart buckets={data.buckets} getValue={b => b.tokens} title="Tokens per bucket" period={period} formatValue={formatTokens} />
              <BarChart buckets={data.buckets} getValue={b => b.costUsd} title="Cost per bucket" period={period} formatValue={formatCost} />
              {data.summary.issues > 0 && <IssuesTable issuesBySeverity={data.issuesBySeverity} />}
            </>
          )}
        </>
      )}
    </div>
  )
}
