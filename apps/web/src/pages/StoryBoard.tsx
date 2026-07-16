import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Story, StoryState } from '@am/shared'
import { api } from '../lib/api'
import { useWebSocket } from '../hooks/useWebSocket'
import { formatCost, formatDate } from '../lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

// ── Shared helpers ────────────────────────────────────────────────────────────

type BadgeVariant = 'active' | 'idle' | 'muted' | 'outline' | 'secondary'

const STATE_META: Record<StoryState, { label: string; variant: BadgeVariant }> = {
  DETECTED:  { label: 'Detected',  variant: 'outline'   },
  ACTIVE:    { label: 'Active',    variant: 'active'    },
  PAUSED:    { label: 'Paused',    variant: 'muted'     },
  STALE:     { label: 'Stale',     variant: 'outline'   },
  REVIEW:    { label: 'Review',    variant: 'idle'      },
  DONE:      { label: 'Done',      variant: 'muted'     },
  ABANDONED: { label: 'Abandoned', variant: 'outline'   },
}

function BudgetBar({ cost, budget }: { cost: number; budget: number | null }) {
  if (!budget) return null
  const pct = Math.min((cost / budget) * 100, 100)
  const over = cost > budget
  return (
    <div className="w-20 h-1 rounded-full bg-border overflow-hidden">
      <div
        className={cn('h-full rounded-full transition-[width]', over ? 'bg-destructive' : 'bg-primary')}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

// ── New story form ────────────────────────────────────────────────────────────

function NewStoryForm({ onCreated, onCancel }: { onCreated: (s: Story) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('')
  const [budget, setBudget] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !branch.trim()) { setErr('Name and branch are required.'); return }
    setBusy(true); setErr('')
    try {
      const s = await api.stories.create({ name: name.trim(), branch: branch.trim(), budgetUsd: budget ? Number(budget) : undefined })
      onCreated(s)
    } catch { setErr('Failed to create story.') }
    finally { setBusy(false) }
  }

  return (
    <Card className="mb-5">
      <CardContent className="pt-4 pb-4">
        <div className="text-sm font-semibold mb-3">New story</div>
        <form onSubmit={submit} className="flex flex-wrap gap-3 items-end">
          <div className="space-y-1.5 flex-[1_1_180px]">
            <Label>Story name</Label>
            <Input placeholder="e.g. Auth redesign" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5 flex-[1_1_160px]">
            <Label>Branch</Label>
            <Input placeholder="e.g. feat/auth-v2" value={branch} onChange={e => setBranch(e.target.value)} />
          </div>
          <div className="space-y-1.5 w-28">
            <Label>Budget (USD)</Label>
            <Input type="number" placeholder="optional" value={budget} onChange={e => setBudget(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>{busy ? '…' : 'Create'}</Button>
            <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          </div>
        </form>
        {err && <div className="text-xs text-destructive mt-2">{err}</div>}
      </CardContent>
    </Card>
  )
}

// ── List view ─────────────────────────────────────────────────────────────────

function ListView({ stories, onSelect }: { stories: Story[]; onSelect: (id: string) => void }) {
  if (stories.length === 0) return <p className="text-sm text-muted-foreground">No stories yet.</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border">
            {['Story', 'State', 'Cost', 'Budget', 'Updated'].map(h => (
              <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {stories.map(s => {
            const meta = STATE_META[s.state as StoryState] ?? STATE_META.DETECTED
            return (
              <tr key={s.id} onClick={() => onSelect(s.id)} className="border-b border-border last:border-0 hover:bg-muted/50 cursor-pointer transition-colors">
                <td className="px-3 py-2.5">
                  <div className="text-[13.5px]">{s.name}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">{s.branch}</div>
                </td>
                <td className="px-3 py-2.5">
                  <Badge variant={meta.variant}>{meta.label}</Badge>
                </td>
                <td className="px-3 py-2.5 text-[12.5px] tabular-nums">{formatCost(s.costUsd)}</td>
                <td className="px-3 py-2.5">
                  {s.budgetUsd ? (
                    <div className="flex items-center gap-2">
                      <BudgetBar cost={s.costUsd} budget={s.budgetUsd} />
                      <span className="text-[11.5px] text-muted-foreground">{formatCost(s.budgetUsd)}</span>
                    </div>
                  ) : (
                    <span className="text-muted-foreground text-xs">—</span>
                  )}
                </td>
                <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatDate(s.updatedAt)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

// ── Timeline view ─────────────────────────────────────────────────────────────

function TimelineView({ stories }: { stories: Story[] }) {
  if (stories.length === 0) return <p className="text-sm text-muted-foreground">No stories yet.</p>

  const now = Date.now()
  const minTs = Math.min(...stories.map(s => s.createdAt))
  const maxTs = Math.max(...stories.map(s => s.updatedAt), now)
  const range = Math.max(maxTs - minTs, 1)
  const toX = (ts: number) => Math.min(((ts - minTs) / range) * 100, 100)
  // Minimum bar width in ms — at least 5% of the total range, so short-lived
  // stories are always visible regardless of timeline scale
  const minWidthMs = range * 0.05

  return (
    <div className="overflow-x-auto">
      {/* Time axis */}
      <div className="relative h-5 mb-2" style={{ marginLeft: 180, marginRight: 8 }}>
        {[0, 25, 50, 75, 100].map(pct => (
          <div key={pct} className="absolute text-[10px] text-muted-foreground -translate-x-1/2" style={{ left: `${pct}%` }}>
            {formatDate(minTs + (range * pct) / 100)}
          </div>
        ))}
      </div>
      {/* Lanes */}
      <div className="flex flex-col gap-2">
        {stories.map(s => {
          const meta = STATE_META[s.state as StoryState] ?? STATE_META.DETECTED
          // Active stories extend to now; others use updatedAt (min 5% of range wide)
          const endTs = s.state === 'ACTIVE' ? now : Math.max(s.updatedAt, s.createdAt + minWidthMs)
          const rawLeft = toX(s.createdAt)
          const width = Math.max(toX(endTs) - rawLeft, 5)
          // Clamp so bar never overflows outside the lane
          const left = Math.min(rawLeft, 100 - width)
          return (
            <div key={s.id} className="flex items-center gap-0 h-8">
              <div className="w-[180px] flex-shrink-0 pr-3 overflow-hidden text-ellipsis whitespace-nowrap text-[12.5px]">
                {s.name}
              </div>
              <div className="flex-1 relative h-full bg-muted rounded border border-border">
                <div
                  className={cn('absolute top-1.5 h-5 rounded flex items-center pl-1.5 overflow-hidden', s.state === 'ACTIVE' ? 'bg-primary' : 'bg-muted-foreground/50')}
                  style={{ left: `${left}%`, width: `${width}%`, opacity: s.state === 'ABANDONED' || s.state === 'STALE' ? 0.4 : 1 }}
                >
                  <span className="text-[10px] text-white whitespace-nowrap overflow-hidden text-ellipsis">{s.name}</span>
                </div>
              </div>
              <div className="w-20 flex-shrink-0 pl-2.5">
                <Badge variant={meta.variant} className="text-[10.5px]">{meta.label}</Badge>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Page ──────────────────────────────────────────────────────────────────────

export function StoryBoard() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<'list' | 'timeline'>('list')
  const [showForm, setShowForm] = useState(false)
  const { data: stories = [], isLoading: loading } = useQuery<Story[]>({
    queryKey: ['stories'],
    queryFn: () => api.stories.list(),
  })

  useWebSocket(msg => {
    if (msg.type === 'story:updated') {
      queryClient.invalidateQueries({ queryKey: ['stories'] })
    }
  })

  const onCreated = (_s: Story) => {
    queryClient.invalidateQueries({ queryKey: ['stories'] })
    setShowForm(false)
  }

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Story Board</h2>
        <div className="flex items-center gap-3">
          {/* View toggle — shadcn Tabs pattern */}
          <div className="inline-flex items-center bg-muted rounded-lg p-0.5 gap-0.5">
            {(['list', 'timeline'] as const).map(m => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={cn(
                  'px-3.5 py-1.5 text-xs font-medium capitalize rounded-md transition-all',
                  mode === m
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {m}
              </button>
            ))}
          </div>
          <Button onClick={() => setShowForm(v => !v)}>
            {showForm ? 'Cancel' : '+ New story'}
          </Button>
        </div>
      </div>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        Feature-level progress across every agent and repo. Click a story for the task breakdown.
      </p>

      {showForm && <NewStoryForm onCreated={onCreated} onCancel={() => setShowForm(false)} />}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : mode === 'list' ? (
        <ListView stories={stories} onSelect={id => navigate(`/stories/${id}`)} />
      ) : (
        <TimelineView stories={stories} />
      )}
    </div>
  )
}
