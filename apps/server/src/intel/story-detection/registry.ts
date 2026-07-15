import { getConfig } from '../../db/config.js'

type SessionHint = { branch: string | null; cwd: string | null; repo: string | null }
type StoryKeyFn = (s: SessionHint) => string | null

const strategies: Record<string, StoryKeyFn> = {
  branch: (s) => {
    if (!s.branch) return null
    const ignore = getConfig<string[]>('story_branch_ignore', ['main', 'master', 'develop', 'HEAD'])
    if (ignore.includes(s.branch)) return null
    return s.branch
  },

  directory: (s) => {
    if (!s.cwd) return null
    const parts = s.cwd.replace(/\\/g, '/').split('/').filter(Boolean)
    return parts.length >= 2 ? parts[parts.length - 2] : null
  },

  manual: () => null,
}

export function detectStoryKey(s: SessionHint): string | null {
  const strategy = getConfig<string>('story_detection_strategy', 'branch')
  const key = strategies[strategy]?.(s) ?? null
  if (key) return key

  // The configured strategy couldn't produce a key — most commonly `branch` in a
  // working directory that isn't a git repo (or is in detached HEAD, or before the
  // first commit), where `git rev-parse` fails and every session's branch is null.
  // Without this fallback those sessions never get a story/task at all — not "grouped
  // wrong", just silently dropped. `manual` is explicitly opt-out of auto-detection,
  // so it's excluded here.
  if (strategy === 'manual') return null
  return s.repo || null
}
