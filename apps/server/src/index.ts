import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { createNodeWebSocket } from '@hono/node-ws'
import { Hono } from 'hono'
import { cors } from 'hono/cors'
import type { IncomingMessage, ServerResponse } from 'http'
import { SSEServerTransport } from '@modelcontextprotocol/sdk/server/sse.js'
import { initDb } from './db/client.js'
import { seedDatabase } from './db/seed.js'
import { hookRouter } from './http/routes/hook.js'
import { sessionsRouter } from './http/routes/sessions.js'
import { issuesRouter } from './http/routes/issues.js'
import { configRouter } from './http/routes/config.js'
import { providersRouter } from './http/routes/providers.js'
import { storiesRouter, tasksRouter } from './http/routes/stories.js'
import { overviewRouter } from './http/routes/overview.js'
import { decisionsRouter } from './http/routes/decisions.js'
import { contextBlocksRouter } from './http/routes/context-blocks.js'
import { detectionRulesRouter } from './http/routes/detection-rules.js'
import { skillsRouter } from './http/routes/skills.js'
import { pulseRouter } from './http/routes/pulse.js'
import { searchRouter } from './http/routes/search.js'
import { registerClient, removeClient } from './http/ws.js'
import { registerClaudeHooks } from './claude/register.js'
import { startProcessWatcher } from './watchers/process.js'
import { startIdleTimer } from './lifecycle/timers.js'
import { createMcpServer } from './mcp/server.js'
import { registerMcpServer } from './mcp/register.js'
import { unlinkMcpSession } from './mcp/session-map.js'
import { getConfig } from './db/config.js'

const PORT = Number(process.env.AL_PORT ?? 7842)
const IS_PROD = process.env.NODE_ENV === 'production'

const app = new Hono()
const { injectWebSocket, upgradeWebSocket } = createNodeWebSocket({ app })

app.use('*', cors({ origin: '*' }))

app.get(
  '/ws',
  upgradeWebSocket(() => ({
    onOpen(_, ws) {
      registerClient(ws)
    },
    onClose(_, ws) {
      removeClient(ws)
    },
  })),
)

app.get('/health', c => c.json({ ok: true }))
app.get('/api/status', c =>
  c.json({
    ok: true,
    version: '0.1.0',
    mcp_enabled: getConfig<boolean>('mcp_enabled', true),
  }),
)

app.route('/hook', hookRouter)
app.route('/api/sessions', sessionsRouter)
app.route('/api/issues', issuesRouter)
app.route('/api/config', configRouter)
app.route('/api/providers', providersRouter)
app.route('/api/stories', storiesRouter)
app.route('/api/tasks', tasksRouter)
app.route('/api/overview', overviewRouter)
app.route('/api/decisions', decisionsRouter)
app.route('/api/context-blocks', contextBlocksRouter)
app.route('/api/detection-rules', detectionRulesRouter)
app.route('/api/skills', skillsRouter)
app.route('/api/pulse', pulseRouter)
app.route('/api/search', searchRouter)

if (IS_PROD) {
  app.use('/*', serveStatic({ root: '../web/dist' }))
}

// MCP transport registry — keyed by SSEServerTransport session ID
const mcpTransports = new Map<string, SSEServerTransport>()
const mcpServer = createMcpServer()

function setupMcpRoutes(httpServer: ReturnType<typeof serve>) {
  // Prepend our listener so MCP routes are handled before Hono touches the response
  const existing = httpServer.rawListeners('request') as Array<
    (req: IncomingMessage, res: ServerResponse) => void
  >
  httpServer.removeAllListeners('request')

  httpServer.on('request', (req: IncomingMessage, res: ServerResponse) => {
    const url = req.url ?? ''

    if (url === '/mcp' && req.method === 'GET') {
      if (!getConfig<boolean>('mcp_enabled', true)) {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'MCP disabled' }))
        return
      }
      const transport = new SSEServerTransport('/mcp/message', res)
      mcpTransports.set(transport.sessionId, transport)
      transport.onclose = () => {
        mcpTransports.delete(transport.sessionId)
        unlinkMcpSession(transport.sessionId)
      }
      mcpServer.connect(transport).catch(err => {
        console.error('[mcp] connect error:', err)
      })
      return
    }

    if (url.startsWith('/mcp/message') && req.method === 'POST') {
      const sessionId = req.headers['x-mcp-session-id']
      const transport =
        typeof sessionId === 'string'
          ? mcpTransports.get(sessionId)
          : [...mcpTransports.values()][0]

      if (!transport) {
        res.writeHead(404, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ error: 'Unknown MCP session' }))
        return
      }

      transport.handlePostMessage(req, res).catch(err => {
        console.error('[mcp] message error:', err)
      })
      return
    }

    // All other requests fall through to Hono
    for (const listener of existing) {
      listener.call(httpServer, req, res)
    }
  })
}

async function main() {
  initDb()
  seedDatabase()
  registerClaudeHooks(PORT)
  registerMcpServer(PORT)
  startProcessWatcher()
  startIdleTimer()

  const httpServer = serve({ fetch: app.fetch, port: PORT }, () => {
    console.log(`[agent-lantern] server on http://localhost:${PORT}`)
    console.log(`[agent-lantern] MCP server at http://localhost:${PORT}/mcp`)
  })

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(
        `[agent-lantern] Port ${PORT} is already in use.\n` +
          `  If Agent Lantern is running: agent-lantern status\n` +
          `  To use a different port:    AL_PORT=<port> pnpm dev`,
      )
      process.exit(1)
    }
    throw err
  })

  injectWebSocket(httpServer)
  setupMcpRoutes(httpServer)
}

main().catch(err => {
  console.error('[agent-lantern] startup failed:', err)
  process.exit(1)
})
