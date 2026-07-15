import { useState, useMemo, Fragment } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import type { Session, TranscriptSearchResult } from '@am/shared'
import { api } from '../lib/api'
import { getHealth } from '../lib/health'
import { formatDuration, formatTokens, formatCost } from '../lib/format'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { MatchSnippet } from '@/components/transcript/MatchSnippet'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Input } from '@/components/ui/input'
import { Card } from '@/components/ui/Card'
import { Skeleton } from '@/components/ui/skeleton'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const PROVIDERS = ['claude-code', 'gemini', 'codex']
const STATES = ['INITIALIZING', 'ACTIVE', 'IDLE', 'CLOSED', 'CRASHED', 'TIMED_OUT']

const PROVIDER_DOT: Record<string, string> = {
  'claude-code': 'bg-violet-500',
  codex: 'bg-sky-500',
  gemini: 'bg-fuchsia-500',
}

function canResume(s: Session): boolean {
  return !!s.continuation && s.state !== 'ACTIVE' && s.state !== 'INITIALIZING'
}

// Every field a person might plausibly remember about a session — the branch, the
// repo, a phrase from the handoff brief — folded into one lowercase blob so search
// isn't limited to the columns actually rendered in the table.
function searchHaystack(s: Session): string {
  return [s.id, s.repo, s.branch, s.cwd, s.provider, s.model, s.harnessVersion, s.continuation, s.handoffBrief]
    .filter(Boolean)
    .join(' ␞ ')
    .toLowerCase()
}

