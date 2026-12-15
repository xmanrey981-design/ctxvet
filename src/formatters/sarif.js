import { RULES } from "../constants.js";

const LEVEL_MAP = {
  error: "error",
  warn: "warning",
  info: "note",
};

/**
 * Formats a ScanReport as SARIF 2.1.0 for native GitHub Code Scanning integration.
 */
export function formatSarif(report) {
  const usedRuleIds = new Set(report.findings.map((f) => f.ruleId));
  const rules = [...usedRuleIds].map((ruleId) => {
    const meta = RULES[ruleId] || {
      id: ruleId,
      defaultSeverity: "warn",
      shortDescription: ruleId,
      help: "",
    };
    return {
      id: meta.id,
      name: meta.id.replace(/[^a-zA-Z0-9]/g, "_"),
      shortDescription: { text: meta.shortDescription },
      help: { text: meta.help || meta.shortDescription },
      defaultConfiguration: {
        level: LEVEL_MAP[meta.defaultSeverity] || "warning",
      },
      properties: {
        category: meta.category || "security",
        tags: ["ai-agents", "mcp", meta.category || "security"],
      },
    };
  });

  const results = report.findings.map((f) => ({
    ruleId: f.ruleId,
    level: LEVEL_MAP[f.severity] || "warning",
    message: {
      text: f.suggestion ? `${f.message} Fix: ${f.suggestion}` : f.message,
    },
    locations: [
      {
        physicalLocation: {
          artifactLocation: {
            uri: f.file,
            uriBaseId: "%SRCROOT%",
          },
          region: {
            startLine: Math.max(1, f.line || 1),
            startColumn: Math.max(1, f.column || 1),
          },
        },
      },
    ],
  }));

  const sarif = {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [
      {
        tool: {
          driver: {
            name: "ctxvet",
            version: report.version,
            informationUri: "https://github.com/xmanrey981-design/ctxvet",
            rules,
          },
        },
        results,
      },
    ],
  };

  return JSON.stringify(sarif, null, 2) + "\n";
}
