import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { Story, Task, TaskState, StoryState, Session } from '@am/shared'
import { api } from '../lib/api'
import { formatCost, formatDate, formatDuration } from '../lib/format'
import { getHealth } from '../lib/health'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { useWebSocket } from '../hooks/useWebSocket'
import { cn } from '@/lib/utils'

// ── State metadata ────────────────────────────────────────────────────────────

type BadgeVariant = 'active' | 'idle' | 'muted' | 'outline' | 'warning'

const STORY_STATE_META: Record<StoryState, { label: string; variant: BadgeVariant }> = {
  DETECTED:  { label: 'Detected',  variant: 'outline' },
  ACTIVE:    { label: 'Active',    variant: 'active'  },
  PAUSED:    { label: 'Paused',    variant: 'muted'   },
  STALE:     { label: 'Stale',     variant: 'outline' },
  REVIEW:    { label: 'Review',    variant: 'idle'    },
  DONE:      { label: 'Done',      variant: 'muted'   },
  ABANDONED: { label: 'Abandoned', variant: 'outline' },
}

const TASK_STATE_META: Record<TaskState, { label: string; variant: BadgeVariant }> = {
  PENDING:   { label: 'Pending',   variant: 'outline' },
  ACTIVE:    { label: 'Active',    variant: 'active'  },
  PAUSED:    { label: 'Paused',    variant: 'muted'   },
  BLOCKED:   { label: 'Blocked',   variant: 'warning' },
  DONE:      { label: 'Done',      variant: 'muted'   },
  ABANDONED: { label: 'Abandoned', variant: 'outline' },
}

const STORY_STATES: StoryState[] = ['DETECTED', 'ACTIVE', 'PAUSED', 'REVIEW', 'DONE', 'ABANDONED', 'STALE']
const TASK_STATES: TaskState[] = ['PENDING', 'ACTIVE', 'PAUSED', 'BLOCKED', 'DONE', 'ABANDONED']

// ── Budget bar ────────────────────────────────────────────────────────────────

