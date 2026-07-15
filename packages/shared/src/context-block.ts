export type ContextScope = 'global' | 'project' | 'repo'
export type ContextInjectionMode = 'always' | 'on_demand'

export interface ContextBlock {
  id: string
  title: string
  body: string
  scope: ContextScope
  scopeRef: string | null
  injectionMode: ContextInjectionMode
  version: number
  stale: boolean
  tags: string
  injectedCount: number
  createdAt: number
  updatedAt: number
}
