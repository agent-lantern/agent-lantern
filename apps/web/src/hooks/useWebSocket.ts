import { useEffect, useRef } from 'react'
import type { WSMessage } from '@am/shared'

// Singleton — one connection shared across the whole app
let socket: WebSocket | null = null
let reconnectTimer: number | null = null
const listeners = new Set<(msg: WSMessage) => void>()

function connect() {
  if (socket && socket.readyState <= WebSocket.OPEN) return
  socket = new WebSocket(`ws://${location.host}/ws`)

  socket.onmessage = e => {
    try {
      const msg = JSON.parse(e.data as string) as WSMessage
      listeners.forEach(fn => fn(msg))
    } catch {
      /* ignore malformed */
    }
  }

  socket.onclose = () => {
    socket = null
    if (reconnectTimer) clearTimeout(reconnectTimer)
    reconnectTimer = window.setTimeout(connect, 2000)
  }

  socket.onerror = () => {
    /* handled by onclose */
  }
}

export function useWebSocket(onMessage: (msg: WSMessage) => void) {
  const ref = useRef(onMessage)
  ref.current = onMessage

  useEffect(() => {
    connect()
    const handler = (msg: WSMessage) => ref.current(msg)
    listeners.add(handler)
    return () => {
      listeners.delete(handler)
    }
  }, [])
}
