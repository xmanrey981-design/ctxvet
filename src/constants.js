export const VERSION = "0.1.0";

export const DEFAULT_CONFIG = Object.freeze({
  ignore: ["node_modules", ".git", "dist", "build", "coverage", ".next", ".venv", "venv", "vendor"],
  disableRules: [],
  severityOverrides: {},
  tokenBudget: {
    fileWarn: 4000,
    fileError: 10000,
    totalWarn: 16000,
  },
  checkBinaries: true,
});

/**
 * Known static paths (relative to repo root) for AI agent instructions and MCP configs.
 */
export const KNOWN_ROOT_FILES = [
  { relPath: "AGENTS.md", kind: "instruction", tool: "Codex / Open Agents" },
  { relPath: "AGENTS.override.md", kind: "instruction", tool: "Codex / Open Agents" },
  { relPath: "CLAUDE.md", kind: "instruction", tool: "Claude Code" },
  { relPath: "CLAUDE.local.md", kind: "instruction", tool: "Claude Code" },
  { relPath: ".claude/CLAUDE.md", kind: "instruction", tool: "Claude Code" },
  { relPath: "GEMINI.md", kind: "instruction", tool: "Gemini CLI" },
  { relPath: ".cursorrules", kind: "instruction", tool: "Cursor (Legacy)" },
  { relPath: ".windsurfrules", kind: "instruction", tool: "Windsurf" },
  { relPath: ".clinerules", kind: "instruction", tool: "Cline" },
  { relPath: ".github/copilot-instructions.md", kind: "instruction", tool: "GitHub Copilot" },
  { relPath: "SKILL.md", kind: "skill", tool: "Agent Skill" },

  { relPath: ".mcp.json", kind: "mcp-config", tool: "Claude Code / MCP" },
  { relPath: "mcp.json", kind: "mcp-config", tool: "MCP" },
  { relPath: ".cursor/mcp.json", kind: "mcp-config", tool: "Cursor" },
  { relPath: ".vscode/mcp.json", kind: "mcp-config", tool: "VS Code" },
  { relPath: ".windsurf/mcp.json", kind: "mcp-config", tool: "Windsurf" },
  { relPath: ".claude/settings.json", kind: "mcp-config", tool: "Claude Code" },
  { relPath: ".claude/settings.local.json", kind: "mcp-config", tool: "Claude Code" },
  { relPath: ".codex/config.toml", kind: "codex-config", tool: "OpenAI Codex" },
];

/**
 * Known directories containing agent rules, skills, or prompts.
 */
export const KNOWN_GLOB_DIRS = [
  { dir: ".cursor/rules", extensions: [".mdc", ".md"], kind: "instruction", tool: "Cursor Rules" },
  { dir: ".github/instructions", extensions: [".md"], kind: "instruction", tool: "GitHub Copilot" },
  { dir: ".claude/commands", extensions: [".md"], kind: "instruction", tool: "Claude Code Commands" },
  { dir: ".claude/skills", extensions: [".md"], kind: "skill", tool: "Claude Code Skills" },
  { dir: ".codex/skills", extensions: [".md"], kind: "skill", tool: "Codex Skills" },
  { dir: ".agents/skills", extensions: [".md"], kind: "skill", tool: "Agent Skills" },
  { dir: "skills", filenameMatch: "SKILL.md", kind: "skill", tool: "Agent Skills" },
];

/**
 * Full rule catalog for documentation, `ctxvet rules`, and SARIF metadata.
 */
