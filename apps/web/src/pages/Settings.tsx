import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { api } from '../lib/api'
import { HARNESS_META } from '../lib/harnesses'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/Badge'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/Card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { cn } from '@/lib/utils'

// ── Config metadata ──────────────────────────────────────────────────────────

interface ConfigField {
  key: string
  label: string
  type: 'number' | 'toggle' | 'text' | 'select'
  unit?: string
  hint?: string
  options?: Array<{ value: string; label: string }>
}

const CONFIG_GROUPS: Array<{ group: string; fields: ConfigField[] }> = [
  {
    group: 'Sessions',
    fields: [
      { key: 'session_idle_timeout_ms',   label: 'Idle timeout',          type: 'number', unit: 'ms',   hint: 'Mark session Idle after N ms of no events' },
      { key: 'session_crash_timeout_ms',  label: 'Crash detect timeout',  type: 'number', unit: 'ms',   hint: 'Mark session Crashed if no events for N ms while active' },
      { key: 'session_max_age_ms',        label: 'Max session age',        type: 'number', unit: 'ms',   hint: 'Force-close sessions older than N ms' },
      { key: 'event_prune_after_days',    label: 'Prune events after',     type: 'number', unit: 'days', hint: 'Delete events older than N days' },
    ],
  },
  {
    group: 'Budgets & Limits',
    fields: [
      { key: 'budget_alert_pct',         label: 'Budget alert at',        type: 'number', unit: '%' },
      { key: 'budget_critical_pct',      label: 'Budget critical at',     type: 'number', unit: '%' },
      { key: 'rate_limit_warning_pct',   label: 'Rate limit warning at',  type: 'number', unit: '%' },
      { key: 'rate_limit_critical_pct',  label: 'Rate limit critical at', type: 'number', unit: '%' },
    ],
  },
  {
    group: 'Context Injection',
    fields: [
      { key: 'context_inject_enabled', label: 'Inject context into sessions', type: 'toggle' },
      { key: 'context_max_chars',      label: 'Max injected chars',           type: 'number', unit: 'chars' },
      { key: 'staleness_days',         label: 'Mark context stale after',     type: 'number', unit: 'days' },
    ],
  },
  {
    group: 'Notifications',
    fields: [
      { key: 'notification_enabled', label: 'Enable notifications', type: 'toggle' },
    ],
  },
  {
    group: 'Pricing',
    fields: [
      {
        key: 'pricing_subscription_plan',
        label: 'Subscription plan',
        type: 'select',
        hint: 'Set your Claude Code plan so costs reflect subscription pricing',
        options: [
          { value: 'none',  label: 'None — pay-as-you-go' },
          { value: 'pro',   label: 'Pro ($20/mo)' },
          { value: 'max5',  label: 'Max 5× ($100/mo)' },
          { value: 'max20', label: 'Max 20× ($200/mo)' },
        ],
      },
      {
        key: 'pricing_model_rules',
        label: 'Model pricing rules',
        type: 'text',
        hint: 'JSON array of rules: [{match, inputPer1M, outputPer1M, cacheWritePer1M, cacheReadPer1M}]',
      },
    ],
  },
]

// ── Profile tab ──────────────────────────────────────────────────────────────

const PROFILE_KEYS = ['user_name', 'user_role', 'user_email', 'user_phone', 'user_location', 'user_timezone', 'user_bio'] as const

const TIMEZONES = [
  'Pacific Time (US & Canada)', 'Mountain Time (US & Canada)', 'Central Time (US & Canada)',
  'Eastern Time (US & Canada)', 'Coordinated Universal Time (UTC)', 'Europe/London',
  'Europe/Paris', 'Asia/Kolkata', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney',
]

function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return name.slice(0, 2).toUpperCase() || 'AL'
}

