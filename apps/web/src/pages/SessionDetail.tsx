import { useState, useRef, useEffect, useMemo } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { Session, Event, EventType, TranscriptEntry } from '@am/shared'
import { api } from '../lib/api'
import { getHealth } from '../lib/health'
import { formatDuration, formatTokens, formatCost, formatTime, shortenPath } from '../lib/format'
import { PATH_TOOL_NAMES, groupTranscript, displayItemSearchText } from '../lib/transcript'
import { ToolIcon, WriteIcon, DecisionIcon, IssueIcon, MessageIcon } from '@/components/transcript/icons'
import { TranscriptBubble } from '@/components/transcript/TranscriptBubble'
import { ToolCard } from '@/components/transcript/ToolCard'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Input } from '@/components/ui/input'
import { Markdown } from '@/components/Markdown'
import { cn } from '@/lib/utils'

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-[11px] h-6 px-1.5"
      onClick={() => {
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? 'Copied ✓' : 'Copy'}
    </Button>
  )
}

// ── Event display logic (fallback for sessions with no parseable transcript) ───────

interface EventDisplay {
  icon: React.ReactNode
  label: string
  detail: string | null
}

function getEventDisplay(ev: Event): EventDisplay {
  let payload: Record<string, unknown> = {}
  try { payload = JSON.parse(ev.payload) as Record<string, unknown> } catch { /* empty */ }

  const tool = ev.toolName ?? 'tool'
  const isFileOp = tool === 'Write' || tool === 'Edit' || tool === 'MultiEdit'

  switch (ev.type as EventType) {
    case 'pre_tool_use':   return { icon: isFileOp ? <WriteIcon /> : <ToolIcon />, label: `→ ${tool}`, detail: null }
    case 'post_tool_use':  return { icon: isFileOp ? <WriteIcon /> : <ToolIcon />, label: `✓ ${tool}`, detail: null }
    case 'session:start':  return { icon: <MessageIcon />, label: 'Session started', detail: null }
    case 'session:end':    return { icon: <MessageIcon />, label: 'Session ended', detail: null }
    case 'notification':   return { icon: <MessageIcon />, label: String(payload.message ?? 'Notification'), detail: null }
    case 'prompt_submit':  return { icon: <MessageIcon />, label: 'Prompt submitted', detail: null }
    case 'permission_request': return { icon: <IssueIcon />, label: 'Permission requested', detail: String(payload.message ?? '') }
    case 'decision:extracted': return { icon: <DecisionIcon />, label: String(payload.title ?? 'Decision captured'), detail: String(payload.rationale ?? '') }
    case 'issue:detected': return { icon: <IssueIcon />, label: String(payload.detail ?? 'Issue detected'), detail: String(payload.suggested ?? '') }
    default: return { icon: <ToolIcon />, label: ev.type, detail: null }
  }
}

interface EventKey { display: string; full: string }

// ── Chat bubble (event-log fallback) ────────────────────────────────────────────

function ChatBubble({
  ev,
  eventKey,
  highlighted,
  registerRef,
}: {
  ev: Event
  eventKey: EventKey
  highlighted?: boolean
  registerRef?: (el: HTMLDivElement | null) => void
}) {
  const { icon, label, detail } = getEventDisplay(ev)
  const isBoundary = ev.type === 'session:start' || ev.type === 'session:end'
  const isSystem = ev.type === 'notification' || isBoundary

  if (isBoundary) {
    return (
      <div ref={registerRef} className="flex items-center gap-2.5 py-1 select-none">
        <div className="flex-1 h-px bg-border" />
        <span className="text-[11px] text-muted-foreground whitespace-nowrap">
          {ev.type === 'session:start' ? 'Session started' : 'Session ended'} · {formatTime(ev.ts)}
        </span>
        <div className="flex-1 h-px bg-border" />
      </div>
    )
  }

  if (isSystem) {
    return (
      <div ref={registerRef} className="flex justify-center py-0.5">
        <div
          className={cn(
            'flex items-center gap-1.5 bg-muted border border-border rounded-full px-3 py-1 text-xs text-muted-foreground',
            highlighted && 'ring-2 ring-yellow-400/70',
          )}
        >
          {icon}
          <span>{label}</span>
          <span className="text-[10.5px] text-muted-foreground/70">{formatTime(ev.ts)}</span>
        </div>
      </div>
    )
  }

  return (
    <div ref={registerRef} className="flex gap-2.5 items-start">
      <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/40 flex items-center justify-center flex-shrink-0 mt-0.5 text-muted-foreground">
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div
          className={cn(
            'bg-muted/60 border border-border rounded-[0_10px_10px_10px] px-3 py-2 max-w-full',
            highlighted && 'ring-2 ring-yellow-400/70',
          )}
        >
          <div className={cn('flex items-baseline gap-2', (detail || eventKey.display) && 'mb-1')}>
            <span className="text-[13px] font-semibold">{label}</span>
            <span className="text-[10.5px] text-muted-foreground ml-auto flex-shrink-0">{formatTime(ev.ts)}</span>
          </div>
          {eventKey.display && (
            <div title={eventKey.full !== eventKey.display ? eventKey.full : undefined} className="text-xs font-mono text-muted-foreground truncate">
              {eventKey.display}
            </div>
          )}
          {detail && <Markdown text={detail} className="text-[12.5px] text-foreground/80 mt-0.5" />}
        </div>
      </div>
    </div>
  )
}

