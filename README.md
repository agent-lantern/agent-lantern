<div align="center">

<img src=".github/assets/logo.svg" alt="Agent Lantern" width="72" />

# Agent Lantern

**A control plane for AI coding agents.**

Agent Lantern is the management layer that sits above your AI coding agents — giving you real-time visibility, cost control, issue escalation, decision logging, and context management across every session in one place.

> **Early development.** Agent Lantern is actively being built. Claude Code is the fully supported provider today. Extended support for Gemini CLI and Codex CLI is planned and coming soon.

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![CI](https://github.com/agent-lantern/agent-lantern/actions/workflows/ci.yml/badge.svg)](https://github.com/agent-lantern/agent-lantern/actions/workflows/ci.yml)
[![Status: Early Dev](https://img.shields.io/badge/status-early%20development-orange)](https://github.com/agent-lantern/agent-lantern)

[**Quickstart**](#quickstart) · [**Features**](#features) · [**Architecture**](#architecture) · [**Contributing**](CONTRIBUTING.md)

---

![Agent Lantern — Story Board](.github/assets/screenshot-storyboard.png)

> *Organize work into stories, track cost per task, and see every agent's progress in one place.*

</div>

---

## Features

### Story Board — feature-level progress tracking

<img src=".github/assets/screenshot-storyboard.png" alt="Story Board screenshot" />

Group tasks into stories with optional budgets. Switch between list and timeline views to see where work stands across every agent and repo. Click any story for the full task breakdown and per-session cost history.

---

### Live View — watch every agent in real time

<img src=".github/assets/screenshot-live-view.png" alt="Live View screenshot" />

Every active session appears as a card: health status, current file, token burn rate, and elapsed time. Click any card to open the full event timeline.

---

### Escalations — automatic issue detection

<img src=".github/assets/screenshot-escalations.png" alt="Escalations screenshot" />

Agent Lantern watches every event stream and surfaces five issue patterns automatically:

| Pattern | Trigger |
|---|---|
| Build failure loop | Same test or build command failing 3+ times |
| Rate limit hit | Provider rate-limit error in the event stream |
| Context overflow | Token count approaching the model's context window |
| Permission block | Tool call rejected by a missing permission |
| Long idle | No events for more than 5 minutes |

---

### Decision Log — every architectural choice, searchable

<img src=".github/assets/screenshot-decisions.png" alt="Decision Log screenshot" />

Agents log decisions as they work. Each entry captures context, rationale, and confidence. Export any decision as an ADR-formatted markdown file.

---

### Graph View — knowledge graph across all sessions

<img src=".github/assets/screenshot-graph.png" alt="Graph View screenshot" />

Force-directed graph that shows relationships between sessions, stories, and decisions. Switch between **knowledge mode** (what was decided and how it connects) and **context usage mode** (which context blocks each session pulled in).

---

### Pulse — cost and usage telemetry

<img src=".github/assets/screenshot-pulse.png" alt="Pulse screenshot" />

Daily, monthly, and yearly breakdowns of token usage and cost per provider. Spot expensive sessions, track budget burn across stories, and see which models are getting the most use.

---

## Quickstart

### Prerequisites

- Node.js 20+
- pnpm 9+ (`npm install -g pnpm`)
- At least one of: Claude Code, Gemini CLI, or Codex CLI

### Run from source

```bash
git clone https://github.com/agent-lantern/agent-lantern.git
cd agent-lantern
pnpm install
pnpm dev
```

The dashboard opens at **http://localhost:5173**. The API server runs on **http://localhost:7842**.

Claude Code hooks are registered automatically on first start. Open a Claude Code session anywhere on your machine and it will appear in Live View within seconds.

### Install the CLI *(coming soon)*

```bash
npm install -g agent-lantern
agent-lantern start        # start server + open dashboard
agent-lantern status       # check if server is running
agent-lantern doctor       # verify hooks are wired correctly
agent-lantern stop         # stop the background server
```

---

## Provider plugins

Each agent CLI connects via a lightweight hook plugin. Claude Code is the primary supported provider today — Gemini CLI and Codex CLI integrations are in progress.

### Claude Code ✅ Supported

Hooks are registered automatically when the server starts. To manage manually:

```bash
npx @agent-lantern/claude register    # wire hooks into ~/.claude/settings.json
npx @agent-lantern/claude unregister  # remove hooks
npx @agent-lantern/claude status      # check registration
```

### Gemini CLI 🔜 Coming soon

```bash
npx @agent-lantern/gemini register
npx @agent-lantern/gemini unregister
```

### Codex CLI 🔜 Coming soon

```bash
npx @agent-lantern/codex register
npx @agent-lantern/codex unregister
```

---

## Architecture

```mermaid
graph TD
    Browser["Browser\nReact SPA · localhost:5173"]
    Server["Agent Lantern Server\nHono · Node.js · localhost:7842"]
    DB["SQLite\nsessions · events · issues · decisions · stories"]
    Claude["Claude Code\nhook scripts\n~/.claude/settings.json"]
    Gemini["Gemini CLI\nhook scripts\n~/.gemini/settings.json"]
    Codex["Codex CLI\nhook scripts\n~/.codex/hooks.json"]

    Browser -- "REST + WebSocket" --> Server
    Server --> DB
    Claude -- "HTTP POST /hook/*" --> Server
    Gemini -- "HTTP POST /hook/*" --> Server
    Codex -- "HTTP POST /hook/*" --> Server
```

### Monorepo layout

```
agent-lantern/
├── apps/
│   ├── server/          @am/server  — Hono API + WebSocket + SQLite
│   └── web/             @am/web     — React dashboard (Vite + shadcn/ui)
├── packages/
│   ├── shared/          @am/shared  — TypeScript types (server + web + plugins)
│   ├── claude-plugin/               — Claude Code hook scripts
│   ├── gemini-plugin/               — Gemini CLI hook scripts
│   ├── codex-plugin/                — Codex CLI hook scripts
│   └── cli/             agent-lantern — `start`, `stop`, `status`, `doctor`
└── ...
```

---

## Configuration

All settings live in the dashboard under **Settings → Configuration**. Key defaults:

| Key | Default | Description |
|---|---|---|
| `session_idle_timeout_ms` | `300000` | Mark session idle after 5 min of no events |
| `budget_alert_pct` | `80` | Alert when session hits 80% of budget |
| `context_inject_enabled` | `true` | Inject context blocks at session start |
| `staleness_days` | `14` | Flag context blocks stale after 14 days |

---

## Development

```bash
pnpm install           # install all dependencies
pnpm dev               # start server + web in parallel
pnpm typecheck         # typecheck all packages
pnpm lint              # ESLint
pnpm format            # Prettier (writes files)
pnpm test              # run tests
```

### Database

Agent Lantern stores data at `~/.agent-lantern/data.db` (SQLite, WAL mode). Migrations run automatically on server start.

```bash
pnpm --filter @am/server db:generate   # create migration after schema changes
pnpm --filter @am/server db:migrate    # apply manually
```

---

## Roadmap

- [ ] `agent-lantern` CLI — single-command install and start
- [ ] MCP server — agents call back into Agent Lantern mid-session
- [ ] Decision auto-extraction — AI bridge to pull decisions from transcripts
- [ ] Budget enforcement — hard-stop sessions that exceed story budget
- [ ] Notification delivery — Slack / webhook / email on escalation
- [ ] Session resume — one-click continuation of idle sessions

---

## Contributing

We welcome contributions of all kinds. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request.

- **Bug reports** → [GitHub Issues](https://github.com/agent-lantern/agent-lantern/issues)
- **Feature requests** → [GitHub Discussions](https://github.com/agent-lantern/agent-lantern/discussions)
- **Security vulnerabilities** → see [SECURITY.md](SECURITY.md)

---

## License

MIT — see [LICENSE](LICENSE).
