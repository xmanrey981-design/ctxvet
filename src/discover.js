import fs from "node:fs";
import path from "node:path";
import { KNOWN_GLOB_DIRS, KNOWN_ROOT_FILES } from "./constants.js";

/**
 * Estimates LLM token count using a calibrated hybrid heuristic (~4 chars/token
 * adjusted for code punctuation and whitespace).
 * @param {string} text
 * @returns {number}
 */
export function estimateTokens(text) {
  if (!text) return 0;
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const charEstimate = Math.ceil(text.length / 4);
  const wordEstimate = Math.ceil(words * 1.33);
  return Math.round((charEstimate + wordEstimate) / 2);
}

/**
 * Normalizes any OS path to POSIX slashes for consistent cross-platform output.
 * @param {string} p
 */
export function toPosix(p) {
  return p.split(path.sep).join("/");
}

/**
 * Checks whether a relative POSIX path matches any ignore entry.
 * @param {string} relPosix
 * @param {string[]} ignoreList
 */
function isIgnored(relPosix, ignoreList) {
  const segments = relPosix.split("/");
  for (const pattern of ignoreList) {
    const clean = pattern.replace(/^\.\/+/, "").replace(/\/+$/, "");
    if (!clean) continue;
    if (relPosix === clean || relPosix.startsWith(clean + "/") || segments.includes(clean)) {
      return true;
    }
  }
  return false;
}

/**
 * Discovers AI agent instruction files, skills, and MCP/Codex configs in a workspace.
 * @param {string} rootDir
 * @param {string[]} ignoreList
 */
export function discoverFiles(rootDir, ignoreList = []) {
  const found = new Map();

  const register = (absPath, kind, tool) => {
    const relPath = toPosix(path.relative(rootDir, absPath));
    if (found.has(relPath)) return;
    if (isIgnored(relPath, ignoreList)) return;

    let stat;
    try {
      stat = fs.statSync(absPath);
    } catch {
      return;
    }
    if (!stat.isFile()) return;
    // Guard against huge accidental binary files (> 5 MB)
    if (stat.size > 5 * 1024 * 1024) return;

    let content;
    try {
      content = fs.readFileSync(absPath, "utf8");
    } catch {
      return;
    }

    found.set(relPath, {
      absPath,
      relPath,
      kind,
      tool,
      content,
      bytes: stat.size,
      tokens: estimateTokens(content),
    });
  };

  // 1. Check known static root paths
  for (const entry of KNOWN_ROOT_FILES) {
    const absPath = path.join(rootDir, ...entry.relPath.split("/"));
    if (fs.existsSync(absPath)) {
      register(absPath, entry.kind, entry.tool);
    }
  }

  // 2. Recursively scan known agent/skill/rule directories
  for (const dirSpec of KNOWN_GLOB_DIRS) {
    const absDir = path.join(rootDir, ...dirSpec.dir.split("/"));
    if (!fs.existsSync(absDir)) continue;
    walkDir(absDir, rootDir, ignoreList, (filePath) => {
      const base = path.basename(filePath);
      if (dirSpec.filenameMatch) {
        if (base === dirSpec.filenameMatch) {
          register(filePath, dirSpec.kind, dirSpec.tool);
        }
        return;
      }
      if (dirSpec.extensions && dirSpec.extensions.some((ext) => base.toLowerCase().endsWith(ext))) {
        register(filePath, dirSpec.kind, dirSpec.tool);
      }
    });
  }

  // 3. Also discover nested AGENTS.md / CLAUDE.md / SKILL.md / .mcp.json in monorepo packages (up to depth 4)
  walkDir(
    rootDir,
    rootDir,
    ignoreList,
    (filePath) => {
      const base = path.basename(filePath);
      if (base === "AGENTS.md" || base === "AGENTS.override.md") {
        register(filePath, "instruction", "Codex / Open Agents");
      } else if (base === "CLAUDE.md" || base === "CLAUDE.local.md") {
        register(filePath, "instruction", "Claude Code");
      } else if (base === "SKILL.md") {
        register(filePath, "skill", "Agent Skill");
      } else if (base === ".mcp.json") {
        register(filePath, "mcp-config", "Claude Code / MCP");
      }
    },
    4
  );

  return [...found.values()].sort((a, b) => a.relPath.localeCompare(b.relPath));
}

function walkDir(currentDir, rootDir, ignoreList, onFile, maxDepth = 8, depth = 0) {
  if (depth > maxDepth) return;
  let entries;
  try {
    entries = fs.readdirSync(currentDir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const fullPath = path.join(currentDir, entry.name);
    const relPosix = toPosix(path.relative(rootDir, fullPath));
    if (isIgnored(relPosix, ignoreList)) continue;

    if (entry.isDirectory()) {
      walkDir(fullPath, rootDir, ignoreList, onFile, maxDepth, depth + 1);
    } else if (entry.isFile()) {
      onFile(fullPath);
    }
  }
}
