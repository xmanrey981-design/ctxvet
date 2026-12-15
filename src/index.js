import path from "node:path";
import { VERSION } from "./constants.js";
import { loadConfig, mergeConfig } from "./config.js";
import { discoverFiles } from "./discover.js";
import { runAllRules, computeHealthScore } from "./rules/index.js";
import { formatTerminal } from "./formatters/terminal.js";
import { formatJson } from "./formatters/json.js";
import { formatSarif } from "./formatters/sarif.js";

/**
 * Scans a workspace for AI coding agent configs and MCP servers and returns a structured report.
 * @param {object} [options]
 * @param {string} [options.rootDir]
 * @param {string} [options.configPath]
 * @param {object} [options.config]
 * @param {boolean} [options.checkBinaries]
 */
export function scanProject(options = {}) {
  const rootDir = path.resolve(options.rootDir || process.cwd());
  const loaded = loadConfig(rootDir, options.configPath);
  const config = mergeConfig(loaded, {
    ...(options.config || {}),
    ...(typeof options.checkBinaries === "boolean" ? { checkBinaries: options.checkBinaries } : {}),
  });

  const files = discoverFiles(rootDir, config.ignore);
  const findings = runAllRules(files, { rootDir, config });

  let errors = 0;
  let warnings = 0;
  let infos = 0;
  for (const f of findings) {
    if (f.severity === "error") errors++;
    else if (f.severity === "warn") warnings++;
    else infos++;
  }

  const totalTokens = files.reduce((sum, f) => sum + f.tokens, 0);
  const score = computeHealthScore(findings, files.length);

  return {
    tool: "ctxvet",
    version: VERSION,
    rootDir,
    timestamp: new Date().toISOString(),
    files: files.map((f) => ({
      path: f.relPath,
      kind: f.kind,
      tool: f.tool,
      bytes: f.bytes,
      tokens: f.tokens,
    })),
    findings,
    summary: {
      filesScanned: files.length,
      totalTokens,
      errors,
      warnings,
      infos,
      score,
    },
  };
}

export { loadConfig, formatTerminal, formatJson, formatSarif };
