import { useState, useRef, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import type { Story, Session, Decision } from '@am/shared'
import { api } from '../lib/api'
import { formatCost, formatTokens } from '../lib/format'

// ---------------------------------------------------------------------------
// Canvas size (SVG coordinate space)
// ---------------------------------------------------------------------------
const W = 1100
const H = 720

// ---------------------------------------------------------------------------
// Provider colours (hex so they work as SVG fill without CSS-var quirks)
// ---------------------------------------------------------------------------
const PROVIDER_COLORS: Record<string, string> = {
  'claude-code': '#b45309', // warm gold
  gemini: '#0d9488', // teal
  codex: '#3b82f6', // blue
}
const FALLBACK_COLOR = '#6b7280'

function truncate(s: string, n = 18): string {
  return s.length > n ? s.slice(0, n - 1) + '…' : s
}

// ---------------------------------------------------------------------------
// Simulation types
// ---------------------------------------------------------------------------
interface SimNode {
  id: string
  x: number
  y: number
  vx: number
  vy: number
  mass: number
}
interface SimEdge {
  s: string
  t: string
  rest: number
  str: number
}

// ---------------------------------------------------------------------------
// Graph render types (post-simulation)
// ---------------------------------------------------------------------------
interface GNode {
  id: string
  x: number
  y: number
  type: 'story' | 'session' | 'decision'
  label: string
  r: number
  fillColor: string
  strokeColor: string
  data: {
    cost: number
    tokens: number
    state: string
    provider?: string
    title?: string
    name?: string
  }
}
interface GEdge {
  x1: number
  y1: number
  x2: number
  y2: number
}

// ---------------------------------------------------------------------------
// Force-directed simulation (Verlet integration, runs synchronously)
// ---------------------------------------------------------------------------
function runSimulation(
  nodes: SimNode[],
  edges: SimEdge[],
  ticks = 80,
  repulsion = 5000,
  gravity = 0.003,
  damping = 0.85,
): void {
  if (nodes.length === 0) return
  const cx = W / 2
  const cy = H / 2
  const byId = new Map(nodes.map(n => [n.id, n]))

  for (let tick = 0; tick < ticks; tick++) {
    // 1. Pair-wise repulsion
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i]
        const b = nodes[j]
        const dx = b.x - a.x || 0.01
        const dy = b.y - a.y || 0.01
        const d2 = dx * dx + dy * dy
        const d = Math.sqrt(d2) || 0.01
        const f = repulsion / d2
        const fx = (dx / d) * f
        const fy = (dy / d) * f
        a.vx -= fx / a.mass
        a.vy -= fy / a.mass
        b.vx += fx / b.mass
        b.vy += fy / b.mass
      }
    }

    // 2. Spring attraction for connected nodes
    for (const e of edges) {
      const a = byId.get(e.s)
      const b = byId.get(e.t)
      if (!a || !b) continue
      const dx = b.x - a.x || 0.01
      const dy = b.y - a.y || 0.01
      const d = Math.sqrt(dx * dx + dy * dy) || 0.01
      const f = e.str * (d - e.rest)
      const fx = (dx / d) * f
      const fy = (dy / d) * f
      a.vx += fx
      a.vy += fy
      b.vx -= fx
      b.vy -= fy
    }

    // 3. Mild centre gravity
    for (const n of nodes) {
      n.vx += (cx - n.x) * gravity
      n.vy += (cy - n.y) * gravity
    }

    // 4. Velocity damping + position update + boundary clamp
    for (const n of nodes) {
      n.vx *= damping
      n.vy *= damping
      n.x += n.vx
      n.y += n.vy
      n.x = Math.max(50, Math.min(W - 50, n.x))
      n.y = Math.max(50, Math.min(H - 50, n.y))
    }
  }
}

