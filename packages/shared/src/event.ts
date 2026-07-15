export type EventType =
  | 'pre_tool_use'
  | 'post_tool_use'
  | 'session:start'
  | 'session:end'
  | 'turn:end'
  | 'notification'
  | 'prompt_submit'
  | 'permission_request'
  | 'provider_specific'
  | 'context:inject'
  | 'decision:extracted'
  | 'issue:detected'

export interface Event {
  id: string
  sessionId: string
  type: EventType
  toolName: string | null
  payload: string
  inputTokens: number | null
  outputTokens: number | null
  ts: number
}