// ── Chat window ───────────────────────────────────────────────────────────────

function SearchIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function ChatWindow({
  events,
  isActive,
  getEventKey,
  transcript,
  initialQuery,
}: {
  events: Event[]
  isActive: boolean
  getEventKey: (ev: Event) => EventKey
  transcript: TranscriptEntry[]
  initialQuery: string
}) {
  const bottomRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<Record<string, HTMLDivElement | null>>({})
  const hasTranscript = transcript.length > 0
  const [query, setQuery] = useState(initialQuery)
  const [activeIdx, setActiveIdx] = useState(0)

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [events.length, transcript.length])

  const grouped = useMemo(() => (hasTranscript ? groupTranscript(transcript) : []), [hasTranscript, transcript])

  const q = query.trim().toLowerCase()
  const matchKeys = useMemo(() => {
    if (!q) return []
    if (hasTranscript) {
      return grouped.filter(item => displayItemSearchText(item).toLowerCase().includes(q)).map(item => item.key)
    }
    return events
      .filter(ev => {
        const { label, detail } = getEventDisplay(ev)
        const text = [label, detail, getEventKey(ev).full].filter(Boolean).join(' ')
        return text.toLowerCase().includes(q)
      })
      .map(ev => ev.id)
  }, [q, hasTranscript, grouped, events, getEventKey])

  useEffect(() => { setActiveIdx(0) }, [q])

  const activeKey = matchKeys.length > 0 ? matchKeys[Math.min(activeIdx, matchKeys.length - 1)] : null

  useEffect(() => {
    if (!activeKey) return
    itemRefs.current[activeKey]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [activeKey])

  const goPrev = () => setActiveIdx(i => (i - 1 + matchKeys.length) % matchKeys.length)
  const goNext = () => setActiveIdx(i => (i + 1) % matchKeys.length)

  return (
    <div className="min-w-0">
      <div className="flex items-center justify-between mb-2.5 gap-3 flex-wrap">
        <h4 className="text-sm font-semibold flex-shrink-0">Session history</h4>
        <div className="flex items-center gap-2">
          <div className="relative w-52">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
              <SearchIcon />
            </span>
            <Input
              className="h-7 text-xs pl-7"
              placeholder="Search this session…"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
          </div>
          {q && (
            <span className="text-[11px] text-muted-foreground whitespace-nowrap tabular-nums">
              {matchKeys.length === 0 ? 'No matches' : `${Math.min(activeIdx + 1, matchKeys.length)} of ${matchKeys.length}`}
            </span>
          )}
          {matchKeys.length > 1 && (
            <div className="flex gap-0.5">
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={goPrev}>↑</Button>
              <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={goNext}>↓</Button>
            </div>
          )}
          {isActive && (
            <div className="flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-primary inline-block animate-pulse" />
              <span className="text-xs text-primary">Live</span>
            </div>
          )}
        </div>
      </div>
      <div
        className={cn(
          'rounded-xl border h-[520px] overflow-y-auto overflow-x-hidden p-4 flex flex-col gap-2.5 min-w-0 max-w-full',
          isActive ? 'bg-primary/[0.03] border-primary/40' : 'bg-background border-border',
        )}
      >
        {hasTranscript ? (
          grouped.map(item =>
            item.kind === 'tool' ? (
              <ToolCard
                key={item.key}
                call={item.call}
                result={item.result}
                highlighted={item.key === activeKey}
                registerRef={el => { itemRefs.current[item.key] = el }}
              />
            ) : (
              <TranscriptBubble
                key={item.key}
                entry={item.entry}
                highlighted={item.key === activeKey}
                registerRef={el => { itemRefs.current[item.key] = el }}
              />
            ),
          )
        ) : events.length === 0 ? (
          <p className="text-sm text-muted-foreground m-auto">No events recorded.</p>
        ) : (
          <>
            {events.map(ev => (
              <ChatBubble
                key={ev.id}
                ev={ev}
                eventKey={getEventKey(ev)}
                highlighted={ev.id === activeKey}
                registerRef={el => { itemRefs.current[ev.id] = el }}
              />
            ))}
            {isActive && (
              <div className="flex gap-2.5 items-start">
                <div className="w-7 h-7 rounded-full bg-primary/10 border border-primary/40 flex-shrink-0" />
                <div className="bg-muted/60 border border-border rounded-[0_10px_10px_10px] px-3.5 py-2.5">
                  <span className="inline-flex gap-[3px] items-center">
                    {[0, 150, 300].map(delay => (
                      <span key={delay} className="w-1.5 h-1.5 rounded-full bg-muted-foreground inline-block animate-bounce" style={{ animationDelay: `${delay}ms` }} />
                    ))}
                  </span>
                </div>
              </div>
            )}
          </>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

export function SessionDetail() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialQuery = searchParams.get('q') ?? ''

  const { data: session, isLoading: sessionLoading } = useQuery<Session>({
    queryKey: ['session', id],
    queryFn: () => api.sessions.get(id!),
    enabled: !!id,
  })
  const { data: events = [], isLoading: eventsLoading } = useQuery<Event[]>({
    queryKey: ['session-events', id],
    queryFn: () => api.sessions.events(id!),
    enabled: !!id,
  })
  const { data: transcript = [] } = useQuery<TranscriptEntry[]>({
    queryKey: ['session-transcript', id],
    queryFn: () => api.sessions.transcript(id!),
    enabled: !!id,
    retry: false,
  })
  const loading = sessionLoading || eventsLoading

  if (loading) return <p className="text-sm text-muted-foreground">Loading…</p>
  if (!session) return <p className="text-sm text-muted-foreground">Session not found.</p>

  const health = getHealth(session)
  const name = session.repo ?? session.cwd?.split(/[/\\]/).filter(Boolean).pop() ?? session.id.slice(0, 8)
  const filesChanged = events.filter(e => e.toolName === 'Write' || e.toolName === 'Edit').length

  const chatEvents = events.filter(e =>
    e.type === 'pre_tool_use' || e.type === 'notification' || e.type === 'session:start' ||
    e.type === 'session:end' || e.type === 'prompt_submit' || e.type === 'decision:extracted' ||
    e.type === 'issue:detected' || e.type === 'permission_request',
  )

  function getEventKey(ev: Event): EventKey {
    if (ev.type !== 'pre_tool_use') return { display: '', full: '' }
    try {
      const { toolInput } = JSON.parse(ev.payload) as { toolInput?: Record<string, unknown> }
      const p = toolInput ?? {}
      const tool = ev.toolName ?? ''
      if (PATH_TOOL_NAMES.has(tool)) {
        const path = String(p.file_path ?? p.filePath ?? p.notebook_path ?? '')
        return path ? { display: shortenPath(path), full: path } : { display: '', full: '' }
      }
      if (tool === 'Grep' || tool === 'Glob') {
        const pattern = String(p.pattern ?? '')
        const scope = p.path ? String(p.path) : ''
        const full = scope ? `"${pattern}" in ${scope}` : `"${pattern}"`
        const display = scope ? `"${pattern}" in ${shortenPath(scope, 2)}` : `"${pattern}"`
        return { display, full }
      }
      if (tool === 'Bash') { const command = String(p.command ?? ''); return { display: command, full: command } }
      if (tool === 'WebFetch' || tool === 'WebSearch') { const value = String(p.url ?? p.query ?? ''); return { display: value, full: value } }
      if (tool === 'Task' || tool === 'Agent') { const value = String(p.description ?? p.prompt ?? ''); return { display: value.slice(0, 80), full: value } }
      const full = String(p.file_path ?? p.filePath ?? p.command ?? p.query ?? p.pattern ?? p.prompt ?? '')
      return { display: full.slice(0, 60), full }
    } catch { return { display: '', full: '' } }
  }

  const isActive = session.state === 'ACTIVE' || session.state === 'INITIALIZING'

  const SKILL_TOOL_NAMES = new Set(['Skill', 'Task', 'Agent'])
  const skillsUsed = Array.from(new Set(
    events
      .filter(e => e.toolName && SKILL_TOOL_NAMES.has(e.toolName))
      .map(e => {
        try {
          const { toolInput } = JSON.parse(e.payload) as { toolInput?: Record<string, unknown> }
          const input = toolInput ?? {}
          return String(input.subagent_type ?? input.skill ?? input.name ?? input.command ?? e.toolName)
        } catch { return e.toolName as string }
      }),
  ))

  const statItems = [
    { label: 'Duration', value: formatDuration(session.startedAt, session.endedAt) },
    { label: 'Tokens', value: formatTokens(session.tokensUsed) },
    { label: 'Est. cost', value: formatCost(session.costUsd) },
    { label: 'Files changed', value: String(filesChanged) },
  ]

  return (
    <div>
      <Button variant="ghost" size="sm" className="mb-2.5 -ml-2" onClick={() => navigate('/sessions')}>
        ← Back
      </Button>

      {/* Header */}
      <div className="flex items-start justify-between gap-5">
        <div>
          <div className="text-xs text-muted-foreground">{session.branch ?? session.cwd ?? '—'}</div>
          <h2 className="text-2xl font-bold tracking-tight mt-0.5 mb-1.5">{name}</h2>
          <div className="flex items-center gap-2">
            <Badge variant="secondary">{session.provider}</Badge>
            <span className="text-[12.5px] text-muted-foreground">
              {session.model ?? '—'}{session.harnessVersion && ` · ${session.harnessVersion}`}
            </span>
            <Badge variant={health.variant}>{health.label}</Badge>
          </div>
        </div>
        <div className="flex gap-2 flex-shrink-0">
          <Button variant="outline">Open in terminal</Button>
          <Button>Intervene</Button>
        </div>
      </div>

      {/* Stat grid */}
      <div className="grid grid-cols-4 gap-3 mt-6 mb-2">
        {statItems.map(({ label, value }) => (
          <Card key={label} className="px-3.5 py-3">
            <CardContent className="p-0">
              <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-0.5">{label}</div>
              <div className="text-[19px] font-semibold leading-tight">{value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {skillsUsed.length > 0 && (
        <div className="flex items-center gap-2 flex-wrap mb-4 mt-3">
          <span className="text-[11.5px] text-muted-foreground">Skills used:</span>
          {skillsUsed.map(n => (
            <Badge key={n} variant="secondary" className="font-mono text-[10px]">{n}</Badge>
          ))}
        </div>
      )}

      {/* Main grid */}
      <div className="grid grid-cols-[1.5fr_1fr] gap-7 mt-5 items-start">
        <ChatWindow
          events={chatEvents}
          isActive={isActive}
          getEventKey={getEventKey}
          transcript={transcript}
          initialQuery={initialQuery}
        />

        {/* Sidebar */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="p-4">
              <div className="flex items-baseline justify-between mb-2">
                <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground">Handoff brief</div>
                {session.handoffBrief && <CopyButton text={session.handoffBrief} />}
              </div>
              <p className="text-[13px] opacity-85">{session.handoffBrief ?? 'No handoff brief yet.'}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="flex items-baseline justify-between mb-2">
                <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground">Suggested continuation</div>
                {session.continuation && <CopyButton text={session.continuation} />}
              </div>
              <p className="text-[12.5px] italic opacity-80">{session.continuation ?? 'No continuation suggestion yet.'}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs uppercase tracking-wider font-medium text-muted-foreground mb-2">Decisions from this session</div>
              <div className="text-xs text-muted-foreground">No decisions captured yet.</div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
