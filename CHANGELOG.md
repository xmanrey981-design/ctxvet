# Changelog

All notable changes to this project will be documented in this file.

## [0.1.0] - 2026-12-15
### Added
- Zero-dependency CLI (`ctxvet check`, `ctxvet rules`, `ctxvet init`) and programmatic API.
- Auto-discovery for `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.cursorrules`, `.cursor/rules/*.mdc`, `.github/copilot-instructions.md`, `SKILL.md`, `.mcp.json`, `.cursor/mcp.json`, `.vscode/mcp.json`, `.windsurf/mcp.json`, `.claude/settings.json`, and `.codex/config.toml`.
- Built-in JSONC, TOML, and Markdown reference parsers.
- 15 audit rules across Security, MCP Configs, Context Rot / References, and Token Budgets.
- Terminal, JSON, and SARIF 2.1.0 formatters for GitHub Code Scanning.
- Composite GitHub Action (`action.yml`) and unit/integration test suite.
