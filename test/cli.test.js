import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runCli } from "../src/cli.js";

test("CLI --help and --version return exit code 0", () => {
  const help = runCli(["--help"]);
  assert.equal(help.exitCode, 0);
  assert.ok(help.stdout.includes("ctxvet"));

  const ver = runCli(["--version"]);
  assert.equal(ver.exitCode, 0);
  assert.match(ver.stdout.trim(), /^\d+\.\d+\.\d+$/);
});

test("CLI rules command lists all built-in rules", () => {
  const res = runCli(["rules", "--json"]);
  assert.equal(res.exitCode, 0);
  const rules = JSON.parse(res.stdout);
  assert.ok(rules.length >= 12);
});

test("CLI check returns exit code 1 on examples/sample-repo and writes SARIF to disk", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxvet-cli-"));
  try {
    const outFile = path.join(tmpDir, "report.sarif");
    const res = runCli(["check", "examples/sample-repo", "--format", "sarif", "--output", outFile]);
    assert.equal(res.exitCode, 1);
    assert.ok(fs.existsSync(outFile));
    const parsed = JSON.parse(fs.readFileSync(outFile, "utf8"));
    assert.equal(parsed.version, "2.1.0");
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test("CLI init creates .ctxvet.json and refuses to overwrite existing one", () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxvet-init-"));
  try {
    const first = runCli(["init", tmpDir]);
    assert.equal(first.exitCode, 0);
    assert.ok(fs.existsSync(path.join(tmpDir, ".ctxvet.json")));

    const second = runCli(["init", tmpDir]);
    assert.equal(second.exitCode, 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
