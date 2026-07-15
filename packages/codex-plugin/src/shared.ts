import http from 'http'
import fs from 'fs'
import path from 'path'
import os from 'os'

const PORT_FILE = path.join(os.homedir(), '.agent-lantern', 'port')
const DEFAULT_PORT = 7842

export function getPort(): number {
  try {
    return Number(fs.readFileSync(PORT_FILE, 'utf8').trim())
  } catch {
    return DEFAULT_PORT
  }
}

export function readStdin(): Promise<string> {
  return new Promise(resolve => {
    let data = ''
    process.stdin.setEncoding('utf8')
    process.stdin.on('data', chunk => {
      data += chunk
    })
    process.stdin.on('end', () => resolve(data))
    if (!process.stdin.readable) resolve('')
  })
}

export function safePost(urlPath: string, body: unknown): Promise<void> {
  return new Promise(resolve => {
    const json = JSON.stringify(body)
    const port = getPort()
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port,
        path: urlPath,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(json),
        },
        timeout: 3000,
      },
      () => resolve(),
    )
    req.on('error', () => resolve())
    req.on('timeout', () => {
      req.destroy()
      resolve()
    })
    req.write(json)
    req.end()
  })
}

export function parseStdinJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T
  } catch {
    return null
  }
}

export interface CodexHookPayload {
  session_id: string
  hook_event_name: string
  tool_name?: string
  tool_input?: unknown
  tool_use_id?: string
  last_assistant_message?: string
  model?: string
  cwd?: string
}
