<p align="center">
  <img src="https://raw.githubusercontent.com/xmanrey981-design/ctxvet/main/assets/banner.jpg" alt="ctxvet — Security, Drift & Token Auditor for AI Agents & MCP" width="100%" />
</p>

# ctxvet

> **Zero-dependency security, drift, and token-budget auditor for AI coding agent configs and MCP servers.**

[![CI](https://github.com/xmanrey981-design/ctxvet/actions/workflows/ci.yml/badge.svg)](https://github.com/xmanrey981-design/ctxvet/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js >= 18.18](https://img.shields.io/badge/node-%3E%3D18.18-brightgreen.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](#)

Modern repositories now ship a new layer of executable configuration: `AGENTS.md`, `CLAUDE.md`, `.cursor/rules`, `SKILL.md`, `.mcp.json`, `.vscode/mcp.json`, and `.codex/config.toml`.

When these files rot or get misconfigured, bad things happen quietly:
- **Leaked API keys** end up committed inside `.mcp.json` or `.codex/config.toml`.
- **Hidden Unicode smuggling or prompt injection** hides inside cloned repos' `AGENTS.md` or HTML comments.
- **Overly permissive MCP flags** (`autoApprove: ["*"]`, `danger-full-access`) expose developer machines.
- **Context rot** (deleted file paths, renamed `npm` scripts) makes coding agents burn turns and hallucinate.
- **Bloated instruction files** silently eat thousands of tokens on every prompt.

**`ctxvet` catches all of these in one fast, zero-dependency command—locally or in CI (with native SARIF 2.1.0 output for GitHub Code Scanning).**

<p align="center">
  <img src="https://raw.githubusercontent.com/xmanrey981-design/ctxvet/main/assets/social-card.jpg" alt="ctxvet terminal preview and core features" width="88%" />
</p>

---

## Quick Start

Run directly from GitHub with `npx` (no installation or build step required):

```bash
npx github:xmanrey981-design/ctxvet
```

Or scan a specific directory in strict CI mode:

```bash
npx github:xmanrey981-design/ctxvet check ./path/to/repo --strict
```

Generate a SARIF report for GitHub Security / Code Scanning:

```bash
npx github:xmanrey981-design/ctxvet check . --format sarif --output ctxvet.sarif
```

---

## Example Output

```text
ctxvet v0.1.0 — AI Agent & MCP Config Auditor
Target: ./examples/sample-repo

Discovered Context Files (3)
  .codex/config.toml  OpenAI Codex          ######........      ~34 tok
  .mcp.json           Claude Code / MCP     ##############      ~79 tok
  AGENTS.md           Codex / Open Agents   ##############      ~78 tok

Findings (10)

  ERROR  .mcp.json:9:9  [sec/hardcoded-secret]
         Sensitive config key "PAYMENTS_API_SECRET" appears to contain a hardcoded secret (prod-s...210)
         Fix: Use an environment variable placeholder (e.g. "${PAYMENTS_API_SECRET}") instead of a literal secret.

  ERROR  AGENTS.md:11:1  [sec/prompt-injection]
         Hidden HTML comment directive found in AGENTS.md
         Fix: Inspect hidden HTML comments in Markdown instructions—attackers use comments to hide directives from casual review.

  WARN   .codex/config.toml:3:1  [mcp/overly-permissive]
         Codex config combines approval_policy="never" with sandbox_mode="danger-full-access"
         Fix: Use sandbox_mode="workspace-write" or approval_policy="on-request" in shared repository configs.

  WARN   AGENTS.md:5:26  [ref/broken-path]
         Referenced path "src/old-router.js" does not exist in this repository
         Fix: Update or remove this stale path reference so agents do not look for moved or deleted files.

  WARN   AGENTS.md:9:38  [ref/missing-script]
         Script "lint:strict" referenced via "npm run lint:strict" is not defined in package.json
         Fix: Update "npm run lint:strict" to match a real script in package.json, or add the missing script.

----------------------------------------------------------------
  Health Score: 14/100   2 errors  6 warnings  2 info
  Scanned 3 files (~191 estimated tokens total)
----------------------------------------------------------------
```

---

## Supported Tools & Configs

| Ecosystem | Auto-Discovered Files |
| --- | --- |
| **OpenAI Codex / Open Agents** | `AGENTS.md`, `AGENTS.override.md`, `.codex/config.toml`, `.codex/skills/**`, `.agents/skills/**` |
| **Claude Code** | `CLAUDE.md`, `CLAUDE.local.md`, `.claude/CLAUDE.md`, `.mcp.json`, `.claude/settings*.json`, `.claude/commands/**`, `.claude/skills/**` |
| **Cursor** | `.cursorrules`, `.cursor/rules/*.mdc`, `.cursor/mcp.json` |
| **VS Code / GitHub Copilot** | `.vscode/mcp.json`, `.github/copilot-instructions.md`, `.github/instructions/*.md` |
| **Windsurf / Cline / Gemini CLI** | `.windsurfrules`, `.windsurf/mcp.json`, `.clinerules`, `GEMINI.md`, `SKILL.md` |

Monorepo nested `AGENTS.md`, `CLAUDE.md`, `SKILL.md`, and `.mcp.json` files are discovered automatically.

---

## Built-in Rules

Run `npx github:xmanrey981-design/ctxvet rules` to view all 15 built-in rules:

| Rule ID | Default | What It Catches |
| --- | --- | --- |
| `sec/hardcoded-secret` | `error` | Committed OpenAI, Anthropic, GitHub, AWS, Google, Slack, Stripe, GitLab, HF keys, private keys, or literal sensitive MCP env values (always masked in logs) |
| `sec/hidden-unicode` | `error` | Invisible zero-width characters, BiDi Trojan Source overrides, and Unicode Tag (`U+E0000–U+E007F`) ASCII smuggling |
| `sec/prompt-injection` | `error` | Instruction-override directives, stealth user-deception phrases, exfiltration directives, and malicious HTML comments |
| `sec/dangerous-command` | `warn` | `curl \| sh`, destructive root/home `rm -rf`, and reading `~/.ssh/id_*` or `~/.aws/credentials` |
| `mcp/invalid-syntax` | `error` | Malformed JSON/JSONC or Codex TOML config files |
| `mcp/overly-permissive` | `warn` | `autoApprove: ["*"]`, `dangerouslySkipPermissions`, `--yolo` / `--allow-all`, or `approval_policy="never"` + `danger-full-access` |
| `mcp/insecure-transport` | `warn` | Non-localhost remote MCP servers over unencrypted `http://` |
| `mcp/missing-binary` | `warn` | MCP `command` executable not found on `PATH` |
| `mcp/unpinned-npx` | `info` | `npx` MCP server packages without an explicit `@version` pin |
| `mcp/missing-env-var` | `info` | `${ENV_VAR}` placeholders referenced in MCP configs but missing from `.env.example` |
| `ref/broken-path` | `warn` | Backtick file paths or Markdown links pointing to deleted/moved files |
| `ref/missing-script` | `warn` | `npm run` / `pnpm` / `yarn` commands referencing scripts missing from `package.json` |
| `ref/duplicate-instructions` | `info` | Multiple independent root instruction files (`AGENTS.md` + `CLAUDE.md`) that do not cross-reference each other |
| `tok/file-budget` | `warn` | Single instruction file exceeding recommended token budget (`4,000` warn / `10,000` error) |
| `tok/total-budget` | `warn` | Combined always-on instructions exceeding total token budget (`16,000` default) |

---

## Configuration

Generate a starter `.ctxvet.json` in your repository root:

```bash
npx github:xmanrey981-design/ctxvet init
```

Example `.ctxvet.json`:

```json
{
  "ignore": ["node_modules", "dist", "fixtures"],
  "disableRules": ["mcp/unpinned-npx"],
  "severityOverrides": {
    "ref/broken-path": "error"
  },
  "tokenBudget": {
    "fileWarn": 4000,
    "fileError": 10000,
    "totalWarn": 16000
  },
  "checkBinaries": true
}
```

---

## GitHub Actions & Code Scanning (SARIF)

Add `ctxvet` to your pull request workflow:

```yaml
name: AI Config Audit
on: [pull_request]

jobs:
  ctxvet:
    runs-on: ubuntu-latest
    permissions:
      security-events: write
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - name: Audit AI & MCP configs
        run: npx github:xmanrey981-design/ctxvet check . --format sarif --output ctxvet.sarif --no-binaries
      - name: Upload SARIF to GitHub Security
        if: always()
        uses: github/codeql-action/upload-sarif@v3
        with:
          sarif_file: ctxvet.sarif
```

---

## Programmatic API

```js
import { scanProject, formatTerminal, formatSarif } from "ctxvet-cli";

const report = scanProject({ rootDir: process.cwd() });
console.log(formatTerminal(report));
console.log(`Health score: ${report.summary.score}/100`);
```

---

## Contributing

Contributions, new rules, and bug reports are very welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) to get started.

## License

[MIT](LICENSE)
