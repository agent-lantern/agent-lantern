export type StoryState =
  'DETECTED' | 'ACTIVE' | 'PAUSED' | 'STALE' | 'REVIEW' | 'DONE' | 'ABANDONED'

export interface Story {
  id: string
  name: string
  branch: string
  state: StoryState
  // 1 until a human (PATCH) or the rename_story MCP tool sets a real name, then 0.
  autoNamed: number
  tokensUsed: number
  costUsd: number
  budgetUsd: number | null
  createdAt: number
  updatedAt: number
}
