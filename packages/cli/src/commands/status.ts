import { isRunning, readPort, readPid } from '../lib/pid'

export async function status() {
  if (!isRunning()) {
    console.log('Agent Lantern: stopped')
    return
  }

  const port = readPort()
  const pid = readPid()

  try {
    const res = await fetch(`http://localhost:${port}/api/status`)
    const data = (await res.json()) as Record<string, unknown>
    console.log('Agent Lantern: running')
    console.log(`  PID:         ${pid}`)
    console.log(`  Port:        ${port}`)
    console.log(`  Version:     ${data.version}`)
    console.log(`  MCP:         ${data.mcp_enabled ? 'enabled' : 'disabled'}`)
    console.log(`  Dashboard:   http://localhost:${port}`)
  } catch {
    console.log(`Agent Lantern: PID ${pid} is running but server not responding on port ${port}`)
    console.log(`  Try: agent-lantern restart`)
  }
}
