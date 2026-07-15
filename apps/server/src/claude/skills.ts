import fs from 'fs'
import path from 'path'
import os from 'os'

export interface ScannedSkill {
  id: string
  provider: 'claude-code'
  name: string
  description: string
  scope: 'user' | 'plugin'
  pluginName: string | null
  sourcePath: string
}

// SKILL.md frontmatter is flat `key: value` pairs between `---` fences — no
// nested structures in practice, so a full YAML parser is unnecessary here.
function parseFrontmatter(raw: string): Record<string, string> {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/)
  if (!match) return {}
  const fields: Record<string, string> = {}
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(':')
    if (idx === -1) continue
    const key = line.slice(0, idx).trim()
    const value = line
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, '')
    if (key) fields[key] = value
  }
  return fields
}

function scanSkillsDir(
  dir: string,
  scope: 'user' | 'plugin',
  pluginName: string | null,
): ScannedSkill[] {
  if (!fs.existsSync(dir)) return []
  const out: ScannedSkill[] = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const skillPath = path.join(dir, entry.name, 'SKILL.md')
    if (!fs.existsSync(skillPath)) continue
    try {
      const raw = fs.readFileSync(skillPath, 'utf8')
      const fm = parseFrontmatter(raw)
      out.push({
        id: `claude-code:${scope}:${pluginName ?? ''}:${entry.name}`,
        provider: 'claude-code',
        name: fm.name ?? entry.name,
        description: fm.description ?? '',
        scope,
        pluginName,
        sourcePath: skillPath,
      })
    } catch {
      /* unreadable SKILL.md, skip it */
    }
  }
  return out
}

// Installed Skills, scanned live off disk — not runtime usage. Only Claude Code
// has an Agent Skills filesystem convention (~/.claude/skills) today; Codex and
// Gemini CLI have no equivalent as of this writing, so they're absent here
// rather than faked.
export function scanInstalledSkills(): ScannedSkill[] {
  const claudeDir = path.join(os.homedir(), '.claude')
  const results = scanSkillsDir(path.join(claudeDir, 'skills'), 'user', null)

  const installedPluginsPath = path.join(claudeDir, 'plugins', 'installed_plugins.json')
  if (fs.existsSync(installedPluginsPath)) {
    try {
      const installed = JSON.parse(fs.readFileSync(installedPluginsPath, 'utf8')) as {
        plugins?: Record<string, Array<{ installPath: string }>>
      }
      for (const [pluginName, entries] of Object.entries(installed.plugins ?? {})) {
        const entry = entries[0]
        if (!entry) continue
        results.push(
          ...scanSkillsDir(path.join(entry.installPath, 'skills'), 'plugin', pluginName),
        )
      }
    } catch {
      /* malformed installed_plugins.json, skip plugin skills */
    }
  }

  return results
}
