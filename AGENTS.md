# AGENTS.md

## Overview
`ctxvet` is a zero-dependency Node.js (ESM) CLI and library that audits AI coding agent instructions and MCP server configs for security risks, context rot, and token bloat.

## Repository Layout
- `bin/ctxvet.js` — CLI executable entrypoint
- `src/cli.js` — Argument parsing and subcommands (`check`, `rules`, `init`)
- `src/index.js` — Public programmatic API (`scanProject`, formatters)
- `src/discover.js` — Workspace discovery for agent instructions, skills, and MCP/Codex configs
- `src/parsers/` — Zero-dependency JSONC, TOML, and Markdown parsers
- `src/rules/` — Rule modules (`secrets`, `injection`, `mcp`, `references`, `tokens`)
- `src/formatters/` — Terminal, JSON, and SARIF 2.1.0 reporters
- `test/` — Unit and integration tests using `node:test`

## Commands
- Run all tests: `npm run test`
- Run self-audit: `npm run check:self`
- Preview demo findings: `npm run demo`

## Guidelines
- Keep runtime dependencies at zero (`dependencies: {}`).
- Add unit tests in `test/` for every new rule or parser behavior.
- Never include real vendor token prefixes directly in committed fixtures (construct synthetic tokens dynamically in tests).