// ---------------------------------------------------------------------------
// Graph builder — produces settled GNode[] and GEdge[]
// ---------------------------------------------------------------------------
function buildGraph(
  mode: 'knowledge' | 'context',
  stories: Story[],
  sessions: Session[],
  decisions: Decision[],
): { nodes: GNode[]; edges: GEdge[] } {
  if (mode === 'knowledge') {
    // Cap node counts to keep O(n²) simulation snappy
    const ss = stories.slice(0, 40)
    const ses = sessions.slice(0, 70)
    const dec = decisions.slice(0, 90)

    const simNodes: SimNode[] = []
    const simEdges: SimEdge[] = []
    const metaMap = new Map<string, Omit<GNode, 'x' | 'y'>>()

    // Story nodes — large gold circles
    for (const st of ss) {
      const sid = `story:${st.id}`
      simNodes.push({
        id: sid,
        x: W / 2 + (Math.random() - 0.5) * 400,
        y: H / 2 + (Math.random() - 0.5) * 350,
        vx: 0,
        vy: 0,
        mass: 3,
      })
      metaMap.set(sid, {
        id: st.id,
        type: 'story',
        label: truncate(st.name),
        r: 24,
        fillColor: 'var(--color-accent-700)',
        strokeColor: 'white',
        data: { cost: st.costUsd ?? 0, tokens: st.tokensUsed ?? 0, state: st.state, name: st.name },
      })
    }

    // Session nodes — medium circles coloured by provider
    for (const se of ses) {
      const sid = `session:${se.id}`
      const color = PROVIDER_COLORS[se.provider] ?? FALLBACK_COLOR
      simNodes.push({
        id: sid,
        x: W / 2 + (Math.random() - 0.5) * 500,
        y: H / 2 + (Math.random() - 0.5) * 450,
        vx: 0,
        vy: 0,
        mass: 2,
      })
      metaMap.set(sid, {
        id: se.id,
        type: 'session',
        label: truncate(se.branch ?? se.id.slice(0, 8)),
        r: 14,
        fillColor: color,
        strokeColor: 'white',
        data: {
          cost: se.costUsd ?? 0,
          tokens: se.tokensUsed ?? 0,
          state: se.state,
          provider: se.provider,
        },
      })
    }

    // Decision nodes — small diamonds
    for (const d of dec) {
      const sid = `decision:${d.id}`
      simNodes.push({
        id: sid,
        x: W / 2 + (Math.random() - 0.5) * 450,
        y: H / 2 + (Math.random() - 0.5) * 400,
        vx: 0,
        vy: 0,
        mass: 1,
      })
      metaMap.set(sid, {
        id: d.id,
        type: 'decision',
        label: truncate(d.title ?? d.id.slice(0, 8)),
        r: 10,
        fillColor: 'var(--color-accent-100)',
        strokeColor: 'var(--color-accent-700)',
        data: { cost: 0, tokens: 0, state: '', title: d.title },
      })
    }

    // Edges: session → story (matching branch)
    const storyByBranch = new Map(ss.map(s => [s.branch, `story:${s.id}`]))
    for (const se of ses) {
      const target = se.branch ? storyByBranch.get(se.branch) : undefined
      if (target) {
        simEdges.push({ s: `session:${se.id}`, t: target, rest: 130, str: 0.004 })
      }
    }

    // Edges: decision → session
    const sessionSimIds = new Set(ses.map(s => `session:${s.id}`))
    for (const d of dec) {
      if (d.sessionId && sessionSimIds.has(`session:${d.sessionId}`)) {
        simEdges.push({ s: `decision:${d.id}`, t: `session:${d.sessionId}`, rest: 80, str: 0.008 })
      }
    }

    // Edges: decision → story (via storyId)
    const storySimIds = new Set(ss.map(s => `story:${s.id}`))
    for (const d of dec) {
      if (d.storyId && storySimIds.has(d.storyId)) {
        simEdges.push({ s: `decision:${d.id}`, t: `story:${d.storyId}`, rest: 150, str: 0.003 })
      }
    }

    runSimulation(simNodes, simEdges)

    const posMap = new Map(simNodes.map(n => [n.id, { x: n.x, y: n.y }]))
    const nodes: GNode[] = [...metaMap.entries()].map(([sid, meta]) => {
      const pos = posMap.get(sid) ?? { x: W / 2, y: H / 2 }
      return { ...meta, x: pos.x, y: pos.y }
    })
    const edges: GEdge[] = simEdges.flatMap(e => {
      const a = posMap.get(e.s)
      const b = posMap.get(e.t)
      return a && b ? [{ x1: a.x, y1: a.y, x2: b.x, y2: b.y }] : []
    })
    return { nodes, edges }
  } else {
    // Context mode: sessions only, sized by token usage
    const ses = sessions.slice(0, 120)
    if (!ses.length) return { nodes: [], edges: [] }

    const maxTokens = Math.max(...ses.map(s => s.tokensUsed ?? 0), 1)
    const simNodes: SimNode[] = []
    const metaMap = new Map<string, Omit<GNode, 'x' | 'y'>>()

    for (const se of ses) {
      const sid = `session:${se.id}`
      const tokens = se.tokensUsed ?? 0
      const r = 8 + Math.sqrt(tokens / maxTokens) * 32 // 8 – 40 px
      const color = PROVIDER_COLORS[se.provider] ?? FALLBACK_COLOR
      simNodes.push({
        id: sid,
        x: W / 2 + (Math.random() - 0.5) * 600,
        y: H / 2 + (Math.random() - 0.5) * 500,
        vx: 0,
        vy: 0,
        mass: Math.max(1, r / 8),
      })
      metaMap.set(sid, {
        id: se.id,
        type: 'session',
        label: truncate(se.branch ?? se.id.slice(0, 8)),
        r,
        fillColor: color,
        strokeColor: 'white',
        data: { cost: se.costUsd ?? 0, tokens, state: se.state, provider: se.provider },
      })
    }

    runSimulation(simNodes, [], 80, 7000, 0.002, 0.85)

    const posMap = new Map(simNodes.map(n => [n.id, { x: n.x, y: n.y }]))
    const nodes: GNode[] = [...metaMap.entries()].map(([sid, meta]) => {
      const pos = posMap.get(sid) ?? { x: W / 2, y: H / 2 }
      return { ...meta, x: pos.x, y: pos.y }
    })
    return { nodes, edges: [] }
  }
}

