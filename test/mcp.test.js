import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkMcpConfig } from "../src/rules/mcp.js";

function withTempDir(fn) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ctxvet-mcp-"));
  try {
    return fn(dir);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test("checkMcpConfig flags wildcard autoApprove, insecure HTTP, unpinned npx, missing binary, and undocumented env", () => {
  withTempDir((dir) => {
    fs.writeFileSync(path.join(dir, ".env.example"), "EXISTING_VAR=1\n", "utf8");
    const content = `{
      "mcpServers": {
        "local": {
          "command": "npx",
          "args": ["-y", "@acme/demo-mcp"],
          "autoApprove": ["*"],
          "env": { "SECRET": "\${MISSING_TOKEN}" }
        },
        "remote": {
          "url": "http://mcp.remote.example.com/sse"
        },
        "broken": {
          "command": "definitely-missing-binary-ctxvet-999"
        }
      }
    }`;

    const findings = checkMcpConfig(
      { relPath: ".mcp.json", kind: "mcp-config", content },
      { rootDir: dir, config: { checkBinaries: true } }
    );

    const ruleIds = new Set(findings.map((f) => f.ruleId));
    assert.ok(ruleIds.has("mcp/overly-permissive"));
    assert.ok(ruleIds.has("mcp/insecure-transport"));
    assert.ok(ruleIds.has("mcp/unpinned-npx"));
    assert.ok(ruleIds.has("mcp/missing-binary"));
    assert.ok(ruleIds.has("mcp/missing-env-var"));
  });
});

test("checkMcpConfig allows localhost HTTP and pinned npx packages", () => {
  withTempDir((dir) => {
    const content = `{
      "mcpServers": {
        "dev": {
          "url": "http://localhost:3333/mcp"
        },
        "pinned": {
          "command": "npx",
          "args": ["-y", "@modelcontextprotocol/server-git@1.2.3"]
        }
      }
    }`;

    const findings = checkMcpConfig(
      { relPath: ".mcp.json", kind: "mcp-config", content },
      { rootDir: dir, config: { checkBinaries: false } }
    );

    assert.equal(findings.length, 0);
  });
});

test("checkMcpConfig validates Codex TOML unsafe sandbox combination", () => {
  withTempDir((dir) => {
    const content = `
approval_policy = "never"
sandbox_mode = "danger-full-access"
`;
    const findings = checkMcpConfig(
      { relPath: ".codex/config.toml", kind: "codex-config", content },
      { rootDir: dir, config: { checkBinaries: false } }
    );
    assert.equal(findings.length, 1);
    assert.equal(findings[0].ruleId, "mcp/overly-permissive");
  });
});
