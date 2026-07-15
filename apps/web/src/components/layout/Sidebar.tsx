import { NavLink, useNavigate, useLocation } from 'react-router-dom'
import { useState, useEffect, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

function getStoredName() { return localStorage.getItem('al_user_name') ?? '' }
function getStoredRole() { return localStorage.getItem('al_user_role') ?? '' }

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'AL'
}

interface NavLeaf { kind: 'leaf'; to: string; label: string; icon: ReactNode; viewKey: string }
interface NavGroup { kind: 'group'; label: string; icon: ReactNode; basePath: string; children: NavLeaf[] }
type NavEntry = NavLeaf | NavGroup

const leaf = (to: string, label: string, viewKey: string, icon: ReactNode): NavLeaf => ({ kind: 'leaf', to, label, viewKey, icon })

const NAV: NavEntry[] = [
  leaf('/overview',    'Overview',    'overview',    <HomeIcon />),
  leaf('/live',        'Live View',   'live',        <ActivityIcon />),
  leaf('/stories',     'Story Board', 'stories',     <GridIcon />),
  leaf('/escalations', 'Escalations', 'escalations', <AlertIcon />),
  leaf('/sessions',    'Sessions',    'sessions',    <SearchIcon />),
  {
    kind: 'group',
    label: 'Harness',
    icon: <HarnessIcon />,
    basePath: '/harness',
    children: [
      leaf('/harness/connections', 'Connections',     'harness-connections', <PlugIcon />),
      leaf('/harness/context',     'Context Library', 'harness-context',     <ContextIcon />),
      leaf('/harness/decisions',   'Decision Log',     'harness-decisions',   <DecisionIcon />),
      leaf('/harness/skills',      'Skills',            'harness-skills',      <SkillIcon />),
    ],
  },
  leaf('/graph', 'Graph View', 'graph', <GraphIcon />),
  leaf('/pulse', 'Pulse',      'pulse', <PulseIcon />),
]

interface SidebarProps { liveCount?: number; escalationCount?: number }

function NavLeafLink({ item, liveCount, escalationCount, indent }: {
  item: NavLeaf
  liveCount: number
  escalationCount: number
  indent?: boolean
}) {
  return (
    <NavLink
      to={item.to}
      className={({ isActive }) => cn(
        'flex items-center gap-2.5 px-3 py-2 rounded-md text-[13.5px] cursor-pointer transition-colors no-underline',
        indent && 'py-1.5 text-[13px]',
        isActive
          ? 'bg-primary/10 text-primary border border-primary/25'
          : 'text-foreground hover:bg-muted border border-transparent',
      )}
    >
      <span className="w-4 h-4 flex-none">{item.icon}</span>
      <span className="flex-1">{item.label}</span>
      {item.viewKey === 'live' && (
        <span className="text-[11px] text-muted-foreground">{liveCount}</span>
      )}
      {item.viewKey === 'escalations' && escalationCount > 0 && (
        <span className="text-[10.5px] font-semibold text-destructive bg-destructive/10 rounded-full px-1.5 py-px">
          {escalationCount}
        </span>
      )}
    </NavLink>
  )
}

function NavGroupItem({ group, liveCount, escalationCount }: {
  group: NavGroup
  liveCount: number
  escalationCount: number
}) {
  const { pathname } = useLocation()
  const isOnGroupRoute = pathname.startsWith(group.basePath)
  const [expanded, setExpanded] = useState(isOnGroupRoute)

  // Auto-open when navigation brings you into this section (e.g. a link from
  // another page straight to /harness/decisions) — but only on that transition,
  // so it doesn't fight a manual close while you're already inside the section.
  useEffect(() => {
    if (isOnGroupRoute) setExpanded(true)
  }, [isOnGroupRoute])

  return (
    <div>
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        className={cn(
          'flex items-center gap-2.5 px-3 py-2 rounded-md text-[13.5px] w-full text-left cursor-pointer transition-colors border border-transparent',
          isOnGroupRoute ? 'text-primary' : 'text-foreground hover:bg-muted',
        )}
      >
        <span className="w-4 h-4 flex-none">{group.icon}</span>
        <span className="flex-1">{group.label}</span>
        <span className={cn('w-3.5 h-3.5 flex-none transition-transform', expanded && 'rotate-90')}>
          <ChevronIcon />
        </span>
      </button>
      {expanded && (
        <div className="ml-4 pl-2 border-l border-border flex flex-col gap-0.5 mt-0.5 mb-1">
          {group.children.map(child => (
            <NavLeafLink key={child.to} item={child} liveCount={liveCount} escalationCount={escalationCount} indent />
          ))}
        </div>
      )}
    </div>
  )
}

