/**
 * Evaluates per-file and combined always-on token budgets for agent instructions.
 */
export function checkTokenBudgets(files, config) {
  const findings = [];
  const budget = config.tokenBudget || { fileWarn: 4000, fileError: 10000, totalWarn: 16000 };

  const instructionFiles = files.filter((f) => f.kind === "instruction" || f.kind === "skill");

  for (const file of instructionFiles) {
    if (budget.fileError && file.tokens >= budget.fileError) {
      findings.push({
        ruleId: "tok/file-budget",
        severity: "error",
        category: "tokens",
        file: file.relPath,
        line: 1,
        column: 1,
        message: `${file.relPath} is ~${file.tokens.toLocaleString("en-US")} tokens (exceeds error threshold of ${budget.fileError.toLocaleString("en-US")})`,
        suggestion: "Split large monolithic instructions into smaller on-demand skills or linked reference docs.",
      });
    } else if (budget.fileWarn && file.tokens >= budget.fileWarn) {
      findings.push({
        ruleId: "tok/file-budget",
        severity: "warn",
        category: "tokens",
        file: file.relPath,
        line: 1,
        column: 1,
        message: `${file.relPath} is ~${file.tokens.toLocaleString("en-US")} tokens (exceeds recommended ${budget.fileWarn.toLocaleString("en-US")} token budget)`,
        suggestion: "Trim verbose examples or move specialized workflows into separate skill files.",
      });
    }
  }

  // Always-on context files (exclude on-demand skills from total always-on budget)
  const alwaysOn = files.filter((f) => f.kind === "instruction");
  const totalAlwaysOnTokens = alwaysOn.reduce((sum, f) => sum + f.tokens, 0);

  if (alwaysOn.length > 0 && budget.totalWarn && totalAlwaysOnTokens >= budget.totalWarn) {
    findings.push({
      ruleId: "tok/total-budget",
      severity: "warn",
      category: "tokens",
      file: alwaysOn[0].relPath,
      line: 1,
      column: 1,
      message: `Combined always-on agent instructions total ~${totalAlwaysOnTokens.toLocaleString("en-US")} tokens across ${alwaysOn.length} files (budget: ${budget.totalWarn.toLocaleString("en-US")})`,
      suggestion: "Deduplicate overlapping instructions across tools to keep prompt latency and cost low.",
    });
  }

  return findings;
}
