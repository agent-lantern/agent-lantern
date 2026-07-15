import type { IssueSeverity } from './issue'

export interface DetectionRule {
  id: string
  name: string
  description: string
  enabled: number
  builtIn: number
  conditions: string
  conditionLogic: string
  severity: IssueSeverity
  autoEscalate: number
  escalateAfter: number
  escalateTo: IssueSeverity
  autoResolveOn: string | null
  detailTemplate: string
  suggested: string
  dedupWindowMs: number
  tags: string
  createdAt: number
  updatedAt: number
}
