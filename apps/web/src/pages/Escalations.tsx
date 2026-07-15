import { useNavigate } from 'react-router-dom'
import type { Issue } from '@am/shared'
import { useLiveIssues } from '../hooks/useLiveIssues'
import { api } from '../lib/api'
import { formatTime } from '../lib/format'
import { useState, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { cn } from '@/lib/utils'

const SEVERITY_ORDER = ['CRITICAL', 'WARNING', 'INFO'] as const

type BadgeVariant = 'crashed' | 'warning' | 'muted'
const SEVERITY_META: Record<string, { label: string; variant: BadgeVariant; borderClass: string }> = {
  CRITICAL: { label: 'Critical', variant: 'crashed',  borderClass: 'border-l-destructive' },
  WARNING:  { label: 'Warning',  variant: 'warning',  borderClass: 'border-l-amber-500' },
  INFO:     { label: 'Info',     variant: 'muted',    borderClass: 'border-l-muted-foreground/40' },
}

const CATEGORY_LABELS: Record<string, string> = {
  'rule:permission_request':  'Permission request',
  'rule:context_high':        'Context high',
  'rule:context_critical':    'Context critical',
  'rule:rate_limit_warning':  'Rate limit warning',
  'rule:rate_limit_critical': 'Rate limit critical',
}

function AlertIcon({ severity }: { severity: string }) {
  const cls = severity === 'CRITICAL' ? 'text-destructive' : severity === 'WARNING' ? 'text-amber-500' : 'text-muted-foreground'
  return (
    <svg className={cn('w-4 h-4 flex-shrink-0', cls)} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3 2 20h20L12 3z" />
      <line x1="12" y1="10" x2="12" y2="14" />
      <line x1="12" y1="17" x2="12" y2="17.01" />
    </svg>
  )
}

function IssueRow({ issue, onResolve }: { issue: Issue; onResolve: (id: string) => void }) {
  const navigate = useNavigate()
  const meta = SEVERITY_META[issue.severity] ?? SEVERITY_META.INFO
  const catLabel = CATEGORY_LABELS[issue.category] ?? issue.category

  return (
    <div className={cn('flex gap-3.5 items-start px-4 py-3.5 border-l-[3px] bg-card rounded-r-lg mb-2', meta.borderClass)}>
      <AlertIcon severity={issue.severity} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <Badge variant={meta.variant}>{meta.label}</Badge>
          <span className="text-xs text-muted-foreground">{catLabel}</span>
          <button
            className="text-[11px] text-muted-foreground ml-auto underline underline-offset-2 hover:text-foreground transition-colors"
            onClick={() => navigate(`/sessions/${issue.sessionId}`)}
          >
            Session ↗
          </button>
        </div>
        <div className="text-[13.5px] mb-1">{issue.detail}</div>
        <div className="text-xs text-muted-foreground italic">{issue.suggested}</div>
        <div className="text-[11px] text-muted-foreground mt-1.5">{formatTime(issue.detectedAt)}</div>
      </div>
      <Button variant="ghost" size="sm" className="flex-shrink-0 gap-1" onClick={() => onResolve(issue.id)}>
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
        Resolve
      </Button>
    </div>
  )
}

export function Escalations() {
  const { all, critical, warning, info } = useLiveIssues()
  const [resolving, setResolving] = useState<Set<string>>(new Set())

  const handleResolve = useCallback(async (id: string) => {
    setResolving(prev => new Set(prev).add(id))
    try {
      await api.issues.resolve(id)
    } catch {
      setResolving(prev => { const s = new Set(prev); s.delete(id); return s })
    }
  }, [])

  const groups = SEVERITY_ORDER
    .map(sev => ({ sev, items: sev === 'CRITICAL' ? critical : sev === 'WARNING' ? warning : info }))
    .filter(g => g.items.length > 0)

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Escalations</h2>
        {all.length > 0 && (
          <span className="text-xs text-muted-foreground">
            {critical.length > 0 && <span className="text-destructive mr-2">{critical.length} critical</span>}
            {warning.length} warning{warning.length !== 1 ? 's' : ''}
          </span>
        )}
      </div>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-6">
        Every session that needs a human, ranked by severity. Everything else is running fine.
      </p>

      {all.length === 0 ? (
        <div className="py-8 text-center">
          <div className="text-3xl mb-2">✓</div>
          <p className="text-sm text-muted-foreground">All clear — no open issues.</p>
        </div>
      ) : (
        groups.map(({ sev, items }) => (
          <div key={sev} className="mb-6">
            <div className="text-xs uppercase tracking-widest font-mono text-muted-foreground mb-2.5">
              {SEVERITY_META[sev].label} · {items.length}
            </div>
            {items.filter(i => !resolving.has(i.id)).map(issue => (
              <IssueRow key={issue.id} issue={issue} onResolve={handleResolve} />
            ))}
          </div>
        ))
      )}
    </div>
  )
}
