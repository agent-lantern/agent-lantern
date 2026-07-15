export type IssueSeverity = 'INFO' | 'WARNING' | 'CRITICAL'

export interface Issue {
  id: string
  sessionId: string
  taskId: string | null
  category: string
  severity: IssueSeverity
  detail: string
  suggested: string
  autoResolved: number
  resolvedAt: number | null
  resolvedBy: string | null
  detectedAt: number
}
