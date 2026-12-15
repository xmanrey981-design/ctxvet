import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { DEFAULT_CONFIG, RULES, VERSION } from "./constants.js";
import { scanProject, formatTerminal, formatJson, formatSarif } from "./index.js";
import { createAnsi, shouldUseColor } from "./utils/ansi.js";

const HELP_TEXT = `
ctxvet v${VERSION} — Security, drift, and token-budget auditor for AI agent & MCP configs

Usage:
  ctxvet [check] [path] [options]
  ctxvet rules [--json]
  ctxvet init [path]

Commands:
  check [path]       Scan repository for AI/MCP security issues, context rot, and token bloat (default)
  rules              List all built-in audit rules and their default severities
  init [path]        Create a starter .ctxvet.json configuration file

Options:
  -f, --format <fmt> Output format: terminal | json | sarif (default: terminal)
  -o, --output <file>Write report output to a file path (e.g. ctxvet.sarif)
  -c, --config <file>Path to custom .ctxvet.json config file
      --strict       Exit with code 1 on warnings as well as errors
      --no-binaries  Skip checking whether MCP server command binaries exist on PATH
      --no-color     Disable ANSI colors in terminal output
  -v, --version      Print version and exit
  -h, --help         Show this help message

Examples:
  npx ctxvet
  npx ctxvet check ./my-repo --strict
  npx ctxvet check . --format sarif --output ctxvet.sarif
  npx ctxvet rules
`.trim();

/**
 * Executes the CLI with the given argv (excluding node and script path).
 * Returns an object { exitCode, stdout, stderr } so CLI behavior is easily testable.
 */
export function runCli(argv = process.argv.slice(2)) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      strict: true,
      options: {
        format: { type: "string", short: "f", default: "terminal" },
        output: { type: "string", short: "o" },
        config: { type: "string", short: "c" },
        strict: { type: "boolean", default: false },
        "no-binaries": { type: "boolean", default: false },
        "no-color": { type: "boolean", default: false },
        json: { type: "boolean", default: false },
        version: { type: "boolean", short: "v", default: false },
        help: { type: "boolean", short: "h", default: false },
      },
    });
  } catch (err) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `Error: ${err instanceof Error ? err.message : String(err)}\nRun "ctxvet --help" for usage.\n`,
    };
  }

  const { values, positionals } = parsed;

  if (values.version) {
    return { exitCode: 0, stdout: `${VERSION}\n`, stderr: "" };
  }

  if (values.help) {
    return { exitCode: 0, stdout: `${HELP_TEXT}\n`, stderr: "" };
  }

  const firstPos = positionals[0];
  let command = "check";
  let targetArg = ".";

  if (firstPos === "check" || firstPos === "rules" || firstPos === "init") {
    command = firstPos;
    targetArg = positionals[1] || ".";
  } else if (firstPos) {
    command = "check";
    targetArg = firstPos;
  }

  if (command === "rules") {
    return handleRulesCommand(values);
  }

  if (command === "init") {
    return handleInitCommand(targetArg);
  }

  return handleCheckCommand(targetArg, values);
}

function handleRulesCommand(values) {
  const ruleList = Object.values(RULES);
  if (values.json || values.format === "json") {
    return { exitCode: 0, stdout: JSON.stringify(ruleList, null, 2) + "\n", stderr: "" };
  }

  const c = createAnsi(shouldUseColor(values["no-color"] ? false : undefined));
  const lines = ["", c.bold(`ctxvet Built-in Rules (${ruleList.length})`), ""];
  for (const r of ruleList) {
    const sev =
      r.defaultSeverity === "error"
        ? c.red("error")
        : r.defaultSeverity === "warn"
          ? c.yellow("warn ")
          : c.blue("info ");
    lines.push(`  ${c.bold(r.id.padEnd(26))} ${sev}  ${r.shortDescription}`);
  }
  lines.push("");
  return { exitCode: 0, stdout: lines.join("\n"), stderr: "" };
}

function handleInitCommand(targetArg) {
  const dir = path.resolve(targetArg);
  if (!fs.existsSync(dir)) {
    return { exitCode: 2, stdout: "", stderr: `Error: Directory does not exist: ${dir}\n` };
  }
  const dest = path.join(dir, ".ctxvet.json");
  if (fs.existsSync(dest)) {
    return { exitCode: 1, stdout: "", stderr: `Config file already exists: ${dest}\n` };
  }

  const starter = {
    ignore: DEFAULT_CONFIG.ignore,
    disableRules: [],
    severityOverrides: {},
    tokenBudget: DEFAULT_CONFIG.tokenBudget,
    checkBinaries: true,
  };
  fs.writeFileSync(dest, JSON.stringify(starter, null, 2) + "\n", "utf8");
  return { exitCode: 0, stdout: `Created ${dest}\n`, stderr: "" };
}

function handleCheckCommand(targetArg, values) {
  const rootDir = path.resolve(targetArg);
  if (!fs.existsSync(rootDir)) {
    return { exitCode: 2, stdout: "", stderr: `Error: Path does not exist: ${rootDir}\n` };
  }

  const fmt = (values.json ? "json" : values.format || "terminal").toLowerCase();
  if (!["terminal", "json", "sarif"].includes(fmt)) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `Error: Unsupported format "${fmt}". Use terminal, json, or sarif.\n`,
    };
  }

  let report;
  try {
    report = scanProject({
      rootDir,
      configPath: values.config,
      checkBinaries: values["no-binaries"] ? false : undefined,
    });
  } catch (err) {
    return {
      exitCode: 2,
      stdout: "",
      stderr: `Error: ${err instanceof Error ? err.message : String(err)}\n`,
    };
  }

  let rendered;
  if (fmt === "json") {
    rendered = formatJson(report);
  } else if (fmt === "sarif") {
    rendered = formatSarif(report);
  } else {
    rendered = formatTerminal(report, { color: values["no-color"] ? false : undefined });
  }

  if (values.output) {
    const outPath = path.resolve(values.output);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, rendered, "utf8");
  }

  const hasFailure =
    report.summary.errors > 0 || (Boolean(values.strict) && report.summary.warnings > 0);

  return {
    exitCode: hasFailure ? 1 : 0,
    stdout: values.output ? `Wrote ${fmt} report to ${path.resolve(values.output)}\n` : rendered,
    stderr: "",
  };
}
