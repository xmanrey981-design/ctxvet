import fs from "node:fs";
import path from "node:path";
import { parseMarkdownReferences } from "../parsers/markdown.js";

const TEMPLATE_PLACEHOLDER_SEGMENTS = new Set([
  "path",
  "to",
  "your-file",
  "your-dir",
  "your-module",
  "foo",
  "bar",
  "baz",
  "example",
  "placeholder",
  "my-app",
  "my-package",
  "...",
]);

/**
 * Loads npm scripts from the nearest package.json (falling back to rootDir/package.json).
 * @param {string} fileAbsPath
 * @param {string} rootDir
 */
function loadPackageScripts(fileAbsPath, rootDir) {
  const candidates = [];
  let dir = path.dirname(fileAbsPath);
  const resolvedRoot = path.resolve(rootDir);

  while (dir.startsWith(resolvedRoot)) {
    candidates.push(path.join(dir, "package.json"));
    if (dir === resolvedRoot) break;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }

  for (const pkgPath of candidates) {
    if (!fs.existsSync(pkgPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (parsed && typeof parsed === "object" && parsed.scripts && typeof parsed.scripts === "object") {
        return {
          found: true,
          pkgPath: path.relative(resolvedRoot, pkgPath).split(path.sep).join("/") || "package.json",
          scripts: new Set(Object.keys(parsed.scripts)),
        };
      }
      return { found: true, pkgPath: "package.json", scripts: new Set() };
    } catch {
      return { found: false, pkgPath: null, scripts: new Set() };
    }
  }

  return { found: false, pkgPath: null, scripts: new Set() };
}

function isTemplatePath(target) {
  const segments = target.toLowerCase().split("/");
  if (segments.some((seg) => TEMPLATE_PLACEHOLDER_SEGMENTS.has(seg))) return true;
  if (/<[^>]+>|\{[^}]+\}|\[[^\]]+\]/.test(target)) return true;
  return false;
}

/**
 * Checks instruction and skill Markdown files for broken file paths and missing npm scripts.
 */
export function checkReferences(file, context) {
  if (file.kind !== "instruction" && file.kind !== "skill") return [];

  const findings = [];
  const { links, inlinePaths, scriptRefs } = parseMarkdownReferences(file.content);
  const fileDir = path.dirname(file.absPath);
  const seenMissingPaths = new Set();

  const verifyPath = (ref) => {
    const target = ref.target;
    if (!target || isTemplatePath(target)) return;

    const dedupeKey = `${ref.line}:${target}`;
    if (seenMissingPaths.has(dedupeKey)) return;

    const relToFile = path.resolve(fileDir, target);
    const relToRoot = path.resolve(context.rootDir, target);

    if (!fs.existsSync(relToFile) && !fs.existsSync(relToRoot)) {
      seenMissingPaths.add(dedupeKey);
      findings.push({
        ruleId: "ref/broken-path",
        severity: "warn",
        category: "references",
        file: file.relPath,
        line: ref.line,
        column: ref.column,
        message: `Referenced path "${target}" does not exist in this repository`,
        suggestion: "Update or remove this stale path reference so agents do not look for moved or deleted files.",
        snippet: ref.raw,
      });
    }
  };

  for (const link of links) verifyPath(link);
  for (const inlinePath of inlinePaths) verifyPath(inlinePath);

  if (scriptRefs.length > 0) {
    const pkg = loadPackageScripts(file.absPath, context.rootDir);
    if (pkg.found) {
      const seenScripts = new Set();
      for (const ref of scriptRefs) {
        const key = `${ref.line}:${ref.script}`;
        if (seenScripts.has(key)) continue;
        if (!pkg.scripts.has(ref.script)) {
          seenScripts.add(key);
          findings.push({
            ruleId: "ref/missing-script",
            severity: "warn",
            category: "references",
            file: file.relPath,
            line: ref.line,
            column: ref.column,
            message: `Script "${ref.script}" referenced via "${ref.raw}" is not defined in ${pkg.pkgPath}`,
            suggestion: `Update "${ref.raw}" to match a real script in ${pkg.pkgPath}, or add the missing script.`,
            snippet: ref.raw,
          });
        }
      }
    }
  }

  return findings;
}

/**
 * Project-wide check for multiple independent root instruction files that may drift apart.
 */
export function checkDuplicateRootInstructions(files) {
  const rootInstructions = files.filter(
    (f) => f.kind === "instruction" && !f.relPath.includes("/") && f.tokens >= 80
  );
  if (rootInstructions.length < 2) return [];

  // Do not warn if files intentionally cross-reference a canonical AGENTS.md/CLAUDE.md
  const names = rootInstructions.map((f) => f.relPath);
  const independent = rootInstructions.filter((f) => {
    const otherNames = names.filter((n) => n !== f.relPath);
    const referencesOther = otherNames.some((n) => f.content.includes(n));
    return !referencesOther;
  });

  if (independent.length < 2) return [];

  return [
    {
      ruleId: "ref/duplicate-instructions",
      severity: "info",
      category: "references",
      file: independent[0].relPath,
      line: 1,
      column: 1,
      message: `Multiple independent root instruction files detected (${independent.map((f) => f.relPath).join(", ")})`,
      suggestion: "Keep one canonical AGENTS.md and have tool-specific files reference it so rules do not drift out of sync.",
    },
  ];
}