function SearchIcon() {
  return (
    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function EmptyIcon() {
  return (
    <svg className="w-9 h-9 text-muted-foreground/50" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="11" cy="11" r="8" />
      <line x1="21" y1="21" x2="16.65" y2="16.65" />
    </svg>
  )
}

function CopyHandoffButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="outline"
      size="sm"
      className="text-[11.5px] h-7 px-2 whitespace-nowrap"
      onClick={e => {
        e.stopPropagation()
        navigator.clipboard.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
    >
      {copied ? 'Copied ✓' : 'Copy handoff'}
    </Button>
  )
}

export function Sessions() {
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [provider, setProvider] = useState('all')
  const [state, setState] = useState('all')
  const { data: rows = [], isLoading: loading } = useQuery<Session[]>({
    queryKey: ['sessions'],
    queryFn: () => api.sessions.list({ limit: 500 }),
  })

  const debouncedSearch = useDebouncedValue(search.trim(), 350)
  const { data: transcriptResults = [] } = useQuery<TranscriptSearchResult[]>({
    queryKey: ['search-transcripts', debouncedSearch],
    queryFn: () => api.search.transcripts(debouncedSearch),
    enabled: debouncedSearch.length >= 2,
  })
  const resultsBySession = useMemo(
    () => new Map(transcriptResults.map(r => [r.sessionId, r])),
    [transcriptResults],
  )

  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean)

  const filtered = rows.filter(s => {
    const matchSearch =
      words.length === 0 ||
      words.every(w => searchHaystack(s).includes(w)) ||
      resultsBySession.has(s.id)
    const matchProvider = provider === 'all' || s.provider === provider
    const matchState = state === 'all' || s.state === state
    return matchSearch && matchProvider && matchState
  })

  const hasFilters = words.length > 0 || provider !== 'all' || state !== 'all'

  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight mb-1">Sessions</h2>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        Every session ever run — search and filter to find one, or pick the right idle session to resume.
      </p>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2.5 mb-4">
        <div className="relative w-64">
          <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none">
            <SearchIcon />
          </span>
          <Input
            className="pl-8"
            placeholder="Search sessions — repo, branch, model, handoff…"
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
        <Select value={provider} onValueChange={setProvider}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All providers</SelectItem>
            {PROVIDERS.map(p => <SelectItem key={p} value={p}>{p}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={state} onValueChange={setState}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All states</SelectItem>
            {STATES.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}
          </SelectContent>
        </Select>
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="text-xs text-muted-foreground"
            onClick={() => { setSearch(''); setProvider('all'); setState('all') }}
          >
            Clear
          </Button>
        )}
        <span className="text-xs text-muted-foreground ml-auto tabular-nums">
          {filtered.length} of {rows.length} sessions
        </span>
      </div>

      <Card className="overflow-hidden py-0">
        {loading ? (
          <div className="p-4 space-y-3">
            {[0, 1, 2].map(i => <Skeleton key={i} className="h-12 w-full" />)}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
            <EmptyIcon />
            <p className="text-sm text-muted-foreground">
              {rows.length === 0 ? 'No sessions recorded yet.' : 'No sessions match these filters.'}
            </p>
            {hasFilters && rows.length > 0 && (
              <Button
                variant="ghost"
                size="sm"
                className="text-xs"
                onClick={() => { setSearch(''); setProvider('all'); setState('all') }}
              >
                Clear filters
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {['Session', 'Harness / Model', 'Health', 'Duration', 'Tokens', 'Cost', 'Handoff'].map(h => (
                    <th key={h} className="px-4 py-2.5 text-left text-xs font-medium text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filtered.map(s => {
                  const health = getHealth(s)
                  const name = s.repo ?? s.cwd?.split(/[/\\]/).filter(Boolean).pop() ?? s.id.slice(0, 8)
                  const match = resultsBySession.get(s.id)
                  return (
                    <Fragment key={s.id}>
                      <tr
                        onClick={() => navigate(`/sessions/${s.id}`)}
                        className="group border-b border-border last:border-0 hover:bg-muted/40 cursor-pointer transition-colors"
                      >
                        <td className="px-4 py-3">
                          <div className="text-[13.5px] font-medium">{name}</div>
                          {s.branch && (
                            <div className="text-[11px] text-muted-foreground mt-0.5">{s.branch}</div>
                          )}
                          {canResume(s) && (
                            <div className="text-[11px] text-muted-foreground mt-0.5 italic max-w-[280px] truncate">
                              {s.continuation}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3 text-[12.5px]">
                          <span className="inline-flex items-center gap-1.5">
                            <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', PROVIDER_DOT[s.provider] ?? 'bg-muted-foreground')} />
                            {s.provider}
                          </span>
                          <span className="text-muted-foreground"> · {s.model ?? '—'}</span>
                          {s.harnessVersion && (
                            <span className="text-muted-foreground"> · {s.harnessVersion}</span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={health.variant}>{health.label}</Badge>
                        </td>
                        <td className="px-4 py-3 text-[12.5px] whitespace-nowrap tabular-nums">
                          {formatDuration(s.startedAt, s.endedAt)}
                        </td>
                        <td className="px-4 py-3 text-[12.5px] tabular-nums">
                          {formatTokens(s.tokensUsed)}
                        </td>
                        <td className="px-4 py-3 text-[12.5px] tabular-nums">
                          {formatCost(s.costUsd)}
                        </td>
                        <td className="px-4 py-3">
                          {canResume(s) && <CopyHandoffButton text={s.continuation!} />}
                        </td>
                      </tr>
                      {match && (
                        <tr className="border-b border-border last:border-0 bg-muted/20">
                          <td colSpan={7} className="px-0 py-0">
                            <button
                              type="button"
                              onClick={() => navigate(`/sessions/${s.id}?q=${encodeURIComponent(debouncedSearch)}`)}
                              className="w-full text-left px-4 py-2.5 hover:bg-muted/40 transition-colors border-l-2 border-primary/50"
                            >
                              <div className="text-[10.5px] uppercase tracking-wide text-primary font-medium mb-1">
                                Found in session history — {match.matchCount} match{match.matchCount === 1 ? '' : 'es'}
                                {match.matchCount > match.matches.length && ` (showing ${match.matches.length})`}
                              </div>
                              <div className="space-y-0.5 max-w-[900px]">
                                {match.matches.map((m, i) => (
                                  <MatchSnippet key={i} match={m} query={debouncedSearch} />
                                ))}
                              </div>
                            </button>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}
