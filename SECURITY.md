# Security Policy

## Supported versions

| Version | Supported        |
| ------- | ---------------- |
| latest  | ✅               |
| < 1.0   | ❌ (pre-release) |

## Reporting a vulnerability

**Please do not open a public GitHub issue for security vulnerabilities.**

Report security issues by emailing **security@agent-lantern.dev** (or opening a [GitHub Security Advisory](https://github.com/agent-lantern/agent-lantern/security/advisories/new) if email is unavailable).

Include:

- A description of the vulnerability and its potential impact
- Steps to reproduce (proof-of-concept code if possible)
- Any suggested mitigations you are aware of

You will receive an acknowledgement within 48 hours and a more detailed response within 7 days indicating the next steps.

## Scope

Agent Lantern runs as a local server on `127.0.0.1` and is intended for single-user or trusted-network use. The following are considered in scope:

- Remote code execution via hook payloads or API endpoints
- Path traversal or arbitrary file read/write
- Authentication bypass (if auth is added in a future version)
- Stored XSS in the dashboard

Out of scope: issues that require physical access to the machine, or that only affect users who have intentionally misconfigured the server to be publicly accessible.
