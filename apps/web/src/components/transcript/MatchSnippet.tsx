import type { TranscriptSearchMatch } from '@am/shared'
import { toolTitle } from '@/lib/transcript'
import { HighlightedText, excerptAround } from './HighlightedText'
import { toolIconFor, MessageIcon } from './icons'
import { formatTime } from '@/lib/format'

// Compact, single-entry version of the session-page bubbles/tool-cards — used in the
// Sessions list search preview, where showing a full call+result card per match would
// be too heavy for a "here's roughly where it matched" glance.
export function MatchSnippet({ match, query }: { match: TranscriptSearchMatch; query: string }) {
  const isTool = match.role === 'tool_use' || match.role === 'tool_result'
  const excerpt = excerptAround(match.text, query)

  if (isTool) {
    const { primary } = match.toolName ? toolTitle(match.toolName, match.text) : { primary: match.toolName ?? 'tool' }
    return (
      <div className="flex items-start gap-2 py-1">
        <div className="w-5 h-5 rounded-full bg-muted border border-border flex items-center justify-center flex-shrink-0 mt-0.5 text-muted-foreground">
          {toolIconFor(match.toolName ?? '')}
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-[11px] font-mono font-semibold truncate">{primary}</div>
          <div className="text-[11.5px] font-mono text-muted-foreground break-words">
            <HighlightedText text={excerpt} query={query} />
          </div>
        </div>
        {match.ts != null && <span className="text-[10px] text-muted-foreground flex-shrink-0">{formatTime(match.ts)}</span>}
      </div>
    )
  }

  return (
    <div className="flex items-start gap-2 py-1">
      <div className="w-5 h-5 rounded-full bg-primary/10 border border-primary/40 flex items-center justify-center flex-shrink-0 mt-0.5 text-primary">
        <MessageIcon />
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-[10.5px] uppercase tracking-wide text-muted-foreground">{match.role}</div>
        <div className="text-[12px] text-foreground/85 break-words">
          <HighlightedText text={excerpt} query={query} />
        </div>
      </div>
      {match.ts != null && <span className="text-[10px] text-muted-foreground flex-shrink-0">{formatTime(match.ts)}</span>}
    </div>
  )
}
