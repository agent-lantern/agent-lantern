# Contributing to Agent Lantern

Thank you for taking the time to contribute. This document covers everything you need to get a development environment running and submit a pull request.

## Table of contents

- [Code of conduct](#code-of-conduct)
- [Getting started](#getting-started)
- [Project structure](#project-structure)
- [Development workflow](#development-workflow)
- [Submitting a pull request](#submitting-a-pull-request)
- [Commit style](#commit-style)
- [Reporting bugs](#reporting-bugs)

---

## Code of conduct

This project follows the [Contributor Covenant Code of Conduct](CODE_OF_CONDUCT.md). By participating you agree to abide by its terms.

---

## Getting started

### Prerequisites

- **Node.js** 20 or later (see `.nvmrc`)
- **pnpm** 9 or later — `npm install -g pnpm`
- One of: Claude Code, Gemini CLI, or Codex CLI (to generate real test data)

### Fork and clone

```bash
git clone https://github.com/<your-username>/agent-lantern.git
cd agent-lantern
pnpm install
pnpm dev
```

Open **http://localhost:5173** for the dashboard. The API server runs on **http://localhost:7842**.

---

## Project structure

```
apps/server/src/
  index.ts           Entry point — Hono app, route registration
  db/                Schema, migrations, seed
  http/routes/       One file per resource (sessions, issues, decisions …)
  intel/engine.ts    Issue detection rules
  claude/            Hook script generation + registration
  lifecycle/         Session state machine
  watchers/          Background process monitoring

apps/web/src/
  pages/             One file per route (Overview, LiveView, Sessions …)
  components/        Shell, Sidebar, Topbar + shared UI
  hooks/             useLiveSessions, useLiveIssues (WebSocket)
  lib/               api.ts, format.ts, theme.ts

packages/shared/src/ TypeScript types used by server + web + plugins
packages/claude-plugin/src/  Hook scripts + register/unregister logic
```

---

## Development workflow

### Running a subset

```bash
pnpm --filter @am/server dev    # server only
pnpm --filter @am/web dev       # web only
```

### Typecheck

```bash
pnpm typecheck
```

### Lint and format

```bash
pnpm lint       # ESLint
pnpm format     # Prettier (writes files)
pnpm format:check  # Prettier (CI mode — exits non-zero on diff)
```

### Tests

```bash
pnpm test
```

Tests live next to the source files as `*.test.ts`. The server uses Vitest; the web uses Vitest + jsdom.

### Database schema changes

After editing `apps/server/src/db/schema.ts`:

```bash
pnpm --filter @am/server db:generate   # create a new migration file
pnpm --filter @am/server db:migrate    # apply it
```

Never hand-edit files in `drizzle/` — they are generated.

---

## Submitting a pull request

1. **Create a branch** from `main`: `git checkout -b feat/my-feature`
2. **Make your changes**, keeping each commit focused
3. **Run the full check suite** before pushing:
   ```bash
   pnpm typecheck && pnpm lint && pnpm test
   ```
4. **Push** and open a PR against `main`
5. Fill in the PR template — describe _what_ changed and _why_, not just _how_

### PR checklist

- [ ] Typechecks pass (`pnpm typecheck`)
- [ ] Lint passes (`pnpm lint`)
- [ ] Tests pass or new tests added for new behaviour (`pnpm test`)
- [ ] No `console.log` left in production paths
- [ ] New API routes documented in `technical-design/03-api-contracts.md` if applicable

---

## Commit style

We follow [Conventional Commits](https://www.conventionalcommits.org/):

```
feat: add session resume endpoint
fix: correct token count overflow on 32-bit systems
docs: update quickstart in README
chore: bump drizzle-orm to 0.39
refactor: extract issue dedup logic into helper
test: add unit tests for pulse bucket distribution
```

Keep the subject line under 72 characters. Use the body for _why_, not _what_.

---

## Reporting bugs

Open a [GitHub Issue](https://github.com/agent-lantern/agent-lantern/issues/new?template=bug_report.yml) and include:

- Agent Lantern version (`agent-lantern --version` or the git SHA)
- OS and Node version
- Provider and CLI version (e.g. `claude --version`)
- Steps to reproduce
- What you expected vs what happened
- Relevant server logs (`~/.agent-lantern/` or terminal output)
