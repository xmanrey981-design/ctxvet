import { checkSecrets } from "./secrets.js";
import { checkInjectionAndCommands } from "./injection.js";
import { checkMcpConfig } from "./mcp.js";
import { checkReferences, checkDuplicateRootInstructions } from "./references.js";
import { checkTokenBudgets } from "./tokens.js";

const SEVERITY_ORDER = { error: 0, warn: 1, info: 2 };

/**
 * Runs all registered rules across discovered files, applying disableRules and severityOverrides.
 */
export function runAllRules(files, context) {
  const rawFindings = [];

  for (const file of files) {
    rawFindings.push(...checkSecrets(file));
    rawFindings.push(...checkInjectionAndCommands(file));
    rawFindings.push(...checkMcpConfig(file, context));
    rawFindings.push(...checkReferences(file, context));
  }

  rawFindings.push(...checkDuplicateRootInstructions(files));
  rawFindings.push(...checkTokenBudgets(files, context.config));

  const disabled = new Set(context.config.disableRules || []);
  const overrides = context.config.severityOverrides || {};

  const filtered = rawFindings
    .filter((f) => !disabled.has(f.ruleId))
    .map((f) => {
      const override = overrides[f.ruleId];
      if (override === "error" || override === "warn" || override === "info") {
        return { ...f, severity: override };
      }
      return f;
    });

  filtered.sort((a, b) => {
    const sevDiff = (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9);
    if (sevDiff !== 0) return sevDiff;
    const fileDiff = a.file.localeCompare(b.file);
    if (fileDiff !== 0) return fileDiff;
    return a.line - b.line;
  });

  return filtered;
}

/**
 * Computes a 0-100 workspace health score based on findings.
 */
export function computeHealthScore(findings, filesScanned) {
  if (filesScanned === 0) return 100;
  let penalty = 0;
  for (const f of findings) {
    if (f.severity === "error") penalty += 20;
    else if (f.severity === "warn") penalty += 7;
    else if (f.severity === "info") penalty += 2;
  }
  return Math.max(0, 100 - penalty);
}
