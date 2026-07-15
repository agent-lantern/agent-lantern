import { useState } from 'react'
import type { TranscriptEntry } from '@am/shared'
import { Markdown } from '@/components/Markdown'
import { formatTime } from '@/lib/format'
import { cn } from '@/lib/utils'

interface Props {
  entry: TranscriptEntry
  highlighted?: boolean
  registerRef?: (el: HTMLDivElement | null) => void
}

export function TranscriptBubble({ entry, highlighted, registerRef }: Props) {
  const [expanded, setExpanded] = useState(false)

  if (entry.role === 'thinking') {
    const isLong = entry.text.length > 220
    const showFull = expanded || !isLong
    return (
      <div ref={registerRef} className="flex justify-center py-0.5">
        <div
          className={cn(
            'max-w-[85%] text-xs italic text-muted-foreground/80 bg-muted/40 border border-border/60 rounded-lg px-3 py-1.5',
            highlighted && 'ring-2 ring-yellow-400/70 border-yellow-400/70',
          )}
        >
          {showFull ? (
            <Markdown text={entry.text} className="text-xs [&_*]:text-muted-foreground/80" />
          ) : (
            `${entry.text.slice(0, 220)}…`
          )}
          {isLong && (
            <button type="button" onClick={() => setExpanded(v => !v)} className="not-italic text-primary mt-0.5">
              {expanded ? 'Show less' : 'Show more'}
            </button>
          )}
        </div>
      </div>
    )
  }

  if (entry.role === 'system') {
    return (
      <div ref={registerRef} className="flex justify-center py-0.5">
        <div className={cn('text-xs text-muted-foreground italic', highlighted && 'ring-2 ring-yellow-400/70 rounded px-1')}>
          {entry.text}
        </div>
      </div>
    )
  }

  const isUser = entry.role === 'user'
  return (
    <div ref={registerRef} className={cn('flex gap-2.5 items-start min-w-0', isUser && 'flex-row-reverse')}>
      <div
        className={cn(
          'w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-0.5 text-[10.5px] font-semibold',
          isUser ? 'bg-muted border border-border text-muted-foreground' : 'bg-primary/10 border border-primary/40 text-primary',
        )}
      >
        {isUser ? 'You' : 'AI'}
      </div>
      <div className={cn('flex flex-col min-w-0 max-w-[80%]', isUser && 'items-end')}>
        <div
          className={cn(
            'min-w-0 max-w-full overflow-x-auto px-3 py-2',
            isUser
              ? 'bg-primary text-primary-foreground rounded-[10px_0_10px_10px]'
              : 'bg-muted/60 border border-border rounded-[0_10px_10px_10px]',
            highlighted && 'ring-2 ring-yellow-400/70',
          )}
        >
          <Markdown text={entry.text} />
        </div>
        {entry.ts != null && <div className="text-[10.5px] text-muted-foreground mt-0.5">{formatTime(entry.ts)}</div>}
      </div>
    </div>
  )
}
