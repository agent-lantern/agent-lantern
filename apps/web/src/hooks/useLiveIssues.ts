import { useState, useEffect } from 'react'
import type { Issue } from '@am/shared'
import { useWebSocket } from './useWebSocket'
import { api } from '../lib/api'

export function useLiveIssues() {
  const [issues, setIssues] = useState<Record<string, Issue>>({})

  // Initial load: open issues only
  useEffect(() => {
    api.issues
      .list({ resolved: false, limit: 200 })
      .then(rows => {
        const map: Record<string, Issue> = {}
        for (const i of rows) map[i.id] = i
        setIssues(map)
      })
      .catch(() => {})
  }, [])

  useWebSocket(msg => {
    if (msg.type === 'issue:new') {
      setIssues(prev => ({ ...prev, [msg.payload.id]: msg.payload }))
    }
    if (msg.type === 'issue:resolved') {
      setIssues(prev => {
        const next = { ...prev }
        delete next[msg.payload.id]
        return next
      })
    }
  })

  const all = Object.values(issues)
  const critical = all.filter(i => i.severity === 'CRITICAL')
  const warning = all.filter(i => i.severity === 'WARNING')
  const info = all.filter(i => i.severity === 'INFO')

  return { all, critical, warning, info }
}
