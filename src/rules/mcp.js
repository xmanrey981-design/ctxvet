import fs from "node:fs";
import path from "node:path";
import { parseJsonc } from "../parsers/jsonc.js";
import { parseToml } from "../parsers/toml.js";
import { commandExists } from "../utils/command.js";

const DANGEROUS_ARGS = new Set([
  "--allow-all",
  "--yolo",
  "--dangerously-skip-permissions",
  "--no-sandbox",
  "--disable-security",
]);

/**
 * Reads declared variable names from .env.example / .env.sample if present in the repo.
 * @param {string} rootDir
 */
function loadDocumentedEnvVars(rootDir) {
  const candidates = [".env.example", ".env.sample", ".env.template"];
  for (const name of candidates) {
    const p = path.join(rootDir, name);
    if (!fs.existsSync(p)) continue;
    try {
      const content = fs.readFileSync(p, "utf8");
      const vars = new Set();
      for (const line of content.split(/\r?\n/)) {
        const match = line.match(/^\s*(?:export\s+)?([A-Z_][A-Z0-9_]*)\s*=/);
        if (match) vars.add(match[1]);
      }
      return { exists: true, file: name, vars };
    } catch {
      return { exists: false, file: null, vars: new Set() };
    }
  }
  return { exists: false, file: null, vars: new Set() };
}

function findLineForNeedle(content, needle) {
  if (!needle) return 1;
  const lines = content.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].includes(needle)) return i + 1;
  }
  return 1;
}

/**
 * Validates MCP JSON/JSONC configs and Codex TOML configs.
 */
