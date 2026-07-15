import type { WSMessage } from '@am/shared'

export interface WsClient {
  send(data: string): void
  readyState: 0 | 1 | 2 | 3
}

const clients = new Set<WsClient>()

export function registerClient(ws: WsClient) {
  clients.add(ws)
}

export function removeClient(ws: WsClient) {
  clients.delete(ws)
}

export function broadcast(msg: WSMessage) {
  const data = JSON.stringify(msg)
  for (const client of clients) {
    if (client.readyState === 1) {
      client.send(data)
    }
  }
}

export function clientCount() {
  return clients.size
}