// ---------------------------------------------------------------------------
// NodeShape — SVG group for a single graph node
// ---------------------------------------------------------------------------
function NodeShape({
  node,
  onHover,
  onLeave,
  onClick,
}: {
  node: GNode
  onHover: (e: React.MouseEvent, n: GNode) => void
  onLeave: () => void
  onClick: (n: GNode) => void
}) {
  const isClickable = node.type !== 'decision'
  const handleMove = (e: React.MouseEvent) => {
    e.stopPropagation()
    onHover(e, node)
  }
  const handleLeave = (e: React.MouseEvent) => {
    e.stopPropagation()
    onLeave()
  }
  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation()
    if (isClickable) onClick(node)
  }

  const labelY = node.y + node.r + 13

  if (node.type === 'decision') {
    const s = node.r
    const pts = `${node.x},${node.y - s} ${node.x + s},${node.y} ${node.x},${node.y + s} ${node.x - s},${node.y}`
    return (
      <g
        data-node="1"
        style={{ cursor: 'default' }}
        onMouseMove={handleMove}
        onMouseLeave={handleLeave}
        onClick={handleClick}
      >
        <polygon points={pts} fill={node.fillColor} stroke={node.strokeColor} strokeWidth={1.5} />
        <text
          x={node.x}
          y={labelY}
          textAnchor="middle"
          fontSize={10}
          fill="var(--color-neutral-600)"
        >
          {node.label}
        </text>
      </g>
    )
  }

  return (
    <g
      data-node="1"
      style={{ cursor: isClickable ? 'pointer' : 'default' }}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      onClick={handleClick}
    >
      <circle
        cx={node.x}
        cy={node.y}
        r={node.r}
        fill={node.fillColor}
        stroke={node.strokeColor}
        strokeWidth={2}
        opacity={0.93}
      />
      <text x={node.x} y={labelY} textAnchor="middle" fontSize={10} fill="var(--color-neutral-600)">
        {node.label}
      </text>
    </g>
  )
}

