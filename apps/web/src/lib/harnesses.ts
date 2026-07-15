export interface HarnessMeta {
  id: string
  name: string
  description: string
  hooksFile: string
  platform?: string
}

export const HARNESS_META: HarnessMeta[] = [
  {
    id: 'claude-code',
    name: 'Claude Code',
    description:
      "Anthropic's official CLI agent. Hooks written to ~/.claude/settings.json automatically on server start.",
    hooksFile: '~/.claude/settings.json',
  },
  {
    id: 'gemini',
    name: 'Gemini CLI',
    description: 'Google Gemini CLI agent. Run `gemini hooks migrate` after registering here.',
    hooksFile: '~/.gemini/settings.json',
  },
  {
    id: 'codex',
    name: 'Codex CLI',
    description: 'OpenAI Codex CLI agent. Windows only.',
    hooksFile: '~/.codex/hooks.json',
    platform: 'Windows',
  },
]
