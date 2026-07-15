import fs from 'fs'
import path from 'path'
import os from 'os'

const AL_DIR = path.join(os.homedir(), '.agent-lantern')
const HOOKS_DIR = path.join(AL_DIR, 'hooks')
const SETTINGS = path.join(os.homedir(), '.claude', 'settings.json')
const PORT_FILE = path.join(AL_DIR, 'port')
const SKILL_DIR = path.join(os.homedir(), '.claude', 'skills', 'agent-lantern')

// MCP tool descriptions alone are visible to Claude, but nothing told it *when* to use
// them proactively (call get_context early, call rename_task once naming is a
// placeholder, etc.) — this is that missing instruction, using the same ~/.claude/skills
// convention this project's own skills.ts already scans for.
const AGENT_LANTERN_SKILL = `---
name: agent-lantern
description: Use when agent-lantern MCP tools are available (get_context, record_decision, flag_issue, update_task_status, rename_task, rename_story) — explains what each does and when to call it during a coding session.
---

# Agent Lantern

Agent Lantern is an external tool tracking this session's work as a Task under a Story. It exposes MCP tools you should use proactively, without being asked.

## get_context
Call this once, early in the session, before you start working. It returns project conventions, the handoff brief from the last session on this task, and prior architectural decisions. Skip it if you've already called it this session.

## record_decision
Call this whenever you make a non-obvious architectural or technical choice — picking a library, choosing an approach when there were real alternatives, a tradeoff a reviewer would want explained. Include what you considered and rejected, not just what you picked.

## flag_issue
Call this if you hit something a human should know about even if you work around it: a broken assumption, a missing dependency, an environment problem, something that took real effort to resolve.

## update_task_status
Call this when you finish the task, or when you're blocked and can't proceed without human input.

## rename_task / rename_story
The task and story tracking this work start with placeholder names (usually just the repo directory name, not descriptive of the actual work). If \`get_context\`'s response includes a "Naming" section, the current name is still a placeholder. Once you understand what this session is actually about — no need to wait until the end — call \`rename_task\` with a short, specific name (e.g. "Fix Story Board task detection", not "agentmanager" or "bug fix"). Only call \`rename_story\` too if the work represents a distinct feature or initiative broader than this one task. Each only works once; calling it again after it's already been named has no effect.
`

// Any hook entry whose command contains one of these strings is "ours" — including
// names this project has gone by before (.agentmanager, pre-rename) and the separate
// packages/claude-plugin registration path. Reconciliation prunes all of them and
// re-adds exactly the current canonical set, so renames/refactors/running both
// registration paths at once can never leave stale duplicates behind again.
const OWNED_MARKERS = ['.agent-lantern', '.agentmanager', 'claude-plugin']

function isOwnedEntry(entry: unknown): boolean {
  const json = JSON.stringify(entry)
  return OWNED_MARKERS.some(m => json.includes(m))
}

// Inline hook scripts written to ~/.agent-lantern/hooks/
// Each reads stdin, maps Claude Code payload fields, POSTs to the Agent Lantern server.
// Pure Node built-ins — no compilation, no dependencies.
const HOOK_SCRIPTS: Record<string, string> = {
  'pre-tool-use.js': `// Agent Lantern — PreToolUse hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'PreToolUse',sessionId:p.session_id,transcriptPath:p.transcript_path??null,toolName:p.tool_name,toolInput:p.tool_input,cwd:p.cwd,model:p.model,ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,

  'post-tool-use.js': `// Agent Lantern — PostToolUse hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'PostToolUse',sessionId:p.session_id,transcriptPath:p.transcript_path??null,toolName:p.tool_name,toolInput:p.tool_input,toolResult:p.tool_response,exitCode:p.exit_code??null,ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,

  'stop.js': `// Agent Lantern — Stop hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'Stop',sessionId:p.session_id,transcriptPath:p.transcript_path??null,stopReason:p.stop_reason,ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,

  'notification.js': `// Agent Lantern — Notification hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'Notification',sessionId:p.session_id,transcriptPath:p.transcript_path??null,message:p.message,level:p.level??'info',ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,

  'session-start.js': `// Agent Lantern — SessionStart hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'SessionStart',sessionId:p.session_id,transcriptPath:p.transcript_path??null,cwd:p.cwd??null,source:p.source??null,ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,

  'session-end.js': `// Agent Lantern — SessionEnd hook (auto-generated, do not edit)
;(function(){
const http=require('http'),fs=require('fs'),path=require('path'),os=require('os')
let d=''
process.stdin.setEncoding('utf8')
process.stdin.on('data',c=>d+=c)
process.stdin.on('end',()=>{
  let p;try{p=JSON.parse(d)}catch{process.exit(0)}
  let port=7842;try{port=+fs.readFileSync(path.join(os.homedir(),'.agent-lantern','port'),'utf8').trim()}catch{}
  const body=JSON.stringify({hook:'SessionEnd',sessionId:p.session_id,transcriptPath:p.transcript_path??null,reason:p.reason??null,ts:Date.now(),provider:'claude-code'})
  const req=http.request({hostname:'127.0.0.1',port,path:'/hook',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(body)},timeout:3000},()=>process.exit(0))
  req.on('error',()=>process.exit(0));req.on('timeout',()=>{req.destroy();process.exit(0)})
  req.write(body);req.end()
})
})()
`,
}

// Claude Code settings.json hook entries
const AL_HOOKS = {
  PreToolUse: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'pre-tool-use.js')}"` }],
    },
  ],
  PostToolUse: [
    {
      matcher: '.*',
      hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'post-tool-use.js')}"` }],
    },
  ],
  Stop: [{ hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'stop.js')}"` }] }],
  Notification: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'notification.js')}"` }] },
  ],
  SessionStart: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'session-start.js')}"` }] },
  ],
  SessionEnd: [
    { hooks: [{ type: 'command', command: `node "${path.join(HOOKS_DIR, 'session-end.js')}"` }] },
  ],
}