// ---------------------------------------------------------------------------
// TooltipBox — absolutely positioned detail card on hover
// ---------------------------------------------------------------------------
function TooltipBox({
  node,
  sx,
  sy,
  containerW,
}: {
  node: GNode
  sx: number
  sy: number
  containerW: number
}) {
  const TIP_W = 210
  const left = sx + TIP_W + 20 > containerW ? sx - TIP_W - 10 : sx + 14
  const top = Math.max(8, sy - 10)

  const rows: Array<{ label: string; value: string }> = []
  if (node.type === 'story') {
    rows.push({ label: 'Story', value: node.data.name ?? node.label })
    rows.push({ label: 'State', value: node.data.state })
  } else if (node.type === 'session') {
    rows.push({ label: 'Session', value: node.id.slice(0, 14) })
    if (node.data.provider) rows.push({ label: 'Provider', value: node.data.provider })
    rows.push({ label: 'State', value: node.data.state })
  } else {
    rows.push({ label: 'Decision', value: node.data.title ?? node.label })
  }
  if (node.data.tokens > 0) rows.push({ label: 'Tokens', value: formatTokens(node.data.tokens) })
  if (node.data.cost > 0) rows.push({ label: 'Cost', value: formatCost(node.data.cost) })

  return (
    <div
      style={{
        position: 'absolute',
        left,
        top,
        width: TIP_W,
        background: 'var(--color-surface)',
        border: '1px solid var(--color-divider)',
        borderRadius: 6,
        padding: '8px 12px',
        fontSize: 12,
        pointerEvents: 'none',
        zIndex: 10,
        boxShadow: '0 2px 10px rgba(0,0,0,0.18)',
      }}
    >
      {rows.map((r, i) => (
        <div
          key={i}
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            gap: 8,
            marginBottom: i === 0 ? 4 : 2,
            fontWeight: i === 0 ? 600 : 400,
          }}
        >
          <span style={{ color: 'var(--color-neutral-500)' }}>{r.label}</span>
          <span style={{ textAlign: 'right', wordBreak: 'break-all' }}>{r.value}</span>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Legend — small colour key shown in the bottom-left of the SVG area
// ---------------------------------------------------------------------------
function Legend({ mode }: { mode: 'knowledge' | 'context' }) {
  const items =
    mode === 'knowledge'
      ? [
          { shape: 'circle', color: 'var(--color-accent-700)', label: 'Story' },
          {
            shape: 'circle',
            color: PROVIDER_COLORS['claude-code'],
            label: 'Session (claude-code)',
          },
          { shape: 'circle', color: PROVIDER_COLORS['gemini'], label: 'Session (gemini)' },
          { shape: 'circle', color: PROVIDER_COLORS['codex'], label: 'Session (codex)' },
          { shape: 'diamond', color: 'var(--color-accent-100)', label: 'Decision' },
        ]
      : [
          { shape: 'circle', color: PROVIDER_COLORS['claude-code'], label: 'claude-code' },
          { shape: 'circle', color: PROVIDER_COLORS['gemini'], label: 'gemini' },
          { shape: 'circle', color: PROVIDER_COLORS['codex'], label: 'codex' },
        ]

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 12,
        left: 14,
        display: 'flex',
        flexDirection: 'column',
        gap: 5,
        fontSize: 11,
        color: 'var(--color-neutral-500)',
        pointerEvents: 'none',
      }}
    >
      {items.map(it => (
        <div key={it.label} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {it.shape === 'diamond' ? (
            <svg width={12} height={12} style={{ flexShrink: 0 }}>
              <polygon
                points="6,0 12,6 6,12 0,6"
                fill={it.color}
                stroke="var(--color-accent-700)"
                strokeWidth={1}
              />
            </svg>
          ) : (
            <svg width={12} height={12} style={{ flexShrink: 0 }}>
              <circle cx={6} cy={6} r={5} fill={it.color} />
            </svg>
          )}
          <span>{it.label}</span>
        </div>
      ))}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Main page component
// ---------------------------------------------------------------------------
export function GraphView() {
  const navigate = useNavigate()

  const [mode, setMode] = useState<'knowledge' | 'context'>('knowledge')
  const [zoom, setZoom] = useState(1)

  const zoomOut = () => setZoom(z => Math.max(0.25, +(z - 0.25).toFixed(2)))
  const zoomIn = () => setZoom(z => Math.min(3, +(z + 0.25).toFixed(2)))
  const zoomReset = () => setZoom(1)

  // Raw data
  const [stories, setStories] = useState<Story[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [loading, setLoading] = useState(true)

  // Settled graph state
  const [gNodes, setGNodes] = useState<GNode[]>([])
  const [gEdges, setGEdges] = useState<GEdge[]>([])

  // Pan
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [isDragging, setDrag] = useState(false)
  const dragStart = useRef<{ mx: number; my: number; px: number; py: number } | null>(null)

  // Tooltip
  const [tooltip, setTooltip] = useState<{ node: GNode; sx: number; sy: number } | null>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  // Fetch all data once on mount
  useEffect(() => {
    setLoading(true)
    // api.decisions is added by a parallel agent — access defensively
    type DecisionsApi = { list: (p: { limit: number }) => Promise<Decision[]> }
    const decisionsApi = (api as unknown as { decisions?: DecisionsApi }).decisions

    Promise.all([
      api.stories.list(),
      api.sessions.list({ limit: 200 }),
      decisionsApi ? decisionsApi.list({ limit: 500 }) : Promise.resolve([] as Decision[]),
    ])
      .then(([s, se, d]) => {
        setStories(s)
        setSessions(se)
        setDecisions(d)
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [])

  // Rebuild graph whenever data or mode changes
  useEffect(() => {
    if (loading) return
    const result = buildGraph(mode, stories, sessions, decisions)
    setGNodes(result.nodes)
    setGEdges(result.edges)
    // Reset pan/zoom when mode switches so the new layout is fully visible
    setPan({ x: 0, y: 0 })
  }, [loading, mode, stories, sessions, decisions])

  // Pan: mousedown on SVG background
  const handleSvgMouseDown = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      if ((e.target as Element).closest('[data-node]')) return
      dragStart.current = { mx: e.clientX, my: e.clientY, px: pan.x, py: pan.y }
      setDrag(true)
    },
    [pan],
  )

  const handleSvgMouseMove = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragStart.current) return
    setPan({
      x: dragStart.current.px + (e.clientX - dragStart.current.mx),
      y: dragStart.current.py + (e.clientY - dragStart.current.my),
    })
  }, [])

  const handleSvgEnd = useCallback(() => {
    dragStart.current = null
    setDrag(false)
  }, [])

  // Node interactions
  const handleNodeHover = useCallback((e: React.MouseEvent, node: GNode) => {
    const rect = containerRef.current?.getBoundingClientRect()
    if (!rect) return
    setTooltip({ node, sx: e.clientX - rect.left, sy: e.clientY - rect.top })
  }, [])

  const handleNodeLeave = useCallback(() => setTooltip(null), [])
  const handleNodeClick = useCallback(
    (node: GNode) => {
      if (node.type === 'session') navigate(`/sessions/${node.id}`)
      else if (node.type === 'story') navigate(`/stories/${node.id}`)
    },
    [navigate],
  )

  const isEmpty = !loading && gNodes.length === 0
  const containerW = containerRef.current?.offsetWidth ?? 900

  // SVG transform: zoom around canvas centre + pan
  const cx = W / 2
  const cy = H / 2
  const transform = `translate(${cx + pan.x},${cy + pan.y}) scale(${zoom}) translate(${-cx},${-cy})`

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      {/* ── Header ── */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          marginBottom: '4px',
        }}
      >
        <h2 className="text-2xl font-bold tracking-tight">Graph View</h2>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          {/* Mode toggle */}
          <div className="flex rounded-md border border-border overflow-hidden">
            {(['knowledge', 'context'] as const).map((m, i) => (
              <button
                key={m}
                onClick={() => setMode(m)}
                className={`px-3 py-1.5 text-xs font-medium transition-colors${i > 0 ? ' border-l border-border' : ''}${mode === m ? ' bg-primary text-primary-foreground' : ' text-muted-foreground hover:text-foreground hover:bg-muted'}`}
              >
                {m === 'knowledge' ? 'Knowledge graph' : 'Context usage'}
              </button>
            ))}
          </div>
          {/* Zoom controls */}
          <div className="flex rounded-md border border-border overflow-hidden">
            <button className="px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors border-r border-border" onClick={zoomOut}>−</button>
            <button className="px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-muted transition-colors border-r border-border" onClick={zoomReset}>{zoom}×</button>
            <button className="px-2.5 py-1.5 text-sm text-muted-foreground hover:bg-muted transition-colors" onClick={zoomIn}>+</button>
          </div>
        </div>
      </div>

      {/* ── Subtitle ── */}
      {mode === 'knowledge' ? (
        <p className="text-muted-foreground" style={{ maxWidth: '680px', marginBottom: '16px' }}>
          Decisions, sessions and stories as one map. Bigger session nodes made more decisions; a
          decision touching two stories shows architectural coupling; faded sessions made no
          decisions anyone can find later.
        </p>
      ) : (
        <p className="text-muted-foreground" style={{ maxWidth: '680px', marginBottom: '16px' }}>
          Which Context Library entries actually get used, and by whom. A big node is load-bearing —
          if it rots, many sessions are affected. A node with no lines is unused and safe to remove.
        </p>
      )}

      {/* ── Graph canvas ── */}
      <div
        ref={containerRef}
        style={{
          flex: 1,
          position: 'relative',
          border: '1px solid var(--color-divider)',
          borderRadius: '6px',
          overflow: 'hidden',
          minHeight: '500px',
          marginTop: '12px',
        }}
      >
        {loading ? (
          <p
            className="text-muted-foreground"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%,-50%)',
              margin: 0,
            }}
          >
            Loading graph…
          </p>
        ) : isEmpty ? (
          <p
            className="text-muted-foreground"
            style={{
              position: 'absolute',
              top: '50%',
              left: '50%',
              transform: 'translate(-50%,-50%)',
              textAlign: 'center',
              margin: 0,
              width: '320px',
            }}
          >
            No graph data yet — start some sessions or create stories.
          </p>
        ) : (
          <>
            <svg
              width="100%"
              height="100%"
              viewBox={`0 0 ${W} ${H}`}
              style={{ display: 'block', cursor: isDragging ? 'grabbing' : 'grab' }}
              onMouseDown={handleSvgMouseDown}
              onMouseMove={handleSvgMouseMove}
              onMouseUp={handleSvgEnd}
              onMouseLeave={handleSvgEnd}
            >
              {/* Invisible background rect captures mousedown for pan */}
              <rect x={0} y={0} width={W} height={H} fill="transparent" />

              <g transform={transform}>
                {/* Edges */}
                {gEdges.map((e, i) => (
                  <line
                    key={i}
                    x1={e.x1}
                    y1={e.y1}
                    x2={e.x2}
                    y2={e.y2}
                    stroke="var(--color-divider)"
                    strokeWidth={1.5}
                    strokeOpacity={0.7}
                  />
                ))}
                {/* Nodes (rendered after edges so they sit on top) */}
                {gNodes.map(n => (
                  <NodeShape
                    key={n.id}
                    node={n}
                    onHover={handleNodeHover}
                    onLeave={handleNodeLeave}
                    onClick={handleNodeClick}
                  />
                ))}
              </g>
            </svg>

            <Legend mode={mode} />
          </>
        )}

        {/* Tooltip */}
        {tooltip && (
          <TooltipBox node={tooltip.node} sx={tooltip.sx} sy={tooltip.sy} containerW={containerW} />
        )}
      </div>
    </div>
  )
}
