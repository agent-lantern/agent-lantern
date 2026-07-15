import { spawn } from 'child_process'
import fs from 'fs'
import { DATA_DIR, LOG_FILE, findServerEntry } from '../lib/paths'
import { isRunning, writePid, readPort } from '../lib/pid'
import { waitForServer } from '../lib/wait'
import { openBrowser } from '../lib/browser'

export interface StartArgs {
  port: number
  open: boolean
  foreground: boolean
  logLevel: string
}

async function portInUse(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://localhost:${port}/health`, {
      signal: AbortSignal.timeout(1500),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function start(args: StartArgs) {
  fs.mkdirSync(DATA_DIR, { recursive: true })

  // If a process with our PID is running, reuse it
  if (isRunning()) {
    const port = readPort()
    console.log(`Agent Lantern is already running at http://localhost:${port}`)
    if (args.open) openBrowser(`http://localhost:${port}`)
    return
  }

  // If something else is already serving on this port, don't collide
  if (await portInUse(args.port)) {
    console.log(`Something is already running on port ${args.port}.`)
    console.log(`If it's Agent Lantern, run \`agent-lantern status\`.`)
    console.log(`Otherwise use --port to pick a different port.`)
    return
  }

  const env = {
    ...process.env,
    AL_PORT: String(args.port),
    AL_LOG_LEVEL: args.logLevel,
    NODE_ENV: 'production',
  }

  if (args.foreground) {
    const serverEntry = findServerEntry()
    const child = spawn(process.execPath, [serverEntry], {
      stdio: 'inherit',
      env,
    })
    child.on('exit', code => process.exit(code ?? 0))
    return
  }

  const serverEntry = findServerEntry()

  // Use file descriptors directly so the child outlives the parent cleanly on all platforms
  const logFd = fs.openSync(LOG_FILE, 'a')
  fs.writeSync(logFd, `\n--- agent-lantern start ${new Date().toISOString()} ---\n`)

  const child = spawn(process.execPath, [serverEntry], {
    detached: true,
    stdio: ['ignore', logFd, logFd],
    env,
  })

  fs.closeSync(logFd)
  writePid(child.pid!, args.port)
  child.unref()

  process.stdout.write('Starting Agent Lantern')
  const ready = await waitForServer(args.port)

  if (!ready) {
    console.error(`\nServer did not respond within 15s. Check logs:\n  agent-lantern logs`)
    process.exit(1)
  }

  console.log(`\nAgent Lantern running at http://localhost:${args.port}`)
  console.log(`Logs: ${LOG_FILE}`)

  if (args.open) openBrowser(`http://localhost:${args.port}`)
}
