import { useState, useEffect } from 'react'
import type { Session } from '@am/shared'
import { useWebSocket } from './useWebSocket'
import { api } from '../lib/api'

export type LiveSession = Session & {
  lastEventAt?: number
  lastTool?: string | null
}

export function useLiveSessions() {
  const [sessions, setSessions] = useState<Record<string, LiveSession>>({})

  // Initial load from REST
  useEffect(() => {
    api.sessions
      .list({ limit: 200 })
      .then(rows => {
        const map: Record<string, LiveSession> = {}
        for (const s of rows) {
          if (s.state !== 'CLOSED' && s.state !== 'CRASHED' && s.state !== 'TIMED_OUT') {
            map[s.id] = s
          }
        }
        setSessions(map)
      })
      .catch(() => {
        /* server may not be up yet */
      })
  }, [])

  // Real-time updates via WebSocket
  useWebSocket(msg => {
    if (msg.type === 'session:created') {
      setSessions(prev => ({ ...prev, [msg.payload.id]: msg.payload }))
    }

    if (msg.type === 'session:updated') {
      setSessions(prev => {
        if (!prev[msg.payload.id]) return prev
        return { ...prev, [msg.payload.id]: { ...prev[msg.payload.id], ...msg.payload } }
      })
    }

    if (msg.type === 'session:closed') {
      setSessions(prev => {
        const next = { ...prev }
        delete next[msg.payload.id]
        return next
      })
    }

    if (msg.type === 'event:new') {
      const { sessionId, ts, toolName } = msg.payload
      setSessions(prev => {
        if (!prev[sessionId]) return prev
        return {
          ...prev,
          [sessionId]: {
            ...prev[sessionId],
            lastEventAt: ts,
            lastTool: toolName ?? prev[sessionId].lastTool,
          },
        }
      })
    }
  })

  const all = Object.values(sessions)
  const active = all.filter(s => s.state === 'ACTIVE' || s.state === 'INITIALIZING')
  const idle = all.filter(s => s.state === 'IDLE')

  return { sessions, active, idle, all }
}
