export type SessionState =
  'INITIALIZING' | 'ACTIVE' | 'IDLE' | 'COMPLETING' | 'CRASHED' | 'TIMED_OUT' | 'CLOSED'

export type Provider = 'claude-code' | 'gemini' | 'codex'

export interface Session {
  id: string
  taskId: string | null
  provider: Provider
  model: string | null
  harnessVersion: string | null
  state: SessionState
  cwd: string | null
  branch: string | null
  repo: string | null
  pid: number | null
  tokensUsed: number
  costUsd: number
  startedAt: number
  endedAt: number | null
  handoffBrief: string | null
  continuation: string | null
  transcriptPath: string | null
}
