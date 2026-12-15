const SECRET_PATTERNS = [
  { name: "OpenAI API key", regex: /\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}\b/g },
  { name: "Anthropic API key", regex: /\bsk-ant-[A-Za-z0-9_-]{20,}\b/g },
  { name: "GitHub personal access token", regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b/g },
  { name: "GitHub fine-grained token", regex: /\bgithub_pat_[A-Za-z0-9_]{30,}\b/g },
  { name: "AWS Access Key ID", regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: "Google API key", regex: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: "Slack token", regex: /\bxox[baprs]-[0-9A-Za-z-]{10,}\b/g },
  { name: "Stripe live key", regex: /\b(?:sk|rk)_live_[0-9A-Za-z]{20,}\b/g },
  { name: "GitLab token", regex: /\bglpat-[A-Za-z0-9_-]{20,}\b/g },
  { name: "Hugging Face token", regex: /\bhf_[A-Za-z0-9]{25,}\b/g },
  { name: "Private key block", regex: /-----BEGIN (?:RSA |EC |DSA |OPENSSH |PGP )?PRIVATE KEY-----/g },
];

const PLACEHOLDER_REGEX =
  /^(?:\$\{[^}]+\}|\$[A-Z0-9_]+|<[^>]+>|your[_-]?|replace[_-]?me|changeme|example|dummy|fake|test[_-]|placeholder|xxx+|redacted|\*+|\.\.\.|null|undefined|true|false)$/i;

const SENSITIVE_KEY_NAME = /(?:api[_-]?key|secret|token|password|passwd|auth[_-]?header|bearer|private[_-]?key|access[_-]?key)/i;

/**
 * Redacts most of a matched secret so CI logs never expose raw credentials.
 * @param {string} value
 */
function maskSecret(value) {
  if (value.length <= 10) return "****";
  return `${value.slice(0, 6)}...${value.slice(-3)}`;
}

/**
 * Scans any discovered file for hardcoded secrets, tokens, and plaintext credentials.
 * @param {import('../discover.js')} file
 */
export function checkSecrets(file) {
  const findings = [];
  const lines = file.content.split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const line = lines[i];
    let matchedOnLine = false;

    for (const pattern of SECRET_PATTERNS) {
      pattern.regex.lastIndex = 0;
      let match;
      while ((match = pattern.regex.exec(line)) !== null) {
        const raw = match[0];
        if (isLikelyPlaceholder(raw)) continue;
        matchedOnLine = true;
        findings.push({
          ruleId: "sec/hardcoded-secret",
          severity: "error",
          category: "security",
          file: file.relPath,
          line: lineNum,
          column: match.index + 1,
          message: `Possible ${pattern.name} committed in ${file.relPath} (${maskSecret(raw)})`,
          suggestion: "Replace the literal value with an environment variable reference like ${API_KEY} and rotate the exposed credential.",
          snippet: maskSecret(raw),
        });
      }
    }

    if (matchedOnLine) continue;

    // For MCP / Codex configs, also inspect key-value assignments with sensitive names
    if (file.kind === "mcp-config" || file.kind === "codex-config") {
      const kvPatterns = [
        // JSON: "OPENAI_API_KEY": "some-literal-value"
        /"([^"]+)"\s*:\s*"([^"\r\n]{12,})"/g,
        // TOML: api_key = "some-literal-value"
        /\b([A-Za-z0-9_.-]+)\s*=\s*["']([^"'\r\n]{12,})["']/g,
      ];

      for (const kvRegex of kvPatterns) {
        kvRegex.lastIndex = 0;
        let match;
        while ((match = kvRegex.exec(line)) !== null) {
          const key = match[1];
          const val = match[2].trim();
          if (!SENSITIVE_KEY_NAME.test(key)) continue;
          if (isLikelyPlaceholder(val)) continue;
          // Ignore explicit env var references inside Bearer strings like "Bearer ${TOKEN}"
          if (/\$\{[^}]+\}|\$[A-Z_][A-Z0-9_]*/.test(val)) continue;
          // Ignore file paths or URLs without embedded creds
          if (/^(?:https?:\/\/|\/|\.\.?\/|[A-Za-z]:\\)/.test(val) && !/@/.test(val)) continue;

          findings.push({
            ruleId: "sec/hardcoded-secret",
            severity: "error",
            category: "security",
            file: file.relPath,
            line: lineNum,
            column: match.index + 1,
            message: `Sensitive config key "${key}" appears to contain a hardcoded secret (${maskSecret(val)})`,
            suggestion: `Use an environment variable placeholder (e.g. "\${${key.toUpperCase().replace(/[^A-Z0-9_]/g, "_")}}") instead of a literal secret.`,
            snippet: `${key}: ${maskSecret(val)}`,
          });
        }
      }
    }
  }

  return findings;
}

function isLikelyPlaceholder(val) {
  const cleaned = val.replace(/^Bearer\s+/i, "").trim();
  if (!cleaned) return true;
  if (PLACEHOLDER_REGEX.test(cleaned)) return true;
  if (/^(?:your|my|sample|demo|test|fake|dummy|mock|example|placeholder)[-_a-z0-9]*$/i.test(cleaned)) {
    return true;
  }
  // Repeated single character like xxxxxxxxxxxxxxxx or 000000000000
  if (/^(.)\1{7,}$/.test(cleaned)) return true;
  return false;
}
