export interface Decision {
  id: string
  sessionId: string
  taskId: string
  storyId: string
  title: string
  rationale: string
  alternatives: string
  confidence: number
  source: string
  extractedAt: number
}