function ProfileTab() {
  const { data: configData, isLoading: loading } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.config.getAll(),
  })
  const [form, setForm] = useState({
    user_name: '', user_role: '', user_email: '', user_phone: '',
    user_location: '', user_timezone: '', user_bio: '',
  })
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    if (!configData) return
    setForm({
      user_name:     configData['user_name']     ?? '',
      user_role:     configData['user_role']     ?? '',
      user_email:    configData['user_email']    ?? '',
      user_phone:    configData['user_phone']    ?? '',
      user_location: configData['user_location'] ?? '',
      user_timezone: configData['user_timezone'] ?? '',
      user_bio:      configData['user_bio']      ?? '',
    })
  }, [configData])

  function set(key: keyof typeof form, value: string) {
    setForm(f => ({ ...f, [key]: value }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      await Promise.all(PROFILE_KEYS.map(k => api.config.set(k, form[k])))
      localStorage.setItem('al_user_name', form.user_name)
      localStorage.setItem('al_user_role', form.user_role)
      window.dispatchEvent(new Event('al_profile_updated'))
      setSaved(true)
      setTimeout(() => setSaved(false), 2000)
    } catch { /* ignore */ } finally {
      setSaving(false)
    }
  }

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>

  return (
    <Card>
      <CardContent className="pt-6">
        {/* Avatar row */}
        <div className="flex items-center gap-4 mb-6 pb-6 border-b border-border">
          <div className="w-16 h-16 rounded-full bg-primary/10 border-2 border-primary flex items-center justify-center text-primary text-xl font-bold flex-shrink-0">
            {initials(form.user_name || 'Agent Lantern')}
          </div>
          <div>
            <div className="text-base font-semibold">{form.user_name || 'Your name'}</div>
            <div className="text-sm text-muted-foreground mt-0.5">
              {[form.user_role, form.user_email].filter(Boolean).join(' · ') || 'Add your role and email below'}
            </div>
          </div>
        </div>

        {/* Fields */}
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label>Full name</Label>
            <Input value={form.user_name} onChange={e => set('user_name', e.target.value)} placeholder="Jane Smith" />
          </div>
          <div className="space-y-1.5">
            <Label>Role / title</Label>
            <Input value={form.user_role} onChange={e => set('user_role', e.target.value)} placeholder="Platform lead" />
          </div>
          <div className="space-y-1.5 col-span-2">
            <Label>Email address</Label>
            <Input type="email" value={form.user_email} onChange={e => set('user_email', e.target.value)} placeholder="you@example.com" />
          </div>
          <div className="space-y-1.5">
            <Label>Phone</Label>
            <Input type="tel" value={form.user_phone} onChange={e => set('user_phone', e.target.value)} placeholder="+1 (555) 000-0000" />
          </div>
          <div className="space-y-1.5">
            <Label>Location</Label>
            <Input value={form.user_location} onChange={e => set('user_location', e.target.value)} placeholder="San Francisco, CA" />
          </div>
          <div className="space-y-1.5 col-span-2">
            <Label>Time zone</Label>
            <Select value={form.user_timezone} onValueChange={v => set('user_timezone', v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select time zone…" />
              </SelectTrigger>
              <SelectContent>
                {TIMEZONES.map(tz => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5 col-span-2">
            <Label>Bio</Label>
            <Textarea rows={3} value={form.user_bio} onChange={e => set('user_bio', e.target.value)} placeholder="A short description others on the team will see." />
          </div>
        </div>

        {/* Actions */}
        <div className="flex justify-end gap-2 mt-6 pt-5 border-t border-border">
          <Button variant="outline" onClick={() => window.location.reload()}>Cancel</Button>
          <Button disabled={saving} onClick={handleSave}>
            {saving ? 'Saving…' : saved ? '✓ Saved' : 'Save changes'}
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

// ── Notifications tab ────────────────────────────────────────────────────────

interface NotifPref { key: string; label: string; description: string }

const NOTIF_PREFS: NotifPref[] = [
  { key: 'notif_session_started', label: 'Session started',   description: 'When a new agent session begins on any task.' },
  { key: 'notif_session_idle',    label: 'Session idle',      description: 'When a session goes idle for longer than the configured timeout.' },
  { key: 'notif_session_crashed', label: 'Session crashed',   description: 'When a session enters the Crashed state.' },
  { key: 'notif_issue_critical',  label: 'Critical issue raised', description: 'When the issue detector fires a CRITICAL rule (e.g. build-failure loop, rate limit).' },
  { key: 'notif_budget_alert',    label: 'Budget threshold hit',  description: 'When a story or session reaches the configured budget alert percentage.' },
]

function NotificationsTab() {
  const queryClient = useQueryClient()
  const { data: config = {}, isLoading: loading } = useQuery({
    queryKey: ['config'],
    queryFn: () => api.config.getAll(),
  })
  const [saving, setSaving] = useState<Set<string>>(new Set())

  async function handleToggle(key: string, val: boolean) {
    const str = val ? 'true' : 'false'
    queryClient.setQueryData(['config'], (prev: Record<string, string> = {}) => ({ ...prev, [key]: str }))
    setSaving(prev => new Set(prev).add(key))
    try {
      await api.config.set(key, str)
    } catch {
      queryClient.setQueryData(['config'], (prev: Record<string, string> = {}) => ({ ...prev, [key]: val ? 'false' : 'true' }))
    } finally {
      setSaving(prev => { const s = new Set(prev); s.delete(key); return s })
    }
  }

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>

  return (
    <Card>
      <CardHeader>
        <CardTitle>Notification preferences</CardTitle>
        <CardDescription>Choose which events trigger a notification. Delivery channels are configured in the Configuration tab.</CardDescription>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex flex-col">
          {NOTIF_PREFS.map((pref, i) => {
            const checked = config[pref.key] !== 'false'
            const busy = saving.has(pref.key)
            return (
              <div key={pref.key} className={cn('flex items-center justify-between py-4', i > 0 && 'border-t border-border')}>
                <div>
                  <div className="text-sm font-medium">{pref.label}</div>
                  <div className="text-xs text-muted-foreground mt-0.5">{pref.description}</div>
                </div>
                <Switch checked={checked && !busy} onCheckedChange={v => handleToggle(pref.key, v)} />
              </div>
            )
          })}
        </div>
      </CardContent>
    </Card>
  )
}

// ── Workspace tab ────────────────────────────────────────────────────────────

const IDLE_STALE_OPTIONS = [
  { value: '7', label: '7 days' }, { value: '14', label: '14 days' },
  { value: '30', label: '30 days' }, { value: '90', label: '90 days' },
]
const DEFAULT_PROVIDER_OPTIONS = [
  { value: 'claude-code', label: 'Claude Code' },
  { value: 'gemini',      label: 'Gemini CLI' },
  { value: 'codex',       label: 'Codex CLI' },
]

function WorkspaceTab() {
  const queryClient = useQueryClient()
  const { data: config = {}, isLoading: configLoading } = useQuery({ queryKey: ['config'], queryFn: () => api.config.getAll() })
  const { data: regs = [], isLoading: regsLoading } = useQuery({ queryKey: ['providers'], queryFn: () => api.providers.list() })
  const loading = configLoading || regsLoading
  const [dirty, setDirty] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [saved, setSaved] = useState<Set<string>>(new Set())

  const getValue = (key: string, fallback = '') => dirty[key] ?? config[key] ?? fallback
  const handleChange = (key: string, val: string) => setDirty(prev => ({ ...prev, [key]: val }))

  async function handleSave(key: string) {
    setSaving(prev => new Set(prev).add(key))
    try {
      const val = getValue(key)
      await api.config.set(key, val)
      queryClient.setQueryData(['config'], (prev: Record<string, string> = {}) => ({ ...prev, [key]: val }))
      setDirty(prev => { const n = { ...prev }; delete n[key]; return n })
      setSaved(prev => new Set(prev).add(key))
      setTimeout(() => setSaved(prev => { const s = new Set(prev); s.delete(key); return s }), 1500)
    } catch { /* ignore */ } finally {
      setSaving(prev => { const s = new Set(prev); s.delete(key); return s })
    }
  }

  if (loading) return <p className="text-muted-foreground text-sm">Loading…</p>

  function FieldRow({ cfgKey, label, children }: { cfgKey: string; label: string; children: React.ReactNode }) {
    const isDirty = cfgKey in dirty
    const isSaving = saving.has(cfgKey)
    const isSaved = saved.has(cfgKey)
    return (
      <div className="flex items-center gap-3 py-3 border-b border-border last:border-0">
        <Label className="flex-1 font-normal text-sm">{label}</Label>
        {children}
        <Button size="sm" variant="outline" className={cn('shrink-0', !isDirty && 'opacity-40')} disabled={!isDirty || isSaving} onClick={() => handleSave(cfgKey)}>
          {isSaving ? '…' : isSaved ? '✓' : 'Save'}
        </Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle>General</CardTitle>
          <CardDescription>Workspace-level defaults applied to all projects.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          <FieldRow cfgKey="workspace_name" label="Workspace name">
            <Input className="w-52" value={getValue('workspace_name', 'My Workspace')} onChange={e => handleChange('workspace_name', e.target.value)} />
          </FieldRow>
          <FieldRow cfgKey="workspace_default_provider" label="Default harness">
            <Select value={getValue('workspace_default_provider', 'claude-code')} onValueChange={v => handleChange('workspace_default_provider', v)}>
              <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>{DEFAULT_PROVIDER_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </FieldRow>
          <FieldRow cfgKey="workspace_idle_stale_days" label="Idle-to-stale threshold">
            <Select value={getValue('workspace_idle_stale_days', '7')} onValueChange={v => handleChange('workspace_idle_stale_days', v)}>
              <SelectTrigger className="w-52"><SelectValue /></SelectTrigger>
              <SelectContent>{IDLE_STALE_OPTIONS.map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}</SelectContent>
            </Select>
          </FieldRow>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Connected harnesses</CardTitle>
          <CardDescription>How Agent Lantern syncs telemetry from each agent CLI.</CardDescription>
        </CardHeader>
        <CardContent className="pt-0">
          {HARNESS_META.map((meta, i) => {
            const reg = regs.find(r => r.providerId === meta.id)
            const active = reg?.status === 'active'
            return (
              <div key={meta.id} className={cn('flex items-center justify-between py-3', i > 0 && 'border-t border-border')}>
                <div className="flex items-center gap-2.5">
                  <span className={cn('w-1.5 h-1.5 rounded-full flex-shrink-0', active ? 'bg-emerald-500' : 'bg-muted-foreground/40')} />
                  <div>
                    <div className="text-sm font-medium">{meta.name}</div>
                    <div className="text-xs text-muted-foreground mt-0.5">{active ? `Hooks at ${meta.hooksFile}` : 'Not connected'}</div>
                  </div>
                </div>
                <Badge variant={active ? 'active' : 'muted'}>{active ? 'Connected' : 'Inactive'}</Badge>
              </div>
            )
          })}
          <p className="text-xs text-muted-foreground mt-3">
            To connect or disconnect a harness, go to the <Link to="/harness/connections" className="text-primary underline-offset-2 hover:underline">Harness &rsaquo; Connections</Link> page.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}

// ── Config tab ───────────────────────────────────────────────────────────────

function ConfigTab() {
  const queryClient = useQueryClient()
  const { data: config = {} } = useQuery({ queryKey: ['config'], queryFn: () => api.config.getAll() })
  const [dirty, setDirty] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState<Set<string>>(new Set())
  const [saved, setSaved] = useState<Set<string>>(new Set())

  const getValue = (key: string) => dirty[key] ?? config[key] ?? ''
  const handleChange = (key: string, val: string) => setDirty(prev => ({ ...prev, [key]: val }))

  const handleSave = async (key: string) => {
    setSaving(prev => new Set(prev).add(key))
    try {
      const val = getValue(key)
      await api.config.set(key, val)
      queryClient.setQueryData(['config'], (prev: Record<string, string> = {}) => ({ ...prev, [key]: val }))
      setDirty(prev => { const n = { ...prev }; delete n[key]; return n })
      setSaved(prev => new Set(prev).add(key))
      setTimeout(() => setSaved(prev => { const s = new Set(prev); s.delete(key); return s }), 1500)
    } catch { /* ignore */ } finally {
      setSaving(prev => { const s = new Set(prev); s.delete(key); return s })
    }
  }

  const handleToggle = async (key: string, val: boolean) => {
    const str = val ? 'true' : 'false'
    setDirty(prev => ({ ...prev, [key]: str }))
    setSaving(prev => new Set(prev).add(key))
    try {
      await api.config.set(key, str)
      queryClient.setQueryData(['config'], (prev: Record<string, string> = {}) => ({ ...prev, [key]: str }))
      setDirty(prev => { const n = { ...prev }; delete n[key]; return n })
    } catch { /* ignore */ } finally {
      setSaving(prev => { const s = new Set(prev); s.delete(key); return s })
    }
  }

  return (
    <div className="flex flex-col gap-7">
      {CONFIG_GROUPS.map(({ group, fields }) => (
        <div key={group}>
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">{group}</div>
          <Card>
            <CardContent className="p-0 overflow-hidden">
              {fields.map((field, i) => {
                const val = getValue(field.key)
                const isDirty = field.key in dirty
                const isSaving = saving.has(field.key)
                const isSaved = saved.has(field.key)
                const isToggle = field.type === 'toggle'
                const isSelect = field.type === 'select'
                const isText = field.type === 'text'

                return (
                  <div key={field.key} className={cn('flex gap-4 px-4 py-3', !isText && 'items-center', i > 0 && 'border-t border-border')}>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium">{field.label}</div>
                      {field.hint && <div className="text-xs text-muted-foreground mt-0.5">{field.hint}</div>}
                      {isText && (
                        <div className="flex gap-2 items-start mt-2">
                          <Textarea rows={4} value={val} onChange={e => handleChange(field.key, e.target.value)} className="flex-1 font-mono text-xs resize-y" />
                          <Button size="sm" variant="outline" className={cn('shrink-0', !isDirty && 'opacity-40')} disabled={!isDirty || isSaving} onClick={() => handleSave(field.key)}>
                            {isSaving ? '…' : isSaved ? '✓' : 'Save'}
                          </Button>
                        </div>
                      )}
                    </div>

                    {isToggle ? (
                      <Switch checked={val === 'true'} onCheckedChange={v => handleToggle(field.key, v)} />
                    ) : isSelect ? (
                      <div className="flex items-center gap-2">
                        <Select value={val} onValueChange={v => handleChange(field.key, v)}>
                          <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            {(field.options ?? []).map(o => <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                        <Button size="sm" variant="outline" className={cn(!isDirty && 'opacity-40')} disabled={!isDirty || isSaving} onClick={() => handleSave(field.key)}>
                          {isSaving ? '…' : isSaved ? '✓' : 'Save'}
                        </Button>
                      </div>
                    ) : !isText ? (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1.5">
                          <Input
                            type={field.type === 'number' ? 'number' : 'text'}
                            value={val}
                            onChange={e => handleChange(field.key, e.target.value)}
                            className="w-28 text-right tabular-nums"
                          />
                          {field.unit && <span className="text-xs text-muted-foreground min-w-[28px]">{field.unit}</span>}
                        </div>
                        <Button size="sm" variant="outline" className={cn(!isDirty && 'opacity-40')} disabled={!isDirty || isSaving} onClick={() => handleSave(field.key)}>
                          {isSaving ? '…' : isSaved ? '✓' : 'Save'}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </CardContent>
          </Card>
        </div>
      ))}
    </div>
  )
}

// ── Detection rules panel ────────────────────────────────────────────────────

function DetectionRulesPanel() {
  const queryClient = useQueryClient()
  const { data: rules = [], isLoading } = useQuery({ queryKey: ['detection-rules'], queryFn: () => api.detectionRules.list() })
  const [busy, setBusy] = useState<Set<string>>(new Set())
  const [dirtyAfter, setDirtyAfter] = useState<Record<string, string>>({})

  async function patch(id: string, data: Record<string, unknown>) {
    setBusy(prev => new Set(prev).add(id))
    try {
      await api.detectionRules.patch(id, data)
      queryClient.setQueryData(
        ['detection-rules'],
        (prev: Awaited<ReturnType<typeof api.detectionRules.list>> = []) =>
          prev.map(r => (r.id === id ? { ...r, ...data } : r)),
      )
    } finally {
      setBusy(prev => { const s = new Set(prev); s.delete(id); return s })
    }
  }

  if (isLoading) return <p className="text-muted-foreground text-sm">Loading…</p>

  return (
    <div>
      <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">Escalation rules</div>
      <p className="text-sm text-muted-foreground mb-3">Which detectors are on, and when a repeat offender gets bumped to a higher severity.</p>
      <Card>
        <CardContent className="p-0 overflow-hidden">
          {rules.map((rule, i) => {
            const afterValue = dirtyAfter[rule.id] ?? String(rule.escalateAfter)
            return (
              <div key={rule.id} className={cn('px-4 py-3', i > 0 && 'border-t border-border')}>
                <div className="flex items-center gap-2.5 mb-1">
                  <Badge variant={rule.severity === 'CRITICAL' ? 'crashed' : 'idle'} className="text-[10px]">{rule.severity}</Badge>
                  <span className="text-sm flex-1 font-medium">{rule.name}</span>
                  <Switch checked={!!rule.enabled && !busy.has(rule.id)} onCheckedChange={v => patch(rule.id, { enabled: v ? 1 : 0 })} />
                </div>
                <div className="text-xs text-muted-foreground mb-2.5">{rule.description}</div>
                <div className={cn('flex items-center gap-2 flex-wrap text-xs', !rule.enabled && 'opacity-40')}>
                  <Switch checked={!!rule.autoEscalate} onCheckedChange={v => patch(rule.id, { autoEscalate: v ? 1 : 0 })} />
                  <span>Auto-escalate to</span>
                  <Select value={rule.escalateTo} onValueChange={v => patch(rule.id, { escalateTo: v })} disabled={!rule.autoEscalate || !rule.enabled}>
                    <SelectTrigger className="h-7 w-32 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WARNING">WARNING</SelectItem>
                      <SelectItem value="CRITICAL">CRITICAL</SelectItem>
                    </SelectContent>
                  </Select>
                  <span>after</span>
                  <Input
                    type="number" min={1} value={afterValue} className="h-7 w-14 text-right text-xs"
                    onChange={e => setDirtyAfter(prev => ({ ...prev, [rule.id]: e.target.value }))}
                    onBlur={() => { const n = Number(afterValue); if (n > 0 && n !== rule.escalateAfter) patch(rule.id, { escalateAfter: n }) }}
                    disabled={!rule.autoEscalate || !rule.enabled}
                  />
                  <span>occurrences</span>
                </div>
              </div>
            )
          })}
        </CardContent>
      </Card>
    </div>
  )
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Tab = 'profile' | 'notifications' | 'workspace' | 'config'
const TABS: Array<{ id: Tab; label: string }> = [
  { id: 'profile',       label: 'Profile' },
  { id: 'notifications', label: 'Notifications' },
  { id: 'workspace',     label: 'Workspace' },
  { id: 'config',        label: 'Configuration' },
]

export function Settings() {
  const [tab, setTab] = useState<Tab>('profile')

  return (
    <div>
      <h2 className="text-2xl font-bold tracking-tight mb-1">Settings</h2>
      <p className="text-sm text-muted-foreground max-w-xl mb-5">
        Your profile, workspace preferences, and notification settings. Harnesses have their own page.
      </p>

      {/* Tab bar */}
      <div className="flex gap-0.5 mb-5 border-b border-border">
        {TABS.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              'px-3.5 py-2 text-sm font-medium transition-colors border-b-2 -mb-px',
              tab === t.id
                ? 'border-primary text-foreground'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="max-w-[680px]">
        {tab === 'profile'       && <ProfileTab />}
        {tab === 'notifications' && <NotificationsTab />}
        {tab === 'workspace'     && <WorkspaceTab />}
        {tab === 'config'        && (
          <div className="flex flex-col gap-7">
            <ConfigTab />
            <Separator />
            <DetectionRulesPanel />
          </div>
        )}
      </div>
    </div>
  )
}
