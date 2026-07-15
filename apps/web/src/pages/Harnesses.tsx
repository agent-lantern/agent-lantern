import { useCallback, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ProviderReg } from '../lib/api'
import { api } from '../lib/api'
import { HARNESS_META } from '../lib/harnesses'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { cn } from '@/lib/utils'

function CheckIcon() {
  return (
    <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="20 6 9 17 4 12" />
    </svg>
  )
}

export function Harnesses() {
  const queryClient = useQueryClient()
  const { data: regs = [] } = useQuery<ProviderReg[]>({
    queryKey: ['providers'],
    queryFn: () => api.providers.list(),
  })
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const statusOf = (id: string) => regs.find(r => r.providerId === id)?.status ?? 'inactive'

  const toggle = useCallback(async (id: string) => {
    setBusy(prev => new Set(prev).add(id))
    setError(null)
    try {
      const active = statusOf(id) === 'active'
      if (active) await api.providers.unregister(id)
      else await api.providers.register(id)
      await queryClient.invalidateQueries({ queryKey: ['providers'] })
    } catch (e) {
      setError(`Failed to update ${id}: ${String(e)}`)
    } finally {
      setBusy(prev => { const s = new Set(prev); s.delete(id); return s })
    }
  }, [regs, queryClient])

  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight mb-1">Connections</h2>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        The coding-agent CLIs Agent Lantern instruments. Connect one to start receiving its sessions, telemetry and decisions here.
      </p>

      <div className="flex flex-col gap-3.5 max-w-[680px]">
        {error && (
          <div className="text-[12.5px] text-destructive px-3 py-2 bg-destructive/10 rounded-lg">
            {error}
          </div>
        )}
        {HARNESS_META.map(meta => {
          const status = statusOf(meta.id)
          const active = status === 'active'
          const loading = busy.has(meta.id)

          return (
            <Card key={meta.id} className="flex items-start gap-4 px-4 py-4">
              <CardContent className="p-0 flex-1 min-w-0">
                <div className="flex items-center gap-2.5 mb-1">
                  <span className="text-[15px] font-semibold">{meta.name}</span>
                  {meta.platform && <Badge variant="outline" className="text-[10px]">{meta.platform} only</Badge>}
                  <Badge variant={active ? 'active' : 'muted'} className="ml-auto">{active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <p className="text-[12.5px] text-muted-foreground mb-2">{meta.description}</p>
                <div className="flex items-center gap-1.5 text-[11.5px] text-muted-foreground">
                  <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                  </svg>
                  <code className="font-mono">{meta.hooksFile}</code>
                </div>
                {active && (
                  <div className="flex items-center gap-1.5 text-[11.5px] text-emerald-600 dark:text-emerald-400 mt-1.5">
                    <CheckIcon /> Hooks registered
                  </div>
                )}
              </CardContent>
              <Button
                variant={active ? 'outline' : 'default'}
                size="sm"
                className="flex-shrink-0"
                disabled={loading}
                onClick={() => toggle(meta.id)}
              >
                {loading ? '…' : active ? 'Unregister' : 'Register'}
              </Button>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