function BudgetBar({ cost, budget }: { cost: number; budget: number | null }) {
  if (!budget) return null
  const pct = Math.min((cost / budget) * 100, 100)
  const over = cost > budget
  return (
    <div>
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span>{formatCost(cost)} spent</span>
        <span className={cn(over && 'text-destructive')}>{formatCost(budget)} budget</span>
      </div>
      <div className="h-1.5 rounded-full bg-border overflow-hidden">
        <div
          className={cn('h-full rounded-full transition-[width]', over ? 'bg-destructive' : pct > 80 ? 'bg-primary' : 'bg-muted-foreground/60')}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

// ── Task sessions expand ──────────────────────────────────────────────────────

function TaskSessions({ taskId }: { taskId: string }) {
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<Session[] | null>(null)

  useEffect(() => {
    api.tasks.sessions(taskId).then(setSessions).catch(() => setSessions([]))
  }, [taskId])

  if (!sessions) return <p className="text-xs text-muted-foreground py-2">Loading…</p>
  if (sessions.length === 0) return <p className="text-xs text-muted-foreground py-2">No sessions yet.</p>

  return (
    <div className="flex flex-col gap-1.5 pt-1">
      {sessions.map(s => {
        const health = getHealth(s)
        return (
          <div
            key={s.id}
            onClick={() => navigate(`/sessions/${s.id}`)}
            className="flex items-center gap-2.5 text-[12.5px] px-2 py-1.5 rounded-md cursor-pointer hover:bg-muted/60 transition-colors"
          >
            <Badge variant={health.variant} className="text-[10.5px]">{health.label}</Badge>
            <span className="flex-1 text-muted-foreground">{s.provider} · {s.model ?? '—'}</span>
            <span className="text-muted-foreground">{formatDuration(s.startedAt, s.endedAt)}</span>
            <span className="text-primary tabular-nums">{formatCost(s.costUsd)}</span>
          </div>
        )
      })}
    </div>
  )
}

// ── New task form ─────────────────────────────────────────────────────────────

function NewTaskForm({ storyId, onCreated, onCancel }: { storyId: string; onCreated: (t: Task) => void; onCancel: () => void }) {
  const [name, setName] = useState('')
  const [repo, setRepo] = useState('')
  const [branch, setBranch] = useState('')
  const [provider, setProvider] = useState('claude-code')
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !repo.trim() || !branch.trim()) { setErr('Name, repo, and branch are required.'); return }
    setBusy(true); setErr('')
    try {
      const t = await api.stories.createTask(storyId, { name: name.trim(), repo: repo.trim(), branch: branch.trim(), provider, model: model.trim() || undefined })
      onCreated(t)
    } catch { setErr('Failed to create task.') }
    finally { setBusy(false) }
  }

  return (
    <Card className="mb-3.5">
      <CardContent className="pt-3.5 pb-4">
        <div className="text-sm font-semibold mb-3">New task</div>
        <form onSubmit={submit} className="flex flex-wrap gap-2.5 items-end">
          <div className="space-y-1.5 flex-[1_1_160px]">
            <Label>Task name</Label>
            <Input placeholder="e.g. Implement login flow" value={name} onChange={e => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5 flex-[1_1_130px]">
            <Label>Repo</Label>
            <Input placeholder="e.g. my-app" value={repo} onChange={e => setRepo(e.target.value)} />
          </div>
          <div className="space-y-1.5 flex-[1_1_130px]">
            <Label>Branch</Label>
            <Input placeholder="e.g. feat/login" value={branch} onChange={e => setBranch(e.target.value)} />
          </div>
          <div className="space-y-1.5 w-32">
            <Label>Provider</Label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="claude-code">Claude Code</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
                <SelectItem value="codex">Codex</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 w-28">
            <Label>Model</Label>
            <Input placeholder="optional" value={model} onChange={e => setModel(e.target.value)} />
          </div>
          <div className="flex gap-2">
            <Button type="submit" disabled={busy}>{busy ? '…' : 'Add task'}</Button>
            <Button type="button" variant="ghost" onClick={onCancel}>Cancel</Button>
          </div>
        </form>
        {err && <div className="text-xs text-destructive mt-2">{err}</div>}
      </CardContent>
    </Card>
  )
}

// ── Task row ──────────────────────────────────────────────────────────────────

function TaskRow({ task, onStateChange }: { task: Task; onStateChange: (id: string, state: TaskState) => void }) {
  const [expanded, setExpanded] = useState(false)
  const meta = TASK_STATE_META[task.state as TaskState] ?? TASK_STATE_META.PENDING

  return (
    <>
      <tr onClick={() => setExpanded(v => !v)} className="border-b border-border last:border-0 hover:bg-muted/50 cursor-pointer transition-colors">
        <td className="px-3 py-2.5">
          <div className="flex items-center gap-1.5">
            <svg className={cn('w-3 h-3 text-muted-foreground flex-shrink-0 transition-transform', expanded && 'rotate-90')} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
            <span className="text-[13.5px]">{task.name}</span>
            {task.reopened && (
              <Badge variant="outline" className="text-[10px]" title="Marked done, then reopened">Reworked</Badge>
            )}
          </div>
        </td>
        <td className="px-3 py-2.5 text-xs text-muted-foreground">
          <div>{task.repo}</div>
          <div className="font-mono text-[11px]">{task.branch}</div>
        </td>
        <td className="px-3 py-2.5 text-[12.5px]">{task.provider} · {task.model ?? '—'}</td>
        <td className="px-3 py-2.5" onClick={e => e.stopPropagation()}>
          <Select value={task.state} onValueChange={v => onStateChange(task.id, v as TaskState)}>
            <SelectTrigger className="h-7 w-28 text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TASK_STATES.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
            </SelectContent>
          </Select>
        </td>
        <td className="px-3 py-2.5 text-xs text-muted-foreground whitespace-nowrap">{formatDate(task.updatedAt)}</td>
      </tr>
      {expanded && (
        <tr>
          <td colSpan={5} className="px-9 pb-3 pt-0 bg-muted/30">
            <TaskSessions taskId={task.id} />
          </td>
        </tr>
      )}
    </>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export function StoryDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [editState, setEditState] = useState(false)

  const { data: story, isLoading: storyLoading } = useQuery<Story>({ queryKey: ['story', id], queryFn: () => api.stories.get(id!), enabled: !!id })
  const { data: tasks = [], isLoading: tasksLoading } = useQuery<Task[]>({ queryKey: ['story-tasks', id], queryFn: () => api.stories.tasks(id!), enabled: !!id })
  const loading = storyLoading || tasksLoading

  useWebSocket(msg => {
    if (msg.type === 'story:updated' && msg.payload.id === id) {
      queryClient.invalidateQueries({ queryKey: ['story', id] })
    }
    if (msg.type === 'task:updated') {
      queryClient.invalidateQueries({ queryKey: ['story-tasks', id] })
    }
  })

  const handleStoryState = async (state: StoryState) => {
    if (!id || !story) return
    await api.stories.patch(id, { state }).catch(() => {})
    queryClient.invalidateQueries({ queryKey: ['story', id] })
    setEditState(false)
  }

  const handleTaskState = async (taskId: string, state: TaskState) => {
    await api.tasks.patch(taskId, { state }).catch(() => {})
    queryClient.invalidateQueries({ queryKey: ['story-tasks', id] })
  }

  const onTaskCreated = (_t: Task) => {
    queryClient.invalidateQueries({ queryKey: ['story-tasks', id] })
    setShowForm(false)
  }

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (!story) return <p className="text-sm text-muted-foreground">Story not found.</p>

  const storyMeta = STORY_STATE_META[story.state as StoryState] ?? STORY_STATE_META.DETECTED
  const activeTasks = tasks.filter(t => t.state === 'ACTIVE').length

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-2.5 -ml-2" onClick={() => navigate('/stories')}>
        ← Stories
      </Button>

      {/* Header */}
      <div className="flex items-start justify-between gap-5 mb-5">
        <div className="flex-1 min-w-0">
          <div className="text-[11px] text-muted-foreground font-mono mb-0.5">{story.branch}</div>
          <h2 className="text-2xl font-bold tracking-tight mb-2">{story.name}</h2>
          <div className="flex items-center gap-2.5 flex-wrap">
            {editState ? (
              <Select
                value={story.state}
                onValueChange={v => handleStoryState(v as StoryState)}
                onOpenChange={open => { if (!open) setEditState(false) }}
                defaultOpen
              >
                <SelectTrigger className="h-7 w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STORY_STATES.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
                </SelectContent>
              </Select>
            ) : (
              <Badge variant={storyMeta.variant} className="cursor-pointer" onClick={() => setEditState(true)} title="Click to change state">
                {storyMeta.label}
              </Badge>
            )}
            <span className="text-xs text-muted-foreground">
              {activeTasks} active · {tasks.length} total tasks
            </span>
            <span className="text-xs text-primary ml-auto tabular-nums">{formatCost(story.costUsd)}</span>
          </div>
          {story.budgetUsd && (
            <div className="mt-3 max-w-[340px]">
              <BudgetBar cost={story.costUsd} budget={story.budgetUsd} />
            </div>
          )}
        </div>
        <Button className="flex-shrink-0" onClick={() => setShowForm(v => !v)}>
          {showForm ? 'Cancel' : '+ Task'}
        </Button>
      </div>

      {showForm && id && <NewTaskForm storyId={id} onCreated={onTaskCreated} onCancel={() => setShowForm(false)} />}

      <h4 className="text-sm font-semibold mb-2.5">Tasks</h4>
      {tasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No tasks yet — add one above.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border">
                {['Task', 'Repo / Branch', 'Provider', 'State', 'Updated'].map(h => (
                  <th key={h} className="px-3 py-2.5 text-left text-xs font-medium text-muted-foreground">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {tasks.map(t => <TaskRow key={t.id} task={t} onStateChange={handleTaskState} />)}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
