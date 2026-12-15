import fs from "node:fs";
import path from "node:path";

/**
 * Safely checks whether a command binary exists on PATH or as an explicit path,
 * without executing any untrusted command.
 * @param {string} command
 * @param {string} [rootDir]
 * @returns {boolean}
 */
export function commandExists(command, rootDir = process.cwd()) {
  if (!command || typeof command !== "string") return false;
  const trimmed = command.trim();
  if (!trimmed) return false;

  // Skip shell variables or template placeholders like ${NODE_BIN}
  if (trimmed.includes("$") || trimmed.includes("{") || trimmed.includes("%")) {
    return true;
  }

  // Explicit path (relative or absolute)
  if (trimmed.includes("/") || trimmed.includes("\\")) {
    const resolved = path.isAbsolute(trimmed) ? trimmed : path.resolve(rootDir, trimmed);
    return isExecutableCandidate(resolved);
  }

  const pathEnv = process.env.PATH || process.env.Path || "";
  const dirs = pathEnv.split(path.delimiter).filter(Boolean);
  const isWin = process.platform === "win32";
  const exts = isWin
    ? (process.env.PATHEXT || ".EXE;.CMD;.BAT;.COM")
        .split(";")
        .filter(Boolean)
        .map((e) => e.toLowerCase())
    : [""];

  for (const dir of dirs) {
    const base = path.join(dir, trimmed);
    if (isExecutableCandidate(base)) return true;
    if (isWin) {
      const lower = trimmed.toLowerCase();
      const hasExt = exts.some((ext) => lower.endsWith(ext));
      if (!hasExt) {
        for (const ext of exts) {
          if (isExecutableCandidate(base + ext)) return true;
        }
      }
    }
  }

  return false;
}

function isExecutableCandidate(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) return false;
    if (process.platform !== "win32") {
      fs.accessSync(filePath, fs.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}
