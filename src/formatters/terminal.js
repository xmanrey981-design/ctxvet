import { createAnsi, shouldUseColor } from "../utils/ansi.js";

/**
 * Renders a human-friendly terminal report with file inventory, token budget bars,
 * categorized findings, and a 0-100 workspace health score.
 */
export function formatTerminal(report, options = {}) {
  const useColor = shouldUseColor(options.color);
  const c = createAnsi(useColor);
  const lines = [];

  lines.push("");
  lines.push(
    `${c.bold(c.cyan("ctxvet"))} ${c.dim(`v${report.version}`)} ${c.gray("— AI Agent & MCP Config Auditor")}`
  );
  lines.push(c.dim(`Target: ${report.rootDir}`));
  lines.push("");

  if (report.files.length === 0) {
    lines.push(c.yellow("No AI agent instruction files or MCP configs found in this directory."));
    lines.push(
      c.dim("Looked for AGENTS.md, CLAUDE.md, .cursor/rules, .mcp.json, .cursor/mcp.json, .vscode/mcp.json, .codex/config.toml, SKILL.md, etc.")
    );
    lines.push("");
    return lines.join("\n");
  }

  // Discovered files + token bar table
  lines.push(c.bold(`Discovered Context Files (${report.files.length})`));
  const maxPathLen = Math.min(44, Math.max(...report.files.map((f) => f.path.length), 12));
  const maxTokens = Math.max(...report.files.map((f) => f.tokens), 1);

  for (const file of report.files) {
    const paddedPath = file.path.length > maxPathLen
      ? "..." + file.path.slice(-(maxPathLen - 3))
      : file.path.padEnd(maxPathLen);
    const tokenLabel = `~${file.tokens.toLocaleString("en-US")} tok`.padStart(11);
    const barWidth = 14;
    const filled = Math.max(1, Math.round((file.tokens / maxTokens) * barWidth));
    const barRaw = "#".repeat(filled) + ".".repeat(barWidth - filled);
    const barColor = file.tokens >= 4000 ? c.yellow(barRaw) : c.cyan(barRaw);
    lines.push(`  ${c.bold(paddedPath)}  ${c.dim(file.tool.padEnd(20))}  ${barColor}  ${c.dim(tokenLabel)}`);
  }

  lines.push("");

  // Findings section
  if (report.findings.length === 0) {
    lines.push(c.green(c.bold("PASS  No issues found across your AI agent and MCP configurations.")));
  } else {
    lines.push(c.bold(`Findings (${report.findings.length})`));
    lines.push("");

    for (const f of report.findings) {
      const badge =
        f.severity === "error"
          ? c.bold(c.red("ERROR"))
          : f.severity === "warn"
            ? c.bold(c.yellow("WARN "))
            : c.bold(c.blue("INFO "));

      const loc = c.cyan(`${f.file}:${f.line}:${f.column}`);
      const rule = c.gray(`[${f.ruleId}]`);
      lines.push(`  ${badge}  ${loc}  ${rule}`);
      lines.push(`         ${f.message}`);
      if (f.suggestion) {
        lines.push(`         ${c.dim("Fix:")} ${c.dim(f.suggestion)}`);
      }
      lines.push("");
    }
  }

  // Summary bar
  const { errors, warnings, infos, score, totalTokens, filesScanned } = report.summary;
  const scoreColor = score >= 85 ? c.green : score >= 60 ? c.yellow : c.red;
  const divider = c.gray("-".repeat(64));

  lines.push(divider);
  lines.push(
    `  ${c.bold("Health Score:")} ${c.bold(scoreColor(`${score}/100`))}   ` +
      `${c.red(`${errors} error${errors === 1 ? "" : "s"}`)}  ` +
      `${c.yellow(`${warnings} warning${warnings === 1 ? "" : "s"}`)}  ` +
      `${c.blue(`${infos} info`)}`
  );
  lines.push(
    `  ${c.dim(`Scanned ${filesScanned} file${filesScanned === 1 ? "" : "s"} (~${totalTokens.toLocaleString("en-US")} estimated tokens total)`)}`
  );
  lines.push(divider);
  lines.push("");

  return lines.join("\n");
}
