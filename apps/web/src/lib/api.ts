import type {
  Session,
  Event,
  Issue,
  Story,
  Task,
  Decision,
  ContextBlock,
  DetectionRule,
  Skill,
  TranscriptEntry,
  TranscriptSearchResult,
} from '@am/shared'

export interface OverviewData {
  sessions: { active: number; idle: number; today: number }
  issues: {
    open: number
    critical: number
    preview: Array<{ id: string; detail: string; severity: string; category: string }>
  }
  stories: {
    active: number
    list: Array<{ id: string; name: string; costUsd: number; budgetUsd: number | null; pct: number; state: string }>
  }
  decisions: {
    today: number
    recent: Array<{ id: string; title: string; extractedAt: number }>
  }
  spend: {
    todayCostUsd: number
    todayTokens: number
    allTimeCostUsd: number
    allTimeTokens: number
  }
  events: { today: number }
  tokenTrend: Array<{ label: string; tokens: number }>
  providerBreakdown: Array<{ name: string; sessions: number; tokens: number; pct: number }>
  issueFrequency: Array<{ label: string; count: number; pct: number }>
  heatmap: Array<{ days: Array<{ count: number }> }>
  activeIdlePct: number
}

export interface ProviderReg {
  id: string
  providerId: string
  status: string
  registeredAt: number | null
  createdAt: number
}

export interface PulseBucket {
  label: string
  sessions: number
  tokens: number
  costUsd: number
  issues: number
  events: number
}

export interface PulseData {
  period: string
  periodLabel: string
  summary: PulseBucket
  buckets: PulseBucket[]
  issuesBySeverity: Record<string, number>
}

function networkError(e: unknown): Error {
  if (e instanceof Error && (e.name === 'TypeError' || e.message.includes('fetch'))) {
    return new Error('Server offline')
  }
  return e instanceof Error ? e : new Error(String(e))
}

