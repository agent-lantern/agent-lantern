import type { Session } from '@am/shared'

export type HealthLabel = 'Initializing' | 'Active' | 'Idle' | 'Blocked' | 'Timed out' | 'Closed'
export type HealthVariant = 'active' | 'idle' | 'muted' | 'crashed' | 'warning' | 'outline'

export interface Health {
  label: HealthLabel
  variant: HealthVariant
  /** @deprecated use variant + <Badge> */
  tagClass: string
  border: string
}

export function getHealth(session: Session & { lastEventAt?: number }): Health {
  const IDLE_THRESHOLD_MS = 60_000
  const since = Date.now() - (session.lastEventAt ?? session.startedAt)

  if (session.state === 'CLOSED' || session.state === 'COMPLETING') {
    return { label: 'Closed', variant: 'muted', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
  }
  if (session.state === 'CRASHED') {
    return { label: 'Timed out', variant: 'crashed', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
  }
  if (session.state === 'TIMED_OUT') {
    return { label: 'Timed out', variant: 'warning', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
  }
  if (session.state === 'INITIALIZING') {
    return { label: 'Initializing', variant: 'idle', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
  }
  if (session.state === 'IDLE') {
    return { label: 'Idle', variant: 'muted', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
  }
  if (since < IDLE_THRESHOLD_MS) {
    return { label: 'Active', variant: 'active', tagClass: 'tag-accent', border: 'var(--color-divider)' }
  }
  return { label: 'Idle', variant: 'idle', tagClass: 'tag-neutral', border: 'var(--color-divider)' }
}
