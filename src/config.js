import fs from "node:fs";
import path from "node:path";
import { DEFAULT_CONFIG } from "./constants.js";
import { parseJsonc } from "./parsers/jsonc.js";

/**
 * Loads optional .ctxvet.json or ctxvet.config.json from the workspace root.
 * @param {string} rootDir
 * @param {string} [explicitPath]
 */
export function loadConfig(rootDir, explicitPath) {
  const candidates = explicitPath
    ? [path.resolve(rootDir, explicitPath)]
    : [
        path.join(rootDir, ".ctxvet.json"),
        path.join(rootDir, "ctxvet.config.json"),
      ];

  let userConfig = {};
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const raw = fs.readFileSync(candidate, "utf8");
      const parsed = parseJsonc(raw);
      if (parsed.error) {
        throw new Error(`Invalid config file ${candidate}: ${parsed.error}`);
      }
      if (parsed.value && typeof parsed.value === "object" && !Array.isArray(parsed.value)) {
        userConfig = parsed.value;
      }
      break;
    }
  }

  return mergeConfig(DEFAULT_CONFIG, userConfig);
}

/**
 * Merges base defaults with user overrides.
 * @param {Record<string, any>} base
 * @param {Record<string, any>} override
 */
export function mergeConfig(base, override = {}) {
  return {
    ignore: Array.isArray(override.ignore)
      ? [...new Set([...base.ignore, ...override.ignore])]
      : [...base.ignore],
    disableRules: Array.isArray(override.disableRules)
      ? [...override.disableRules]
      : [...base.disableRules],
    severityOverrides: {
      ...(base.severityOverrides || {}),
      ...(override.severityOverrides || {}),
    },
    tokenBudget: {
      ...base.tokenBudget,
      ...(override.tokenBudget || {}),
    },
    checkBinaries:
      typeof override.checkBinaries === "boolean"
        ? override.checkBinaries
        : base.checkBinaries,
  };
}
