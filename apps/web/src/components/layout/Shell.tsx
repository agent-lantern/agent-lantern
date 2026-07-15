import { Outlet } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { getTheme } from '../../lib/theme'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { Toaster } from '@/components/ui/sonner'
import { useLiveSessions } from '../../hooks/useLiveSessions'
import { useLiveIssues } from '../../hooks/useLiveIssues'
import { useServerStatus } from '../../hooks/useServerStatus'

export function Shell() {
  const [theme, setTheme] = useState(getTheme)
  const { active } = useLiveSessions()
  const { critical, warning } = useLiveIssues()
  const serverStatus = useServerStatus()

  useEffect(() => {
    const handler = (e: Event) => setTheme((e as CustomEvent).detail)
    window.addEventListener('theme-change', handler)
    return () => window.removeEventListener('theme-change', handler)
  }, [])

  return (
    <div data-theme={theme} className="flex h-screen w-screen overflow-hidden bg-background text-foreground">
      <Sidebar liveCount={active.length} escalationCount={critical.length + warning.length} />
      <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
        <Topbar />
        {serverStatus === 'offline' && (
          <div className="bg-primary text-primary-foreground py-1.5 px-5 text-[13px] text-center tracking-[0.01em]">
            Server offline — run <code className="font-mono">agent-lantern start</code> or <code className="font-mono">pnpm dev</code>
          </div>
        )}
        <main className="flex-1 overflow-auto px-8 py-7 pb-16">
          <Outlet />
        </main>
      </div>
      <Toaster />
    </div>
  )
}
