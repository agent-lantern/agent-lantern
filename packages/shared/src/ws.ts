import type { Session } from './session'
import type { Event } from './event'
import type { Issue } from './issue'
import type { Decision } from './decision'
import type { Story } from './story'
import type { Task } from './task'

export type WSMessage =
  | { type: 'session:created'; payload: Session }
  | { type: 'session:updated'; payload: Partial<Session> & { id: string } }
  | { type: 'session:closed'; payload: { id: string } }
  | { type: 'event:new'; payload: Event }
  | { type: 'issue:new'; payload: Issue }
  | { type: 'issue:resolved'; payload: { id: string } }
  | { type: 'decision:new'; payload: Decision }
  | { type: 'story:updated'; payload: Partial<Story> & { id: string } }
  | { type: 'task:updated'; payload: Partial<Task> & { id: string } }
  | { type: 'budget:alert'; payload: { storyId: string; pct: number } }
  | { type: 'context:stale'; payload: { id: string } }
  | { type: 'context:inject'; payload: { sessionId: string; blockIds: string[] } }
