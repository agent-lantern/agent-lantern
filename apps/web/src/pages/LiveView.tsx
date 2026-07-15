import { useNavigate } from 'react-router-dom'
import { useLiveSessions, type LiveSession } from '../hooks/useLiveSessions'
import { getHealth } from '../lib/health'
import { formatDuration, formatTokens, formatCost } from '../lib/format'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

function FileIcon() {
  return (
    <svg className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  )
}

function SessionCard({ session }: { session: LiveSession }) {
  const navigate = useNavigate()
  const health = getHealth(session)
  const displayName = session.repo ?? session.cwd?.split(/[/\\]/).filter(Boolean).pop() ?? session.id.slice(0, 8)
  const fileActivity = session.lastTool ?? session.cwd ?? '—'

  return (
    <Card
      onClick={() => navigate(`/sessions/${session.id}`)}
      className={cn('p-4 cursor-pointer hover:bg-muted/50 transition-colors', health.variant === 'active' && 'border-primary/40')}
    >
      <CardContent className="p-0 flex flex-col gap-2">
        {/* Top row */}
        <div className="flex items-center justify-between">
          <span className="text-xs uppercase tracking-wider font-medium text-muted-foreground truncate">
            {session.branch ?? displayName}
          </span>
          <Badge variant={health.variant}>{health.label}</Badge>
        </div>

        {/* Name */}
        <div className="text-base font-semibold leading-snug">{displayName}</div>

        {/* Provider / model */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Badge variant="secondary">{session.provider}</Badge>
          <span>{session.model ?? '—'}</span>
          {session.harnessVersion && <span>{session.harnessVersion}</span>}
        </div>

        {/* Last file activity */}
        <div className="flex items-center gap-1.5 text-[12.5px] text-muted-foreground">
          <FileIcon />
          <span className="truncate">{fileActivity}</span>
        </div>

        {/* Footer stats */}
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-border">
          <span>{formatDuration(session.startedAt)} · {formatTokens(session.tokensUsed)} tok</span>
          <span className="text-primary tabular-nums">{formatCost(session.costUsd)}</span>
        </div>
      </CardContent>
    </Card>
  )
}

export function LiveView() {
  const { active, idle } = useLiveSessions()
  const all = [...active, ...idle]

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Live View</h2>
        <div className="text-xs text-muted-foreground">
          {active.length} sessions running · {idle.length} idle
        </div>
      </div>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-6">
        Every agent session across the project, right now. Click a session to open its timeline.
      </p>

      {all.length === 0 ? (
        <p className="text-sm text-muted-foreground">No active sessions.</p>
      ) : (
        <div className="grid gap-3.5" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))' }}>
          {all.map(s => <SessionCard key={s.id} session={s} />)}
        </div>
      )}
    </div>
  )
}
