import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import type { Skill } from '@am/shared'
import { api } from '../lib/api'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

function SkillCard({ skill }: { skill: Skill }) {
  return (
    <Card className="px-4 py-3.5 mb-2.5">
      <CardContent className="p-0">
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          <span className="text-[13.5px] font-semibold flex-1 min-w-0">{skill.name}</span>
          <Badge variant="secondary">{skill.provider}</Badge>
          <Badge variant="outline">
            {skill.scope === 'plugin' ? `Plugin: ${skill.pluginName}` : 'User-installed'}
          </Badge>
          <Badge variant={skill.usedCount === 0 ? 'outline' : 'active'}>
            {skill.usedCount === 0 ? 'Unused — safe to remove' : `Used ${skill.usedCount}×`}
          </Badge>
        </div>

        {skill.description && (
          <div className="text-[12.5px] text-muted-foreground leading-relaxed mb-2">
            {skill.description}
          </div>
        )}

        <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
          <svg className="w-3 h-3 flex-shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          <code className="font-mono">{skill.sourcePath}</code>
        </div>
      </CardContent>
    </Card>
  )
}

export function Skills() {
  const [scopeFilter, setScopeFilter] = useState<string>('all')
  const { data: skills = [], isLoading, error } = useQuery<Skill[]>({
    queryKey: ['skills'],
    queryFn: () => api.skills.list(),
  })

  const filtered = scopeFilter !== 'all' ? skills.filter(s => s.scope === scopeFilter) : skills

  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight mb-1">Skills</h2>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        Agent Skills installed on this machine, scanned live from each harness's config directory — what's available, not just what ran. Cross-referenced against session history so an unused skill is easy to spot.
      </p>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Select value={scopeFilter} onValueChange={setScopeFilter}>
          <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All scopes</SelectItem>
            <SelectItem value="user">User-installed</SelectItem>
            <SelectItem value="plugin">Plugin</SelectItem>
          </SelectContent>
        </Select>
        <span className="text-xs text-muted-foreground ml-auto">
          {filtered.length} skill{filtered.length !== 1 ? 's' : ''}
        </span>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : error ? (
        <p className="text-sm text-muted-foreground">Server offline.</p>
      ) : filtered.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No Skills found. Skills are picked up from each harness's own config directory (e.g. ~/.claude/skills) — install one there and it will show up here.
        </p>
      ) : (
        <div>{filtered.map(skill => <SkillCard key={skill.id} skill={skill} />)}</div>
      )}
    </div>
  )
}
