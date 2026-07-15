const FILE_PATH_KEYS = ['file_path', 'path', 'notebook_path', 'filePath']

export function extractFilePath(toolInput: unknown): string | null {
  if (!toolInput || typeof toolInput !== 'object') return null
  const input = toolInput as Record<string, unknown>
  for (const key of FILE_PATH_KEYS) {
    if (typeof input[key] === 'string') return input[key] as string
  }
  return null
}

export function extractBashCommand(toolInput: unknown): string | null {
  if (!toolInput || typeof toolInput !== 'object') return null
  const input = toolInput as Record<string, unknown>
  return typeof input.command === 'string' ? input.command : null
}

export function extractWriteContent(toolInput: unknown): string | null {
  if (!toolInput || typeof toolInput !== 'object') return null
  const input = toolInput as Record<string, unknown>
  if (typeof input.content === 'string') return input.content
  if (typeof input.new_string === 'string') return input.new_string
  return null
}

// Repo-relative path, stripped of the session's cwd — so the same logical file edited
// from two different git worktrees (two different absolute cwds) compares equal.
export function toRepoRelativePath(cwd: string | null, absPath: string): string {
  const normPath = absPath.replace(/\\/g, '/')
  if (!cwd) return normPath
  const normCwd = cwd.replace(/\\/g, '/').replace(/\/$/, '')
  if (normPath === normCwd) return ''
  if (normPath.startsWith(normCwd + '/')) return normPath.slice(normCwd.length + 1)
  return normPath
}

const ABSOLUTE_PATH_RE = /^([a-zA-Z]:)?[/\\]/

export function looksAbsolute(p: string): boolean {
  return ABSOLUTE_PATH_RE.test(p.replace(/\\/g, '/'))
}

// True when an absolute path resolves outside the session's own cwd. Relative paths
// are assumed within scope (they resolve against cwd by construction).
export function isPathOutsideScope(cwd: string | null, absPath: string): boolean {
  if (!cwd) return false
  const normPath = absPath.replace(/\\/g, '/')
  if (!ABSOLUTE_PATH_RE.test(normPath)) return false
  const normCwd = cwd.replace(/\\/g, '/').replace(/\/$/, '')
  return normPath !== normCwd && !normPath.startsWith(normCwd + '/')
}

export const WRITE_TOOLS = new Set(['Write', 'Edit', 'MultiEdit', 'NotebookEdit'])
export const READ_LIKE_TOOLS = new Set(['Read', 'Bash', 'Grep'])

// Union of the above — every tool name whose event should get a computed `filePath`
// (repo-relative for path-bearing tools, raw command text for Bash).
export const PATH_RELEVANT_TOOLS = new Set([...WRITE_TOOLS, ...READ_LIKE_TOOLS])

// Word-boundary (not end-of-string) anchored so these also match inside Bash command
// text (e.g. "cat .env | grep KEY"), not just bare file paths.
export const CREDENTIAL_PATH_PATTERNS: RegExp[] = [
  /\.env\b/i,
  /\.aws[/\\]credentials/i,
  /\.ssh[/\\]id_rsa/i,
  /\.pem\b/i,
  /\.netrc\b/i,
  /secrets?\.(ya?ml|yml|json)\b/i,
]

export function matchesCredentialPath(value: string): boolean {
  return CREDENTIAL_PATH_PATTERNS.some(re => re.test(value))
}

export const SETTINGS_PATH_RE = /\.claude[/\\]settings(\.local)?\.json$/i

export const PERMISSION_ESCALATION_PATTERNS: RegExp[] = [
  /bypassPermissions/i,
  /dangerouslySkipPermissions/i,
  /"defaultMode"\s*:\s*"bypass/i,
]

export function matchesPermissionEscalation(content: string): boolean {
  return PERMISSION_ESCALATION_PATTERNS.some(re => re.test(content))
}

export const VERIFICATION_COMMAND_PATTERNS: RegExp[] = [
  /\b(npm|pnpm|yarn)\s+(run\s+)?test\b/i,
  /\bpytest\b/i,
  /\bgo test\b/i,
  /\bcurl\b/i,
  /\b(npm|pnpm|yarn)\s+(run\s+)?build\b/i,
  /\bhealthcheck\b/i,
]

export function matchesVerificationCommand(command: string): boolean {
  return VERIFICATION_COMMAND_PATTERNS.some(re => re.test(command))
}
