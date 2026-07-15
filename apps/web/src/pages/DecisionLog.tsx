import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { Decision } from '@am/shared'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

// ── Confidence bar ────────────────────────────────────────────────────────────

function ConfidenceBar({ value }: { value: number }) {
  const pct = Math.round(value * 100)
  const barClass = value >= 0.8 ? 'bg-primary' : value >= 0.5 ? 'bg-muted-foreground' : 'bg-muted-foreground/40'
  return (
    <div className="flex items-center gap-2">
      <div className="w-20 h-1.5 rounded-full bg-border overflow-hidden flex-shrink-0">
        <div className={cn('h-full rounded-full transition-[width]', barClass)} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground">{pct}%</span>
    </div>
  )
}

// ── Expanded row ──────────────────────────────────────────────────────────────

function ExpandedDetail({ decision }: { decision: Decision }) {
  let alts: string[] = []
  try { alts = JSON.parse(decision.alternatives) } catch { /* empty */ }

  return (
    <tr>
      <td colSpan={6} className="p-0 bg-muted/30">
        <div className="px-5 pb-4 pt-3.5 border-t border-border flex flex-col gap-3">
          <div>
            <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-1">Rationale</div>
            <p className="text-[13.5px] leading-relaxed">{decision.rationale}</p>
          </div>
          {alts.length > 0 && (
            <div>
              <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-1">Alternatives considered</div>
              <ul className="text-[13px] text-muted-foreground list-disc pl-4.5 space-y-0.5">
                {alts.map((a, i) => <li key={i}>{a}</li>)}
              </ul>
            </div>
          )}
          <div>
            <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-1.5">Confidence</div>
            <ConfidenceBar value={decision.confidence} />
          </div>
        </div>
      </td>
    </tr>
  )
}

// ── ADR export ────────────────────────────────────────────────────────────────

function buildADRContent(items: Decision[]): string {
  return items.map((d, i) => {
    let alts: string[] = []
    try { alts = JSON.parse(d.alternatives) } catch { /* empty */ }
    const num = String(i + 1).padStart(3, '0')
    const date = formatDate(d.extractedAt)
    return [`# ADR-${num}: ${d.title}`, '', `**Date**: ${date}`, '**Status**: Accepted', '', '## Context', d.rationale, '', '## Decision', d.title, '', '## Alternatives Considered', alts.length > 0 ? alts.map(a => `- ${a}`).join('\n') : '- None recorded', '', '---'].join('\n')
  }).join('\n\n')
}

function triggerDownload(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/markdown' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = filename; a.click()
  URL.revokeObjectURL(url)
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function DecisionLog() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState<string | null>(null)
  const { data: decisions = [], isLoading: loading } = useQuery<Decision[]>({
    queryKey: ['decisions'],
    queryFn: () => api.decisions.list({ limit: 500 }),
  })

  const visible = useMemo(() => {
    if (!search.trim()) return decisions
    const q = search.toLowerCase()
    return decisions.filter(d => d.title.toLowerCase().includes(q) || d.rationale.toLowerCase().includes(q))
  }, [decisions, search])

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Decision Log</h2>
        <Button variant="outline" onClick={() => visible.length > 0 && triggerDownload(buildADRContent(visible), 'decisions-adr.md')} disabled={visible.length === 0}>
          Export as ADRs
        </Button>
      </div>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        Architectural decisions auto-extracted from agent sessions. Click any row to see full context and alternatives.
      </p>

      <div className="mb-5 w-[280px]">
        <Input placeholder="Search decisions…" value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {decisions.length === 0 ? 'No decisions captured yet.' : 'No decisions match your search.'}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {['Title', 'Rationale', 'Confidence', 'Source', 'Session', 'Date'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visible.map(d => {
                const isOpen = expanded === d.id
                const truncated = d.rationale.length > 80 ? d.rationale.slice(0, 80) + '…' : d.rationale
                return [
                  <tr
                    key={d.id}
                    onClick={() => setExpanded(prev => prev === d.id ? null : d.id)}
                    className="border-b border-border last:border-0 hover:bg-muted/50 cursor-pointer transition-colors"
                  >
                    <td className="px-3 py-2.5">
                      <div className={cn('text-[13.5px]', isOpen && 'font-semibold')}>{d.title}</div>
                    </td>
                    <td className="px-3 py-2.5 max-w-[320px]">
                      <span className="text-[12.5px] text-muted-foreground">{truncated}</span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className="text-[12.5px] tabular-nums">{Math.round(d.confidence * 100)}%</span>
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant="muted">{d.source}</Badge>
                    </td>
                    <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
                      <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => navigate(`/sessions/${d.sessionId}`)}>
                        Session ↗
                      </Button>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDate(d.extractedAt)}
                    </td>
                  </tr>,
                  isOpen && <ExpandedDetail key={`${d.id}-detail`} decision={d} />,
                ]
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