export function Sidebar({ liveCount = 0, escalationCount = 0 }: SidebarProps) {
  const navigate = useNavigate()
  const [userName, setUserName] = useState(getStoredName)
  const [userRole, setUserRole] = useState(getStoredRole)

  useEffect(() => {
    function sync() { setUserName(getStoredName()); setUserRole(getStoredRole()) }
    window.addEventListener('storage', sync)
    window.addEventListener('al_profile_updated', sync)
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('al_profile_updated', sync) }
  }, [])

  return (
    <nav className="w-[238px] flex-shrink-0 border-r border-border bg-card flex flex-col">
      {/* Brand header */}
      <div className="px-4 pt-5 pb-3.5 border-b border-border">
        <div className="text-[10px] uppercase tracking-widest text-muted-foreground">Workspace</div>
        <div className="text-[20px] font-semibold tracking-tight mt-0.5">Agent Lantern</div>
        <div className="text-[11.5px] text-muted-foreground mt-0.5 truncate">Project</div>
      </div>

      {/* Navigation */}
      <div className="flex-1 overflow-y-auto px-2.5 py-3.5 flex flex-col gap-0.5">
        {NAV.map(item =>
          item.kind === 'group' ? (
            <NavGroupItem key={item.label} group={item} liveCount={liveCount} escalationCount={escalationCount} />
          ) : (
            <NavLeafLink key={item.to} item={item} liveCount={liveCount} escalationCount={escalationCount} />
          ),
        )}
      </div>

      {/* User footer */}
      <div
        onClick={() => navigate('/settings')}
        className="flex items-center gap-2.5 px-3.5 py-3 border-t border-border cursor-pointer hover:bg-muted/60 transition-colors"
      >
        <div className="w-8 h-8 rounded-full bg-primary/10 border border-primary/40 flex items-center justify-center text-[13px] font-semibold text-primary flex-shrink-0">
          {userName ? initials(userName) : 'AL'}
        </div>
        <div className="flex-1 min-w-0">
          <div className="text-[13px] truncate">{userName || 'Agent Lantern'}</div>
          <div className="text-[11px] text-muted-foreground truncate">{userRole || 'Admin'}</div>
        </div>
        <svg className="w-3.5 h-3.5 flex-shrink-0 text-muted-foreground" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="3" />
          <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
        </svg>
      </div>
    </nav>
  )
}

// ── Icons ─────────────────────────────────────────────────────────────────────

function Icon({ children }: { children: ReactNode }) {
  return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="w-full h-full">{children}</svg>
}

function HomeIcon()     { return <Icon><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></Icon> }
function ActivityIcon() { return <Icon><polyline points="2 14 8 14 11 6 15 20 18 10 22 10" /></Icon> }
function GridIcon()     { return <Icon><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></Icon> }
function AlertIcon()    { return <Icon><path d="M12 3 2 20h20L12 3z" /><line x1="12" y1="10" x2="12" y2="14" /><line x1="12" y1="17" x2="12" y2="17.01" /></Icon> }
function SearchIcon()   { return <Icon><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.5" y2="16.5" /></Icon> }
function HarnessIcon()  { return <Icon><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /><line x1="3" y1="12" x2="21" y2="12" /></Icon> }
function PlugIcon()     { return <Icon><path d="M9 2v6M15 2v6M6 8h12l-1 5a5 5 0 0 1-10 0z" /><path d="M12 17v5" /></Icon> }
function ChevronIcon()  { return <Icon><polyline points="9 18 15 12 9 6" /></Icon> }
function DecisionIcon() { return <Icon><circle cx="12" cy="12" r="9" /><polyline points="8 12.5 10.8 15.3 16 9.5" /></Icon> }
function ContextIcon()  { return <Icon><line x1="4" y1="21" x2="4" y2="8" /><line x1="10" y1="21" x2="10" y2="4" /><line x1="16" y1="21" x2="16" y2="6" /><line x1="21" y1="21" x2="3" y2="21" /></Icon> }
function SkillIcon()    { return <Icon><path d="M12 2l2.9 6 6.6.7-5 4.5 1.4 6.5L12 16.8 6.1 19.7l1.4-6.5-5-4.5 6.6-.7z" /></Icon> }
function GraphIcon()    { return <Icon><circle cx="12" cy="5" r="2.5" /><circle cx="5" cy="19" r="2.5" /><circle cx="19" cy="19" r="2.5" /><line x1="12" y1="7.5" x2="6.3" y2="17" /><line x1="12" y1="7.5" x2="17.7" y2="17" /><line x1="7.5" y1="19" x2="16.5" y2="19" /></Icon> }
function PulseIcon()    { return <Icon><path d="M4 4h13l3 3v13H4z" /><line x1="8" y1="9" x2="15" y2="9" /><line x1="8" y1="13" x2="16" y2="13" /><line x1="8" y1="17" x2="13" y2="17" /></Icon> }
