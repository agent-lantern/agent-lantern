export function formatDuration(startedAt: number, endedAt?: number | null): string {
  const ms = (endedAt ?? Date.now()) - startedAt
  const s = Math.floor(ms / 1000)
  const m = Math.floor(s / 60)
  const h = Math.floor(m / 60)
  if (h > 0) return `${h}h ${m % 60}m`
  if (m > 0) return `${m}m`
  if (s >= 5) return `${s}s`
  return '<5s'
}

export function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}k`
  return String(n)
}

export function formatCost(usd: number): string {
  if (usd === 0) return '$0.00'
  if (usd < 0.01) return '<$0.01'
  if (usd < 1) return `$${usd.toFixed(3)}`
  return `$${usd.toFixed(2)}`
}

export function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

// Keeps the last `keep` path segments so the filename stays visible instead of a long
// common-prefix, which is what gets left on screen when a fixed-width container just
// clips the string from the right (every file under the same repo looks identical).
export function shortenPath(raw: string, keep = 3): string {
  const sep = raw.includes('\\') ? '\\' : '/'
  const parts = raw.split(/[\\/]/).filter(Boolean)
  if (parts.length <= keep) return raw
  return `…${sep}${parts.slice(-keep).join(sep)}`
}

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}
