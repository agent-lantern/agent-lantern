import { useLocation } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { toggleTheme, getTheme } from '../../lib/theme'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const ROUTE_LABELS: Record<string, string> = {
  overview:    'Overview',
  live:        'Live View',
  stories:     'Story Board',
  escalations: 'Escalations',
  sessions:    'Sessions',
  harness:     'Harness',
  graph:       'Graph View',
  pulse:       'Pulse',
  settings:    'Settings',
}

const HARNESS_SUB_LABELS: Record<string, string> = {
  connections: 'Connections',
  context:     'Context Library',
  decisions:   'Decision Log',
  skills:      'Skills',
}

// Label to show when the second URL segment is a resource ID (UUID)
const ID_SEGMENT_LABELS: Record<string, string> = {
  stories:  'Story',
  sessions: 'Session',
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function Topbar() {
  const { pathname } = useLocation()
  const [theme, setTheme] = useState(getTheme)

  useEffect(() => {
    const handler = (e: Event) => setTheme((e as CustomEvent).detail)
    window.addEventListener('theme-change', handler)
    return () => window.removeEventListener('theme-change', handler)
  }, [])

  const segments = pathname.split('/').filter(Boolean)
  const second = segments[1]
  const secondLabel = second
    ? (segments[0] === 'harness' ? HARNESS_SUB_LABELS[second] : undefined) ??
      (UUID_RE.test(second) ? (ID_SEGMENT_LABELS[segments[0]] ?? 'Detail') : second)
    : undefined

  const crumbs = [
    { label: 'Agent Lantern', isLast: segments.length === 0, hasSep: segments.length > 0 },
    ...(segments.length > 0 ? [{ label: ROUTE_LABELS[segments[0]] ?? segments[0], isLast: segments.length === 1, hasSep: segments.length > 1 }] : []),
    ...(segments.length > 1 ? [{ label: secondLabel!, isLast: true, hasSep: false }] : []),
  ]

  return (
    <div className="flex items-center gap-4 px-5 py-2.5 border-b border-border bg-background">
      {/* Breadcrumb */}
      <div className="flex items-center flex-wrap text-[13px] text-muted-foreground">
        {crumbs.map((cr, i) => (
          <span key={i} className="flex items-center">
            <span className={cr.isLast ? 'text-foreground' : 'text-muted-foreground'}>{cr.label}</span>
            {cr.hasSep && <span className="mx-1.5 text-muted-foreground/50">›</span>}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="ml-auto flex items-center gap-2.5">
        <Input
          className="w-56 h-8 text-[13px]"
          placeholder="Search decisions, sessions…"
          readOnly
        />
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full"
          onClick={toggleTheme}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
        </Button>
      </div>
    </div>
  )
}

function SunIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}
function MoonIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
    </svg>
  )
}
