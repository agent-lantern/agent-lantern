# Changelog

All notable changes to Agent Lantern are documented here.

Format follows [Keep a Changelog](https://keepachangelog.com/en/1.0.0/). Agent Lantern uses [Semantic Versioning](https://semver.org/).

---

## [Unreleased]

### Added

- Initial public release
- Live View — real-time session grid with health status and token burn rate
- Escalations — automatic issue detection for build loops, rate limits, context overflow, permission blocks
- Story Board — list and timeline views with budget bars and task breakdown
- Session detail with event timeline, handoff brief, and decision sidebar
- Decision Log — searchable, exportable as ADRs
- Context Library — reusable context blocks with global / project / repo scope
- Graph View — force-directed knowledge graph (knowledge mode + context usage mode)
- Pulse — daily / monthly / yearly telemetry charts
- Overview dashboard with stat cards, sparkline, activity feed, and live session list
- Settings — Profile, Notifications, Workspace, Providers, and Configuration tabs
- Multi-provider support: Claude Code, Gemini CLI, Codex CLI
- WebSocket real-time push for sessions, events, and issues
- SQLite persistence via Drizzle ORM (WAL mode)
- Hono API server with CORS and static file serving in production

[Unreleased]: https://github.com/agent-lantern/agent-lantern/compare/HEAD...HEAD
