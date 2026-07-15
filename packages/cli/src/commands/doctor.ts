import fs from 'fs'
import path from 'path'
import os from 'os'
import { isRunning, readPort } from '../lib/pid'
import { DATA_DIR } from '../lib/paths'

interface Check {
  label: string
  ok: boolean
  fix?: string
}

export async function doctor() {
  console.log('agent-lantern doctor\n')
  const checks: Check[] = []

  // 1. Node.js version
  const nodeVer = Number(process.version.slice(1).split('.')[0])
  checks.push({
    label: `Node.js version (${process.version})`,
    ok: nodeVer >= 20,
    fix: 'Install Node.js 20+ from https://nodejs.org',
  })

  // 2. Server running
  const running = isRunning()
  checks.push({
    label: 'Server process running',
    ok: running,
    fix: 'Run: agent-lantern start',
  })

  // 3. Server reachable (only if running)
  if (running) {
    const port = readPort()
    let reachable = false
    try {
      const res = await fetch(`http://localhost:${port}/health`, { signal: AbortSignal.timeout(3000) })
      reachable = res.ok
    } catch { /* not reachable */ }
    checks.push({
      label: `Server reachable on port ${port}`,
      ok: reachable,
      fix: 'Check logs: agent-lantern logs',
    })
  }

  // 4. Data directory
  checks.push({
    label: `Data directory (~/.agent-lantern)`,
    ok: fs.existsSync(DATA_DIR),
    fix: 'Will be created automatically on first start',
  })

  // 5. Claude Code hooks
  const claudeSettings = path.join(os.homedir(), '.claude', 'settings.json')
  let claudeHooked = false
  try {
    const raw = fs.readFileSync(claudeSettings, 'utf8')
    claudeHooked = raw.includes('agent-lantern')
  } catch { /* settings not found */ }
  checks.push({
    label: 'Claude Code hooks registered',
    ok: claudeHooked,
    fix: 'Start the server (auto-registers on startup): agent-lantern start',
  })

  // 6. MCP registered
  let mcpRegistered = false
  try {
    const raw = fs.readFileSync(claudeSettings, 'utf8')
    const json = JSON.parse(raw) as Record<string, unknown>
    const mcpServers = json.mcpServers as Record<string, unknown> | undefined
    mcpRegistered = !!(mcpServers?.['agent-lantern'])
  } catch { /* settings not found or invalid */ }
  checks.push({
    label: 'MCP server registered in Claude Code',
    ok: mcpRegistered,
    fix: 'Start the server (auto-registers on startup): agent-lantern start',
  })

  // 7. Gemini CLI hooks (optional)
  const geminiSettings = path.join(os.homedir(), '.gemini', 'settings.json')
  const geminiInstalled = fs.existsSync(geminiSettings)
  if (geminiInstalled) {
    let geminiHooked = false
    try {
      geminiHooked = fs.readFileSync(geminiSettings, 'utf8').includes('agent-lantern')
    } catch { /* ok */ }
    checks.push({
      label: 'Gemini CLI hooks registered',
      ok: geminiHooked,
      fix: 'Run: npx @agent-lantern/gemini register',
    })
  }

  // Print results
  let allOk = true
  for (const c of checks) {
    const icon = c.ok ? '✓' : '✗'
    console.log(`  ${icon}  ${c.label}`)
    if (!c.ok) {
      allOk = false
      if (c.fix) console.log(`       → ${c.fix}`)
    }
  }

  console.log()
  if (allOk) {
    console.log('All checks passed. Agent Lantern is ready.')
  } else {
    console.log('Some checks failed. Follow the suggestions above, then run `agent-lantern doctor` again.')
    process.exit(1)
  }
}
