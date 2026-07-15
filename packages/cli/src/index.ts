#!/usr/bin/env node
import { start, StartArgs } from './commands/start'
import { stop } from './commands/stop'
import { restart } from './commands/restart'
import { status } from './commands/status'
import { logs } from './commands/logs'
import { doctor } from './commands/doctor'

const [, , cmd, ...args] = process.argv

function parseStartArgs(args: string[]): StartArgs {
  const opts: StartArgs = { port: 7842, open: true, foreground: false, logLevel: 'info' }
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--port') opts.port = Number(args[++i])
    if (args[i] === '--no-open') opts.open = false
    if (args[i] === '--foreground') opts.foreground = true
    if (args[i] === '--log-level') opts.logLevel = args[++i]
  }
  return opts
}

function numArg(args: string[], flag: string, def: number): number {
  const i = args.indexOf(flag)
  return i !== -1 && args[i + 1] ? Number(args[i + 1]) : def
}

function printHelp() {
  console.log(`
Agent Lantern — observability and control for AI coding agents

Usage:
  agent-lantern start [options]    Start the server (daemonized)
  agent-lantern stop               Stop the server
  agent-lantern restart [options]  Restart the server
  agent-lantern status             Show server status
  agent-lantern logs [-f] [-n N]   Show server logs
  agent-lantern doctor             Verify hooks, MCP, and connectivity
  agent-lantern --version          Show version
  agent-lantern --help             Show this help

Start options:
  --port <n>      Port to listen on (default: 7842)
  --no-open       Do not open the browser after starting
  --foreground    Run in foreground instead of daemonizing
  --log-level     silent | error | warn | info | debug  (default: info)
`.trim())
}

async function main() {
  switch (cmd) {
    case 'start':
      return start(parseStartArgs(args))
    case 'stop':
      return stop()
    case 'restart':
      return restart(parseStartArgs(args))
    case 'status':
      return status()
    case 'logs':
      return logs({ follow: args.includes('-f'), lines: numArg(args, '-n', 50) })
    case 'doctor':
      return doctor()
    case '--version':
    case '-v':
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      console.log(require('../package.json').version)
      return
    case '--help':
    case '-h':
    case undefined:
      printHelp()
      return
    default:
      console.error(`Unknown command: ${cmd}\nRun \`agent-lantern --help\` for usage.`)
      process.exit(1)
  }
}

main().catch(err => {
  console.error(err instanceof Error ? err.message : String(err))
  process.exit(1)
})