async function get<T>(path: string): Promise<T> {
  let res: Response
  try {
    res = await fetch(path)
  } catch (e) {
    throw networkError(e)
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

async function post<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (e) {
    throw networkError(e)
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

async function patch<T>(path: string, body: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(path, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  } catch (e) {
    throw networkError(e)
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
  return res.json() as Promise<T>
}

async function del(path: string): Promise<void> {
  let res: Response
  try {
    res = await fetch(path, { method: 'DELETE' })
  } catch (e) {
    throw networkError(e)
  }
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`)
}

export const api = {
  status: () => get<{ ok: boolean; version: string }>('/api/status'),

  sessions: {
    list: (params?: { state?: string; provider?: string; limit?: number }) => {
      const q = new URLSearchParams()
      if (params?.state) q.set('state', params.state)
      if (params?.provider) q.set('provider', params.provider)
      if (params?.limit) q.set('limit', String(params.limit))
      const qs = q.toString()
      return get<Session[]>(`/api/sessions${qs ? `?${qs}` : ''}`)
    },
    get: (id: string) => get<Session>(`/api/sessions/${id}`),
    events: (id: string) => get<Event[]>(`/api/sessions/${id}/events`),
    transcript: (id: string) => get<TranscriptEntry[]>(`/api/sessions/${id}/transcript`),
    patch: (id: string, data: Record<string, unknown>) => patch(`/api/sessions/${id}`, data),
  },

  overview: () => get<OverviewData>('/api/overview'),

  stories: {
    list: () => get<Story[]>('/api/stories'),
    get: (id: string) => get<Story>(`/api/stories/${id}`),
    create: (data: { name: string; branch: string; budgetUsd?: number }) =>
      post<Story>('/api/stories', data),
    patch: (id: string, data: Record<string, unknown>) => patch(`/api/stories/${id}`, data),
    tasks: (id: string) => get<Task[]>(`/api/stories/${id}/tasks`),
    createTask: (
      id: string,
      data: { name: string; repo: string; branch: string; provider: string; model?: string },
    ) => post<Task>(`/api/stories/${id}/tasks`, data),
  },

  tasks: {
    patch: (id: string, data: Record<string, unknown>) => patch(`/api/tasks/${id}`, data),
    sessions: (id: string) => get<Session[]>(`/api/tasks/${id}/sessions`),
  },

  decisions: {
    list: (params?: { search?: string; storyId?: string; sessionId?: string; limit?: number }) => {
      const q = new URLSearchParams()
      if (params?.search) q.set('search', params.search)
      if (params?.storyId) q.set('storyId', params.storyId)
      if (params?.sessionId) q.set('sessionId', params.sessionId)
      if (params?.limit) q.set('limit', String(params.limit))
      const qs = q.toString()
      return get<Decision[]>(`/api/decisions${qs ? `?${qs}` : ''}`)
    },
    get: (id: string) => get<Decision>(`/api/decisions/${id}`),
    create: (data: {
      sessionId: string
      taskId: string
      storyId: string
      title: string
      rationale: string
      alternatives?: string[]
      confidence?: number
    }) => post<Decision>('/api/decisions', data),
    delete: (id: string) => del(`/api/decisions/${id}`),
  },

  contextBlocks: {
    list: (params?: { scope?: string; stale?: boolean }) => {
      const q = new URLSearchParams()
      if (params?.scope != null) q.set('scope', params.scope)
      if (params?.stale != null) q.set('stale', String(params.stale))
      const qs = q.toString()
      return get<ContextBlock[]>(`/api/context-blocks${qs ? `?${qs}` : ''}`)
    },
    get: (id: string) => get<ContextBlock>(`/api/context-blocks/${id}`),
    create: (data: {
      title: string
      body: string
      scope: string
      scopeRef?: string
      injectionMode?: string
      tags?: string[]
    }) => post<ContextBlock>('/api/context-blocks', data),
    patch: (id: string, data: Record<string, unknown>) =>
      post<{ ok: boolean }>(`/api/context-blocks/${id}`, data),
    delete: (id: string) => del(`/api/context-blocks/${id}`),
  },

  issues: {
    list: (params?: {
      sessionId?: string
      severity?: string
      resolved?: boolean
      limit?: number
    }) => {
      const q = new URLSearchParams()
      if (params?.sessionId) q.set('sessionId', params.sessionId)
      if (params?.severity) q.set('severity', params.severity)
      if (params?.resolved != null) q.set('resolved', String(params.resolved))
      if (params?.limit) q.set('limit', String(params.limit))
      const qs = q.toString()
      return get<Issue[]>(`/api/issues${qs ? `?${qs}` : ''}`)
    },
    resolve: (id: string) => patch(`/api/issues/${id}`, { resolvedBy: 'user' }),
  },

  pulse: {
    get: (period: 'day' | 'month' | 'year') => get<PulseData>(`/api/pulse?period=${period}`),
  },

  config: {
    getAll: () => get<Record<string, string>>('/api/config'),
    set: (key: string, value: unknown) => post('/api/config', { key, value: String(value) }),
  },

  detectionRules: {
    list: () => get<DetectionRule[]>('/api/detection-rules'),
    patch: (id: string, data: Record<string, unknown>) =>
      post<{ ok: boolean }>(`/api/detection-rules/${id}`, data),
  },

  skills: {
    list: () => get<Skill[]>('/api/skills'),
  },

  search: {
    transcripts: (q: string) => get<TranscriptSearchResult[]>(`/api/search/transcripts?q=${encodeURIComponent(q)}`),
  },

  providers: {
    list: () => get<ProviderReg[]>('/api/providers'),
    register: (id: string) => post<{ ok: boolean }>(`/api/providers/${id}/register`, {}),
    unregister: (id: string) => post<{ ok: boolean }>(`/api/providers/${id}/unregister`, {}),
  },
}
