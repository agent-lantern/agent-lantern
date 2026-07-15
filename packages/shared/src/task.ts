export type TaskState = 'PENDING' | 'ACTIVE' | 'PAUSED' | 'BLOCKED' | 'DONE' | 'ABANDONED'

export interface Task {
  id: string
  storyId: string
  name: string
  repo: string
  branch: string
  provider: string
  model: string | null
  state: TaskState
  // 1 until a human (PATCH) or the rename_task MCP tool sets a real name, then 0.
  autoNamed: number
  createdAt: number
  updatedAt: number
  // Present only on endpoints that compute it (story task list): true if this
  // task was ever marked DONE and later moved to another state — the clearest
  // signal today that execution diverged from the plan.
  reopened?: boolean
}
