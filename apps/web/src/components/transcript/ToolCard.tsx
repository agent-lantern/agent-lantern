import { useState } from 'react'
import type { TranscriptEntry } from '@am/shared'
import { toolTitle } from '@/lib/transcript'
import { formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'
import { toolIconFor } from './icons'

const OUTPUT_PREVIEW_CHARS = 320

interface Props {
  call: TranscriptEntry | null
  result: TranscriptEntry | null
  highlighted?: boolean
  registerRef?: (el: HTMLDivElement | null) => void
}

export function ToolCard({ call, result, highlighted, registerRef }: Props) {
  const [expanded, setExpanded] = useState(false)
  const toolName = call?.toolName ?? result?.toolName ?? 'tool'
  const { primary, secondary } = call ? toolTitle(toolName, call.text) : { primary: toolName, secondary: null }
  const ts = call?.ts ?? result?.ts ?? null

  const output = result?.text.trim() ?? ''
  const isLong = output.length > OUTPUT_PREVIEW_CHARS
  const preview = expanded || !isLong ? output : `${output.slice(0, OUTPUT_PREVIEW_CHARS)}…`

  return (
    <div ref={registerRef} className="flex gap-2.5 items-start">
      <div className="w-7 h-7 rounded-full bg-muted border border-border flex items-center justify-center flex-shrink-0 mt-0.5 text-muted-foreground">
        {toolIconFor(toolName)}
      </div>
      <div
        className={cn(
          'flex-1 min-w-0 max-w-[85%] rounded-lg border border-border overflow-hidden',
          highlighted && 'ring-2 ring-yellow-400/70 border-yellow-400/70',
        )}
      >
        <div className="flex items-start justify-between gap-2 px-3 py-2 bg-muted/50">
          <div className="min-w-0">
            <div className="text-[13px] font-semibold font-mono truncate">{primary}</div>
            {secondary && <div className="text-[11px] text-muted-foreground font-mono truncate mt-0.5">{secondary}</div>}
          </div>
          {ts != null && <span className="text-[10.5px] text-muted-foreground flex-shrink-0">{formatTime(ts)}</span>}
        </div>
        {output && (
          <div className="px-3 py-2 border-t border-border bg-background/40">
            <pre className="text-[11.5px] font-mono whitespace-pre-wrap break-words text-foreground/80 m-0">{preview}</pre>
            {isLong && (
              <button type="button" onClick={() => setExpanded(v => !v)} className="text-[11px] text-primary mt-1">
                {expanded ? 'Show less' : 'Show more'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