export function registerClaudeHooks(port: number) {
  // Write port file so hook scripts can discover the server port
  fs.mkdirSync(AL_DIR, { recursive: true })
  fs.mkdirSync(HOOKS_DIR, { recursive: true })
  fs.writeFileSync(PORT_FILE, String(port))

  // Write inline hook scripts
  for (const [name, content] of Object.entries(HOOK_SCRIPTS)) {
    fs.writeFileSync(path.join(HOOKS_DIR, name), content)
  }

  // Write/refresh the skill that tells Claude when to use the MCP tools below
  fs.mkdirSync(SKILL_DIR, { recursive: true })
  fs.writeFileSync(path.join(SKILL_DIR, 'SKILL.md'), AGENT_LANTERN_SKILL)

  // Update ~/.claude/settings.json
  let settings: Record<string, unknown> = {}
  try {
    settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8'))
  } catch {
    /* first run */
  }

  // Reconcile, not append: drop every entry we've ever owned (across renames and the
  // separate packages/claude-plugin path) and re-add exactly the current canonical
  // set. This is what makes registration idempotent across restarts and renames —
  // the old "add if marker missing" check let stale entries accumulate indefinitely
  // whenever the marker string itself changed (e.g. the .agentmanager → .agent-lantern
  // rename), since it never recognized old entries as "already there" to prune them.
  const hooks = (settings.hooks ?? {}) as Record<string, unknown[]>
  const eventKeys = new Set([...Object.keys(hooks), ...Object.keys(AL_HOOKS)])
  let changed = false

  for (const event of eventKeys) {
    const existing = (hooks[event] ?? []) as unknown[]
    const kept = existing.filter(e => !isOwnedEntry(e))
    const canonical = (AL_HOOKS as Record<string, unknown[]>)[event] ?? []
    const next = [...kept, ...canonical]
    if (JSON.stringify(next) !== JSON.stringify(existing)) {
      hooks[event] = next
      changed = true
    }
  }

  if (changed) {
    settings.hooks = hooks
    fs.mkdirSync(path.dirname(SETTINGS), { recursive: true })
    fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2))
    console.log(`[agent-lantern] Claude Code hooks reconciled in ${SETTINGS}`)
  } else {
    console.log('[agent-lantern] Claude Code hooks already up to date')
  }
}

export function unregisterClaudeHooks() {
  fs.rmSync(SKILL_DIR, { recursive: true, force: true })

  try {
    const settings = JSON.parse(fs.readFileSync(SETTINGS, 'utf8')) as Record<string, unknown>
    const hooks = (settings.hooks ?? {}) as Record<string, unknown[]>
    for (const event of Object.keys(hooks)) {
      hooks[event] = hooks[event].filter(e => !isOwnedEntry(e))
    }
    settings.hooks = hooks
    fs.writeFileSync(SETTINGS, JSON.stringify(settings, null, 2))
    console.log('[agent-lantern] Claude Code hooks removed')
  } catch {
    /* nothing to remove */
  }
}
