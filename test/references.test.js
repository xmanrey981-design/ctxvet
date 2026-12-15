import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkReferences, checkDuplicateRootInstructions } from "../src/rules/references.js";
import { checkTokenBudgets } from "../src/rules/tokens.js";

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxvet-ref-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("checkReferences catches broken paths and missing package scripts while passing valid ones", () => {
  withTempDir((dir) => {
    fs.mkdirSync(path.join(dir, "src"), { recursive: true });
    fs.writeFileSync(path.join(dir, "src", "app.js"), "export {};\n", "utf8");
    fs.writeFileSync(
      path.join(dir, "package.json"),
      JSON.stringify({ scripts: { test: "node --test" } }),
      "utf8"
    );

    const agentsPath = path.join(dir, "AGENTS.md");
    const content = `# Project
- Entry: \`src/app.js\`
- Old file: \`src/deleted.js\`
- Link: [Missing](docs/nope.md)
- Placeholder: \`path/to/your-file.ts\`
- Valid script: \`npm run test\`
- Broken script: \`npm run deploy:ghost\`
`;
    fs.writeFileSync(agentsPath, content, "utf8");

    const findings = checkReferences(
      { absPath: agentsPath, relPath: "AGENTS.md", kind: "instruction", content },
      { rootDir: dir }
    );

    const brokenPaths = findings.filter((f) => f.ruleId === "ref/broken-path");
    const missingScripts = findings.filter((f) => f.ruleId === "ref/missing-script");

    assert.equal(brokenPaths.length, 2);
    assert.equal(missingScripts.length, 1);
    assert.ok(missingScripts[0].message.includes("deploy:ghost"));
  });
});

test("checkDuplicateRootInstructions flags independent AGENTS.md + CLAUDE.md, skips cross-referenced ones", () => {
  const bigText = "Rule ".repeat(120);
  const dup = checkDuplicateRootInstructions([
    { relPath: "AGENTS.md", kind: "instruction", tokens: 200, content: bigText },
    { relPath: "CLAUDE.md", kind: "instruction", tokens: 200, content: bigText },
  ]);
  assert.equal(dup.length, 1);
  assert.equal(dup[0].ruleId, "ref/duplicate-instructions");

  const linked = checkDuplicateRootInstructions([
    { relPath: "AGENTS.md", kind: "instruction", tokens: 200, content: bigText },
    { relPath: "CLAUDE.md", kind: "instruction", tokens: 200, content: "Follow AGENTS.md.\n" + bigText },
  ]);
  assert.equal(linked.length, 0);
});

test("checkTokenBudgets flags oversized instruction files", () => {
  const findings = checkTokenBudgets(
    [
      { relPath: "AGENTS.md", kind: "instruction", tokens: 5200 },
      { relPath: "CLAUDE.md", kind: "instruction", tokens: 12000 },
    ],
    { tokenBudget: { fileWarn: 4000, fileError: 10000, totalWarn: 16000 } }
  );

  assert.ok(findings.some((f) => f.ruleId === "tok/file-budget" && f.severity === "warn"));
  assert.ok(findings.some((f) => f.ruleId === "tok/file-budget" && f.severity === "error"));
  assert.ok(findings.some((f) => f.ruleId === "tok/total-budget"));
});
