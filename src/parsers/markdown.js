/**
 * Extracts structured references from Markdown agent instruction files:
 * - Markdown links [label](target)
 * - Backtick inline file path references (`src/index.ts`, `./scripts/build.sh`)
 * - Package manager script invocations (`npm run build`, `pnpm test`, `yarn lint`)
 * Preserves exact 1-based line numbers and tracks whether each line is inside a fenced code block.
 * @param {string} content
 */
export function parseMarkdownReferences(content) {
  const lines = content.split(/\r?\n/);
  const links = [];
  const inlinePaths = [];
  const scriptRefs = [];

  let inFence = false;
  let fenceChar = "";

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];

    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inFence) {
        inFence = true;
        fenceChar = marker;
      } else if (marker === fenceChar) {
        inFence = false;
        fenceChar = "";
      }
      continue;
    }

    // Detect package script references in both prose and code blocks
    const scriptRegex = /\b(?:npm\s+run|pnpm(?:\s+run)?|yarn(?:\s+run)?|bun\s+run)\s+([a-zA-Z0-9:_-]+)/g;
    let sMatch;
    while ((sMatch = scriptRegex.exec(line)) !== null) {
      const scriptName = sMatch[1];
      // Ignore standard package manager subcommands for pnpm/yarn without explicit "run"
      const builtInSubcommands = new Set([
        "install",
        "i",
        "add",
        "remove",
        "rm",
        "update",
        "up",
        "dlx",
        "exec",
        "create",
        "init",
        "publish",
        "pack",
        "link",
        "unlink",
        "login",
        "logout",
        "whoami",
        "audit",
        "outdated",
        "list",
        "ls",
        "why",
        "info",
        "config",
        "cache",
        "store",
        "env",
        "patch",
        "run",
        "help",
        "version",
        "workspaces",
        "workspace",
        "set",
      ]);
      const fullCmd = sMatch[0];
      const hasExplicitRun = /\brun\b/.test(fullCmd);
      if (!hasExplicitRun && builtInSubcommands.has(scriptName)) continue;

      scriptRefs.push({
        script: scriptName,
        raw: fullCmd,
        line: lineNum,
        column: sMatch.index + 1,
      });
    }

    if (inFence) continue;

    // Markdown links: [text](path)
    const linkRegex = /(?<!!)\[[^\]]+\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
    let lMatch;
    while ((lMatch = linkRegex.exec(line)) !== null) {
      const target = lMatch[1].replace(/^<|>$/g, "");
      if (isLocalRepoTarget(target)) {
        links.push({
          target: stripFragmentAndQuery(target),
          raw: target,
          line: lineNum,
          column: lMatch.index + 1,
        });
      }
    }

    // Backtick inline code spans that look strongly like repo-relative file paths
    const codeRegex = /`([^`\r\n]{2,120})`/g;
    let cMatch;
    while ((cMatch = codeRegex.exec(line)) !== null) {
      const token = cMatch[1].trim();
      if (looksLikeRepoFilePath(token)) {
        inlinePaths.push({
          target: token.replace(/^\.\//, "").replace(/\/$/, ""),
          raw: token,
          line: lineNum,
          column: cMatch.index + 1,
        });
      }
    }
  }

  return { links, inlinePaths, scriptRefs };
}

function stripFragmentAndQuery(target) {
  return target.split("#")[0].split("?")[0];
}

function isLocalRepoTarget(target) {
  if (!target) return false;
  if (/^(https?:|mailto:|tel:|data:|javascript:|#)/i.test(target)) return false;
  if (target.startsWith("/")) return false;
  if (/[*<>|{}[\]$]/.test(target)) return false;
  return Boolean(stripFragmentAndQuery(target));
}

function looksLikeRepoFilePath(token) {
  if (/\s/.test(token)) return false;
  if (/^(https?:|mailto:|file:|ws:|wss:|git@|@)/i.test(token)) return false;
  if (token.startsWith("/") || token.startsWith("~") || token.startsWith("-")) return false;
  if (/[*<>|{}[\]$?:=,]/.test(token)) return false;
  if (token.includes("..")) return false;
  // Must contain a slash to distinguish real paths (src/app.ts) from identifiers/mime types
  if (!token.includes("/")) return false;
  // Ignore common MIME types and slash-separated prose like application/json, true/false, read/write
  if (/^(application|text|image|audio|video|multipart|font)\//i.test(token)) return false;
  if (/^(true|false|yes|no|on|off|read|write|get|post|put|delete|http|https|utf-8|ascii)\//i.test(token)) {
    return false;
  }

  // Strongly path-like if starts with ./ or known top-level folder or ends with a file extension
  const knownPrefixes = /^(?:\.\/|src\/|lib\/|app\/|apps\/|packages\/|pkg\/|cmd\/|internal\/|test\/|tests\/|spec\/|docs\/|scripts\/|bin\/|config\/|public\/|assets\/|\.github\/|\.cursor\/|\.claude\/|\.codex\/|\.vscode\/)/;
  const knownFileExt = /\.(?:[cm]?[jt]sx?|jsonc?|toml|ya?ml|md|mdx|mdc|py|go|rs|rb|java|kt|cs|cpp|c|h|sh|ps1|sql|prisma|css|scss|html|svg|env|txt|lock)$/i;

  return knownPrefixes.test(token) || knownFileExt.test(token);
}
