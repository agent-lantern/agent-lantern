import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import type { ContextBlock } from '@am/shared'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent } from '@/components/ui/Card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

const SCOPE_OPTIONS = ['global', 'project', 'repo'] as const

type ScopeBadge = 'active' | 'muted' | 'outline'
function scopeVariant(scope: string): ScopeBadge {
  if (scope === 'global') return 'active'
  if (scope === 'project') return 'muted'
  return 'outline'
}

function parseTags(raw: string): string[] {
  try { const p = JSON.parse(raw); return Array.isArray(p) ? p : [] }
  catch { return [] }
}

interface BlockFormValues {
  title: string; body: string; scope: string; scopeRef: string; injectionMode: string; tags: string
}

const emptyForm: BlockFormValues = { title: '', body: '', scope: 'global', scopeRef: '', injectionMode: 'always', tags: '' }

function BlockForm({ initial, onSave, onCancel, saving }: { initial: BlockFormValues; onSave: (v: BlockFormValues) => void; onCancel: () => void; saving: boolean }) {
  const [form, setForm] = useState<BlockFormValues>(initial)
  function set(field: keyof BlockFormValues, value: string) { setForm(f => ({ ...f, [field]: value })) }

  return (
    <Card className="mb-2.5">
      <CardContent className="pt-4 pb-4 flex flex-col gap-3">
        <div className="space-y-1.5">
          <Label>Title</Label>
          <Input placeholder="Block title" value={form.title} onChange={e => set('title', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label>Scope</Label>
          <Select value={form.scope} onValueChange={v => set('scope', v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{SCOPE_OPTIONS.map(s => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Injection</Label>
          <Select value={form.injectionMode} onValueChange={v => set('injectionMode', v)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="always">Always — inject at session start</SelectItem>
              <SelectItem value="on_demand">On demand — only if the agent asks for it</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {form.scope !== 'global' && (
          <div className="space-y-1.5">
            <Label>Scope reference</Label>
            <Input placeholder="e.g. repo name" value={form.scopeRef} onChange={e => set('scopeRef', e.target.value)} />
          </div>
        )}
        <div className="space-y-1.5">
          <Label>Body</Label>
          <Textarea rows={6} placeholder="Context content…" value={form.body} onChange={e => set('body', e.target.value)} className="resize-y text-[13px]" />
        </div>
        <div className="space-y-1.5">
          <Label>Tags (comma-separated)</Label>
          <Input placeholder="e.g. auth, backend" value={form.tags} onChange={e => set('tags', e.target.value)} />
        </div>
        <div className="flex gap-2">
          <Button disabled={saving || !form.title.trim() || !form.body.trim()} onClick={() => onSave(form)}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        </div>
      </CardContent>
    </Card>
  )
}

function BlockCard({ block, onUpdated, onDeleted }: { block: ContextBlock; onUpdated: (b: ContextBlock) => void; onDeleted: (id: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [saving, setSaving] = useState(false)

  const isStale = !!block.stale
  const tags = parseTags(block.tags)
  const preview = block.body.length > 120 ? block.body.slice(0, 120) + '…' : block.body

  async function handleSave(form: BlockFormValues) {
    setSaving(true)
    try {
      const tagsArr = form.tags.split(',').map(t => t.trim()).filter(Boolean)
      await api.contextBlocks.patch(block.id, { title: form.title, body: form.body, scope: form.scope, scopeRef: form.scopeRef || null, injectionMode: form.injectionMode, tags: JSON.stringify(tagsArr) })
      onUpdated({ ...block, title: form.title, body: form.body, scope: form.scope as ContextBlock['scope'], scopeRef: form.scopeRef || null, injectionMode: form.injectionMode as ContextBlock['injectionMode'], tags: JSON.stringify(tagsArr), version: block.version + 1, updatedAt: Date.now() })
      setEditing(false)
    } finally { setSaving(false) }
  }

  async function handleDelete() {
    if (!confirm(`Delete "${block.title}"?`)) return
    await api.contextBlocks.delete(block.id)
    onDeleted(block.id)
  }

  async function handleToggleStale() {
    const newStale = isStale ? 0 : 1
    await api.contextBlocks.patch(block.id, { stale: newStale })
    onUpdated({ ...block, stale: newStale as unknown as boolean, version: block.version + 1, updatedAt: Date.now() })
  }

  if (editing) {
    return (
      <BlockForm
        initial={{ title: block.title, body: block.body, scope: block.scope, scopeRef: block.scopeRef ?? '', injectionMode: block.injectionMode, tags: tags.join(', ') }}
        onSave={handleSave}
        onCancel={() => setEditing(false)}
        saving={saving}
      />
    )
  }

  return (
    <Card className="px-4 py-3.5 mb-2.5">
      <CardContent className="p-0">
        {/* Top row */}
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          <span className="text-[13.5px] font-semibold flex-1 min-w-0">{block.title}</span>
          <Badge variant={scopeVariant(block.scope)} className="text-[11px]">{block.scope}</Badge>
          <Badge variant={block.injectionMode === 'on_demand' ? 'outline' : 'muted'} className="text-[11px]">
            {block.injectionMode === 'on_demand' ? 'On demand' : 'Always'}
          </Badge>
          {isStale ? (
            <Badge variant="warning" className="text-[11px]">Stale</Badge>
          ) : (
            <Badge variant="outline" className="text-[11px]">Used {block.injectedCount}×</Badge>
          )}
          <span className="text-[11px] text-muted-foreground">v{block.version}</span>
        </div>

        {/* Body preview */}
        <div className={cn('text-[12.5px] text-muted-foreground italic leading-relaxed whitespace-pre-wrap break-words', tags.length ? 'mb-2' : 'mb-2.5')}>
          {preview}
        </div>

        {/* Tags */}
        {tags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mb-2.5">
            {tags.map(tag => <Badge key={tag} variant="outline" className="text-[11px]">{tag}</Badge>)}
          </div>
        )}

        {/* Bottom row */}
        <div className="flex items-center gap-2 flex-wrap pt-2 border-t border-border">
          <span className="text-[11.5px] text-muted-foreground flex-1">{formatDate(block.updatedAt)}</span>
          <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={() => setEditing(true)}>Edit</Button>
          <Button variant="ghost" size="sm" className="h-6 text-xs px-2 text-destructive hover:text-destructive" onClick={handleDelete}>Delete</Button>
          <Button variant="ghost" size="sm" className="h-6 text-xs px-2" onClick={handleToggleStale}>
            {isStale ? 'Mark fresh' : 'Mark stale'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

export function ContextLibrary() {
  const queryClient = useQueryClient()
  const [showForm, setShowForm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [scopeFilter, setScopeFilter] = useState('all')
  const [staleOnly, setStaleOnly] = useState(false)

  const { data: blocks = [], isLoading: loading } = useQuery<ContextBlock[]>({
    queryKey: ['context-blocks', scopeFilter, staleOnly],
    queryFn: () => api.contextBlocks.list({ scope: scopeFilter !== 'all' ? scopeFilter : undefined, stale: staleOnly || undefined }),
  })

  function invalidate() { queryClient.invalidateQueries({ queryKey: ['context-blocks'] }) }

  async function handleCreate(form: BlockFormValues) {
    setSaving(true)
    try {
      const tagsArr = form.tags.split(',').map(t => t.trim()).filter(Boolean)
      await api.contextBlocks.create({ title: form.title, body: form.body, scope: form.scope, scopeRef: form.scopeRef || undefined, injectionMode: form.injectionMode, tags: tagsArr })
      invalidate()
      setShowForm(false)
    } finally { setSaving(false) }
  }

  return (
    <div>
      <div className="flex items-baseline justify-between mb-1">
        <h2 className="text-2xl font-bold tracking-tight">Context Library</h2>
        <Button onClick={() => setShowForm(f => !f)}>{showForm ? 'Cancel' : 'New context block'}</Button>
      </div>
      <p className="text-sm text-muted-foreground max-w-[640px] mb-5">
        Reusable context, auto-injected at session start. Stale blocks are flagged for review.
      </p>

      {showForm && <BlockForm initial={emptyForm} onSave={handleCreate} onCancel={() => setShowForm(false)} saving={saving} />}

      {/* Filter row */}
      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Select value={scopeFilter} onValueChange={setScopeFilter}>
          <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All scopes</SelectItem>
            <SelectItem value="global">Global</SelectItem>
            <SelectItem value="project">Project</SelectItem>
            <SelectItem value="repo">Repo</SelectItem>
          </SelectContent>
        </Select>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <Switch checked={staleOnly} onCheckedChange={setStaleOnly} />
          Show stale only
        </label>
        <span className="text-xs text-muted-foreground ml-auto">
          {blocks.length} block{blocks.length !== 1 ? 's' : ''}
        </span>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : blocks.length === 0 ? (
        <p className="text-sm text-muted-foreground">No context blocks yet.</p>
      ) : (
        <div>
          {blocks.map(block => (
            <BlockCard key={block.id} block={block} onUpdated={invalidate as () => void} onDeleted={invalidate as () => void} />
          ))}
        </div>
      )}
    </div>
  )
}