export const RULES = Object.freeze({
  "sec/hardcoded-secret": {
    id: "sec/hardcoded-secret",
    defaultSeverity: "error",
    category: "security",
    shortDescription: "Hardcoded API key, token, or private key in agent/MCP config",
    help: "Move secrets into environment variables and reference them with ${ENV_VAR} instead of committing plaintext credentials.",
  },
  "sec/hidden-unicode": {
    id: "sec/hidden-unicode",
    defaultSeverity: "error",
    category: "security",
    shortDescription: "Hidden or bidirectional Unicode characters detected (possible prompt smuggling)",
    help: "Remove invisible zero-width, Unicode Tag (U+E0000-U+E007F), or BiDi override characters that can hide malicious instructions from reviewers.",
  },
  "sec/prompt-injection": {
    id: "sec/prompt-injection",
    defaultSeverity: "error",
    category: "security",
    shortDescription: "Suspicious instruction-override or data-exfiltration pattern detected",
    help: "Review the flagged line carefully. Agent instructions should not tell models to ignore safety rules, hide actions, or exfiltrate secrets.",
  },
  "sec/dangerous-command": {
    id: "sec/dangerous-command",
    defaultSeverity: "warn",
    category: "security",
    shortDescription: "Dangerous shell pattern (remote pipe-to-shell or sensitive path access)",
    help: "Avoid piping remote URLs directly into sh/bash or instructing agents to read ~/.ssh, ~/.aws, or credential stores.",
  },
  "mcp/invalid-syntax": {
    id: "mcp/invalid-syntax",
    defaultSeverity: "error",
    category: "mcp",
    shortDescription: "Malformed JSON/JSONC or TOML configuration file",
    help: "Fix syntax errors so AI clients can load your MCP or agent configuration cleanly.",
  },
  "mcp/overly-permissive": {
    id: "mcp/overly-permissive",
    defaultSeverity: "warn",
    category: "mcp",
    shortDescription: "Overly broad auto-approval or unrestricted sandbox setting",
    help: "Scope autoApprove lists to specific safe read-only tools and avoid full-access or yolo modes in shared repository configs.",
  },
  "mcp/insecure-transport": {
    id: "mcp/insecure-transport",
    defaultSeverity: "warn",
    category: "mcp",
    shortDescription: "Non-local MCP server configured over unencrypted HTTP",
    help: "Use HTTPS for remote MCP server URLs to protect tool inputs, outputs, and auth headers in transit.",
  },
  "mcp/missing-binary": {
    id: "mcp/missing-binary",
    defaultSeverity: "warn",
    category: "mcp",
    shortDescription: "MCP server command binary was not found on PATH",
    help: "Install the required runtime/binary or document the prerequisite clearly for contributors.",
  },
  "mcp/unpinned-npx": {
    id: "mcp/unpinned-npx",
    defaultSeverity: "info",
    category: "mcp",
    shortDescription: "MCP server uses npx without a pinned package version",
    help: "Pin npx MCP packages to a specific version (e.g. pkg@1.2.3) to prevent supply-chain drift.",
  },
  "mcp/missing-env-var": {
    id: "mcp/missing-env-var",
    defaultSeverity: "info",
    category: "mcp",
    shortDescription: "Referenced environment variable not documented in .env.example",
    help: "Document required MCP environment variables in .env.example so new contributors know what to configure.",
  },
  "ref/broken-path": {
    id: "ref/broken-path",
    defaultSeverity: "warn",
    category: "references",
    shortDescription: "Referenced repository file or directory does not exist (context rot)",
    help: "Update or remove stale file paths so agents do not waste turns looking for moved or deleted files.",
  },
  "ref/missing-script": {
    id: "ref/missing-script",
    defaultSeverity: "warn",
    category: "references",
    shortDescription: "Referenced package.json script does not exist",
    help: "Keep command examples in agent instructions synchronized with scripts in package.json.",
  },
  "ref/duplicate-instructions": {
    id: "ref/duplicate-instructions",
    defaultSeverity: "info",
    category: "references",
    shortDescription: "Multiple overlapping root agent instruction files detected",
    help: "Consider maintaining one canonical AGENTS.md and referencing it from tool-specific files to prevent drift.",
  },
  "tok/file-budget": {
    id: "tok/file-budget",
    defaultSeverity: "warn",
    category: "tokens",
    shortDescription: "Instruction file exceeds recommended token budget",
    help: "Split verbose guides into modular skills or linked docs loaded on demand so every prompt stays lean.",
  },
  "tok/total-budget": {
    id: "tok/total-budget",
    defaultSeverity: "warn",
    category: "tokens",
    shortDescription: "Combined always-on agent instructions exceed recommended total token budget",
    help: "Consolidate duplicated rules across instruction files to reduce prompt overhead and cache misses.",
  },
});
