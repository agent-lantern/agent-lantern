import { useState, useEffect } from 'react'

export type ServerStatus = 'online' | 'offline' | 'unknown'

export function useServerStatus(intervalMs = 5000): ServerStatus {
  const [status, setStatus] = useState<ServerStatus>('unknown')

  useEffect(() => {
    let cancelled = false

    async function check() {
      try {
        const res = await fetch('/health', { signal: AbortSignal.timeout(3000) })
        if (!cancelled) setStatus(res.ok ? 'online' : 'offline')
      } catch {
        if (!cancelled) setStatus('offline')
      }
    }

    check()
    const timer = setInterval(check, intervalMs)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [intervalMs])

  return status
}
