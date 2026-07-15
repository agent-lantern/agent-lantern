import ReactMarkdown, { type Components } from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { cn } from '@/lib/utils'

// Shared across every place we render AI/human-authored prose (chat messages,
// thinking blocks, decision/issue text) — deliberately NOT used for tool call
// input/output, which is raw file/command content, not authored markdown.
const components: Components = {
  p: ({ children }) => <p className="mb-1.5 last:mb-0 leading-relaxed">{children}</p>,
  ul: ({ children }) => <ul className="mb-1.5 last:mb-0 pl-4 list-disc space-y-0.5">{children}</ul>,
  ol: ({ children }) => <ol className="mb-1.5 last:mb-0 pl-4 list-decimal space-y-0.5">{children}</ol>,
  li: ({ children }) => <li className="leading-relaxed">{children}</li>,
  a: ({ children, href }) => (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="underline underline-offset-2 text-primary hover:text-primary/80 [overflow-wrap:anywhere]"
    >
      {children}
    </a>
  ),
  strong: ({ children }) => <strong className="font-semibold">{children}</strong>,
  em: ({ children }) => <em className="italic">{children}</em>,
  h1: ({ children }) => <div className="text-[14px] font-bold mt-2 mb-1 first:mt-0">{children}</div>,
  h2: ({ children }) => <div className="text-[13.5px] font-bold mt-2 mb-1 first:mt-0">{children}</div>,
  h3: ({ children }) => <div className="text-[13px] font-semibold mt-1.5 mb-1 first:mt-0">{children}</div>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-border pl-2.5 my-1.5 text-current/70 italic">{children}</blockquote>
  ),
  hr: () => <hr className="my-2 border-border" />,
  table: ({ children }) => (
    <div className="overflow-x-auto my-1.5">
      <table className="text-[12px] border-collapse w-full">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border border-border px-2 py-1 text-left font-semibold bg-muted/50">{children}</th>,
  td: ({ children }) => <td className="border border-border px-2 py-1">{children}</td>,
  pre: ({ children }) => (
    <pre className="max-w-full bg-background/60 border border-border rounded-md p-2 my-1.5 overflow-x-auto text-[11.5px] font-mono leading-snug">
      {children}
    </pre>
  ),
  code: ({ className, children, ...props }) => {
    const isBlock = /language-/.test(className ?? '')
    if (isBlock) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      )
    }
    return (
      <code className="px-1 py-0.5 rounded bg-muted font-mono text-[0.9em] [overflow-wrap:anywhere]" {...props}>
        {children}
      </code>
    )
  },
}

export function Markdown({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('text-[13px] min-w-0 max-w-full [overflow-wrap:anywhere]', className)}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {text}
      </ReactMarkdown>
    </div>
  )
}