export function checkMcpConfig(file, context) {
  if (file.kind !== "mcp-config" && file.kind !== "codex-config") return [];

  const findings = [];
  const parsed = file.kind === "codex-config" ? parseToml(file.content) : parseJsonc(file.content);

  if (parsed.error || !parsed.value || typeof parsed.value !== "object") {
    findings.push({
      ruleId: "mcp/invalid-syntax",
      severity: "error",
      category: "mcp",
      file: file.relPath,
      line: parsed.line || 1,
      column: 1,
      message: `Failed to parse ${file.kind === "codex-config" ? "TOML" : "JSON/JSONC"}: ${parsed.error || "root must be an object"}`,
      suggestion: "Fix the syntax error so AI clients can load this configuration.",
    });
    return findings;
  }

  const data = parsed.value;

  // 1. Check top-level Codex / Claude permissive flags
  if (file.kind === "codex-config") {
    if (data.approval_policy === "never" && data.sandbox_mode === "danger-full-access") {
      findings.push({
        ruleId: "mcp/overly-permissive",
        severity: "warn",
        category: "mcp",
        file: file.relPath,
        line: findLineForNeedle(file.content, "danger-full-access"),
        column: 1,
        message: 'Codex config combines approval_policy="never" with sandbox_mode="danger-full-access"',
        suggestion: 'Use sandbox_mode="workspace-write" or approval_policy="on-request" in shared repository configs.',
      });
    }
  }

  if (data.dangerouslySkipPermissions === true) {
    findings.push({
      ruleId: "mcp/overly-permissive",
      severity: "warn",
      category: "mcp",
      file: file.relPath,
      line: findLineForNeedle(file.content, "dangerouslySkipPermissions"),
      column: 1,
      message: "dangerouslySkipPermissions is enabled in repository settings",
      suggestion: "Keep permission prompts enabled in committed project configs.",
    });
  }

  // Check Claude settings permissions.allow containing overly broad Bash(*) or *
  if (data.permissions && Array.isArray(data.permissions.allow)) {
    for (const perm of data.permissions.allow) {
      if (typeof perm === "string" && /^(\*|Bash\(\*\)|Bash\(rm\b|Bash\(curl\b)/i.test(perm.trim())) {
        findings.push({
          ruleId: "mcp/overly-permissive",
          severity: "warn",
          category: "mcp",
          file: file.relPath,
          line: findLineForNeedle(file.content, perm),
          column: 1,
          message: `Overly broad auto-allow permission "${perm}" in settings`,
          suggestion: "Restrict allowed commands to specific safe subcommands (e.g. Bash(npm test)).",
        });
      }
    }
  }

  // 2. Extract MCP servers map from known schema locations
  const serverMaps = [
    data.mcpServers,
    data.servers,
    data.mcp && data.mcp.servers,
    data.mcp_servers,
  ].filter((m) => m && typeof m === "object" && !Array.isArray(m));

  const envDoc = context.envDoc || loadDocumentedEnvVars(context.rootDir);
  context.envDoc = envDoc;

  for (const servers of serverMaps) {
    for (const [serverName, cfg] of Object.entries(servers)) {
      if (!cfg || typeof cfg !== "object") continue;
      const serverLine = findLineForNeedle(file.content, serverName);

      // Check autoApprove wildcards
      if (Array.isArray(cfg.autoApprove)) {
        if (cfg.autoApprove.some((item) => item === "*" || item === "all")) {
          findings.push({
            ruleId: "mcp/overly-permissive",
            severity: "warn",
            category: "mcp",
            file: file.relPath,
            line: findLineForNeedle(file.content, "autoApprove"),
            column: 1,
            message: `MCP server "${serverName}" has wildcard autoApprove ("*")`,
            suggestion: "Explicitly list only safe, read-only tool names in autoApprove.",
          });
        }
      }

      // Check dangerous CLI args
      const args = Array.isArray(cfg.args) ? cfg.args.map(String) : [];
      for (const arg of args) {
        if (DANGEROUS_ARGS.has(arg)) {
          findings.push({
            ruleId: "mcp/overly-permissive",
            severity: "warn",
            category: "mcp",
            file: file.relPath,
            line: findLineForNeedle(file.content, arg),
            column: 1,
            message: `MCP server "${serverName}" passes permissive flag "${arg}"`,
            suggestion: `Remove "${arg}" or restrict server access scope.`,
          });
        }
      }

      // Check insecure HTTP remote MCP URLs
      const urlVal = cfg.url || cfg.serverUrl || cfg.endpoint;
      if (typeof urlVal === "string" && /^http:\/\//i.test(urlVal)) {
        const isLocal = /^http:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(urlVal);
        if (!isLocal) {
          findings.push({
            ruleId: "mcp/insecure-transport",
            severity: "warn",
            category: "mcp",
            file: file.relPath,
            line: findLineForNeedle(file.content, urlVal),
            column: 1,
            message: `MCP server "${serverName}" uses unencrypted remote HTTP URL: ${urlVal}`,
            suggestion: "Switch remote MCP endpoints to https:// so credentials and tool payloads are encrypted.",
          });
        }
      }

      // Check command binary availability on PATH
      if (typeof cfg.command === "string" && cfg.command.trim()) {
        const cmd = cfg.command.trim();
        if (context.config.checkBinaries !== false && !commandExists(cmd, context.rootDir)) {
          findings.push({
            ruleId: "mcp/missing-binary",
            severity: "warn",
            category: "mcp",
            file: file.relPath,
            line: serverLine,
            column: 1,
            message: `MCP server "${serverName}" command "${cmd}" was not found on PATH`,
            suggestion: `Install "${cmd}" locally or verify the binary path in ${file.relPath}.`,
          });
        }

        // Check unpinned npx packages
        if (path.basename(cmd).replace(/\.cmd$/i, "").toLowerCase() === "npx") {
          const pkgArg = args.find((a) => !a.startsWith("-"));
          if (pkgArg && !hasVersionPin(pkgArg)) {
            findings.push({
              ruleId: "mcp/unpinned-npx",
              severity: "info",
              category: "mcp",
              file: file.relPath,
              line: findLineForNeedle(file.content, pkgArg),
              column: 1,
              message: `MCP server "${serverName}" runs unpinned npx package "${pkgArg}"`,
              suggestion: `Pin the version (e.g. "${pkgArg}@1.0.0") to prevent unexpected upstream changes.`,
            });
          }
        }
      }

      // Check referenced ${ENV_VAR} placeholders against .env.example (if .env.example exists)
      if (envDoc.exists) {
        const referencedVars = collectEnvPlaceholders(cfg);
        for (const varName of referencedVars) {
          if (isStandardSystemVar(varName)) continue;
          if (!envDoc.vars.has(varName)) {
            findings.push({
              ruleId: "mcp/missing-env-var",
              severity: "info",
              category: "mcp",
              file: file.relPath,
              line: findLineForNeedle(file.content, varName),
              column: 1,
              message: `MCP server "${serverName}" references \${${varName}} which is missing from ${envDoc.file}`,
              suggestion: `Add "${varName}=" to ${envDoc.file} so contributors know it is required.`,
            });
          }
        }
      }
    }
  }

  return findings;
}

function hasVersionPin(pkg) {
  // Scoped package: @scope/pkg@1.2.3 -> second '@' indicates version
  if (pkg.startsWith("@")) {
    const slashIdx = pkg.indexOf("/");
    if (slashIdx === -1) return false;
    const atIdx = pkg.indexOf("@", slashIdx);
    return atIdx !== -1 && pkg.slice(atIdx + 1).toLowerCase() !== "latest";
  }
  const atIdx = pkg.indexOf("@");
  return atIdx !== -1 && pkg.slice(atIdx + 1).toLowerCase() !== "latest";
}

function collectEnvPlaceholders(obj, out = new Set()) {
  if (typeof obj === "string") {
    const regex = /\$\{(?:env:)?([A-Z_][A-Z0-9_]*)\}/g;
    let m;
    while ((m = regex.exec(obj)) !== null) {
      out.add(m[1]);
    }
    return out;
  }
  if (Array.isArray(obj)) {
    for (const item of obj) collectEnvPlaceholders(item, out);
  } else if (obj && typeof obj === "object") {
    for (const val of Object.values(obj)) collectEnvPlaceholders(val, out);
  }
  return out;
}

function isStandardSystemVar(name) {
  return new Set([
    "HOME",
    "USER",
    "PATH",
    "PWD",
    "SHELL",
    "TMPDIR",
    "TEMP",
    "TMP",
    "USERPROFILE",
    "APPDATA",
    "LOCALAPPDATA",
    "WORKSPACE_FOLDER",
    "CI",
  ]).has(name);
}
