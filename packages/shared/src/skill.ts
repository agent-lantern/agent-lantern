export type SkillScope = 'user' | 'plugin'

export interface Skill {
  id: string
  provider: string
  name: string
  description: string
  scope: SkillScope
  pluginName: string | null
  sourcePath: string
  usedCount: number
}
