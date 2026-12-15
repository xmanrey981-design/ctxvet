import test from "node:test";
import assert from "node:assert/strict";
import { parseJsonc } from "../src/parsers/jsonc.js";
import { parseToml } from "../src/parsers/toml.js";
import { parseMarkdownReferences } from "../src/parsers/markdown.js";

test("parseJsonc handles comments, URLs inside strings, and trailing commas", () => {
  const input = `{
    // line comment
    "url": "https://example.com/a//b", /* inline block */
    "arr": [1, 2,],
  }`;
  const res = parseJsonc(input);
  assert.equal(res.error, null);
  assert.deepEqual(res.value, {
    url: "https://example.com/a//b",
    arr: [1, 2],
  });
});

test("parseJsonc reports syntax errors with line number", () => {
  const res = parseJsonc('{\n  "a": 1\n  "b": 2\n}');
  assert.ok(res.error);
  assert.ok(res.line >= 1);
});

test("parseToml parses Codex config with nested tables, arrays, and inline tables", () => {
  const toml = `
# Codex settings
approval_policy = "on-request"
sandbox_mode = "workspace-write"

[mcp_servers.github]
command = "npx"
args = [
  "-y",
  "@modelcontextprotocol/server-github@1.0.0"
]
env = { GITHUB_TOKEN = "\${GITHUB_TOKEN}" }
`;
  const res = parseToml(toml);
  assert.equal(res.error, null);
  assert.equal(res.value.approval_policy, "on-request");
  assert.equal(res.value.mcp_servers.github.command, "npx");
  assert.deepEqual(res.value.mcp_servers.github.args, [
    "-y",
    "@modelcontextprotocol/server-github@1.0.0",
  ]);
  assert.equal(res.value.mcp_servers.github.env.GITHUB_TOKEN, "${GITHUB_TOKEN}");
});

test("parseMarkdownReferences extracts local links, backtick file paths, and npm scripts", () => {
  const md = `
# Guide
See [Server](src/server.js) and [Docs](https://example.com).
Main code is in \`src/index.js\` and mime type is \`application/json\`.
Run \`npm run test\` or \`pnpm lint\`.
\`\`\`bash
npm run build:prod
pnpm install
\`\`\`
`;
  const refs = parseMarkdownReferences(md);
  assert.deepEqual(
    refs.links.map((l) => l.target),
    ["src/server.js"]
  );
  assert.deepEqual(
    refs.inlinePaths.map((p) => p.target),
    ["src/index.js"]
  );
  assert.deepEqual(
    refs.scriptRefs.map((s) => s.script),
    ["test", "lint", "build:prod"]
  );
});
