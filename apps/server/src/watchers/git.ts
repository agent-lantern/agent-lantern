import { execSync } from 'child_process'

export function getBranchFromCwd(cwd: string | null): string | null {
  if (!cwd) return null
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', {
      cwd,
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim()
  } catch {
    return null
  }
}

export function getRepoName(cwd: string | null): string | null {
  if (!cwd) return null
  try {
    const remote = execSync('git remote get-url origin', {
      cwd,
      encoding: 'utf8',
      timeout: 2000,
      stdio: ['pipe', 'pipe', 'ignore'],
    }).trim()
    return (
      remote
        .split('/')
        .pop()
        ?.replace(/\.git$/, '') ?? null
    )
  } catch {
    return cwd.split(/[/\\]/).filter(Boolean).pop() ?? null
  }
}
