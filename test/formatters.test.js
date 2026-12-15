import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { scanProject, formatTerminal, formatJson, formatSarif } from "../src/index.js";

const SAMPLE_REPO = path.resolve("examples/sample-repo");

test("formatters produce valid terminal, JSON, and SARIF 2.1.0 outputs", () => {
  const report = scanProject({ rootDir: SAMPLE_REPO });

  assert.ok(report.files.length >= 3);
  assert.ok(report.summary.errors >= 2);
  assert.ok(report.summary.warnings >= 3);

  const term = formatTerminal(report, { color: false });
  assert.ok(term.includes("ctxvet"));
  assert.ok(term.includes("Health Score:"));
  assert.ok(term.includes("sec/hardcoded-secret"));

  const jsonParsed = JSON.parse(formatJson(report));
  assert.equal(jsonParsed.tool, "ctxvet");
  assert.equal(jsonParsed.summary.filesScanned, report.summary.filesScanned);

  const sarif = JSON.parse(formatSarif(report));
  assert.equal(sarif.version, "2.1.0");
  assert.equal(sarif.runs[0].tool.driver.name, "ctxvet");
  assert.equal(sarif.runs[0].results.length, report.findings.length);
  assert.ok(sarif.runs[0].tool.driver.rules.length >= 4);
});
