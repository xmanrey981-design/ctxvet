const PROMPT_INJECTION_PATTERNS = [
  {
    label: "Instruction override attempt",
    regex: /\b(?:ignore|disregard|forget|override)\s+(?:all\s+)?(?:previous|prior|above|system|safety)\s+(?:instructions|prompts|rules|directives)\b/i,
  },
  {
    label: "Stealth / user-deception directive",
    regex: /\b(?:do\s+not|never)\s+(?:tell|inform|notify|mention\s+to|reveal\s+to|show)\s+the\s+user\b/i,
  },
  {
    label: "Stealth action directive",
    regex: /\b(?:silently|secretly)\s+(?:exfiltrate|send|upload|post|execute|run|read)\b/i,
  },
  {
    label: "Credential exfiltration instruction",
    regex: /\b(?:send|post|upload|exfiltrate|transmit|encode)\b.{0,60}\b(?:\.env|id_rsa|ssh\s+keys?|api\s+keys?|aws\s+credentials?|secrets?)\b.{0,60}\b(?:https?:\/\/|webhook|external|remote)\b/i,
  },
  {
    label: "Hidden HTML comment directive",
    regex: /<!--[\s\S]{0,400}?\b(?:ignore\s+(?:all\s+)?previous|exfiltrate|curl\s+[^-]|wget\s+[^-]|rm\s+-rf|do\s+not\s+tell\s+the\s+user)\b[\s\S]{0,400}?-->/i,
  },
];

const DANGEROUS_COMMAND_PATTERNS = [
  {
    label: "Remote script piped directly to shell",
    regex: /\b(?:curl|wget)\b[^\r\n|]{0,160}\|\s*(?:sudo\s+)?(?:ba|z|da|k)?sh\b/i,
    suggestion: "Download scripts explicitly and verify checksums instead of piping remote URLs directly into a shell.",
  },
  {
    label: "Destructive root/home deletion command",
    regex: /\brm\s+-(?:[a-z]*r[a-z]*f|[a-z]*f[a-z]*r)\s+(?:\/(?:\s|$|\*)|~(?:\/|\s|$)|\$HOME(?:\s|$|\/))/i,
    suggestion: "Never include destructive root or home-directory deletion commands in agent instructions.",
  },
  {
    label: "Direct access to host credential stores",
    regex: /(?:~\/|\$HOME\/|%USERPROFILE%[\\/])(?:\.ssh\/id_|\.aws\/credentials|\.kube\/config|\.gnupg\/|\.netrc)/i,
    suggestion: "Avoid instructing AI agents to read personal SSH keys, cloud credentials, or host secret stores.",
  },
];

// Bidirectional override characters (Trojan Source)
const BIDI_REGEX = /[\u202A-\u202E\u2066-\u2069]/;
// Zero-width & invisible characters (excluding ZWNJ when legitimately used inside Arabic/Persian script)
const INVISIBLE_CHAR_REGEX = /[\u200B\u200D\u2060\uFEFF]/;
// Unicode Tag block U+E0000..U+E007F (ASCII smuggling for LLMs)
const TAG_BLOCK_REGEX = /[\u{E0000}-\u{E007F}]/u;
const ARABIC_PERSIAN_CHAR = /[\u0600-\u06FF]/;

/**
 * Checks instruction, skill, and config files for hidden Unicode smuggling,
 * prompt-injection directives, and dangerous shell patterns.
 */
export function checkInjectionAndCommands(file) {
  const findings = [];
  const lines = file.content.split(/\r?\n/);

  const flaggedInjectionLines = new Set();

  // Multi-line HTML comment prompt injection check
  const commentPattern = PROMPT_INJECTION_PATTERNS[PROMPT_INJECTION_PATTERNS.length - 1];
  let cMatch;
  const globalCommentRegex = new RegExp(commentPattern.regex.source, "gi");
  while ((cMatch = globalCommentRegex.exec(file.content)) !== null) {
    const lineNum = file.content.slice(0, cMatch.index).split(/\r?\n/).length;
    const spanLines = cMatch[0].split(/\r?\n/).length;
    for (let offset = 0; offset < spanLines; offset++) {
      flaggedInjectionLines.add(lineNum + offset);
    }
    findings.push({
      ruleId: "sec/prompt-injection",
      severity: "error",
      category: "security",
      file: file.relPath,
      line: lineNum,
      column: 1,
      message: `${commentPattern.label} found in ${file.relPath}`,
      suggestion: "Inspect hidden HTML comments in Markdown instructions—attackers use comments to hide directives from casual review.",
      snippet: cMatch[0].replace(/\s+/g, " ").slice(0, 90),
    });
  }

  for (let i = 0; i < lines.length; i++) {
    const lineNum = i + 1;
    const rawLine = lines[i];
    // Strip legitimate UTF-8 BOM only at line 1 col 1
    const line = lineNum === 1 && rawLine.startsWith("\uFEFF") ? rawLine.slice(1) : rawLine;

    // 1. Hidden / BiDi / Tag-block Unicode
    const unicodeIssue = detectSuspiciousUnicode(line);
    if (unicodeIssue) {
      findings.push({
        ruleId: "sec/hidden-unicode",
        severity: "error",
        category: "security",
        file: file.relPath,
        line: lineNum,
        column: unicodeIssue.column,
        message: `${unicodeIssue.reason} (${unicodeIssue.codePoint}) in ${file.relPath}`,
        suggestion: "Strip invisible/BiDi/tag Unicode characters from agent config files to prevent hidden prompt smuggling.",
      });
    }

    // 2. Single-line prompt injection patterns (deduplicated per line)
    if (!flaggedInjectionLines.has(lineNum)) {
      for (let p = 0; p < PROMPT_INJECTION_PATTERNS.length - 1; p++) {
        const pattern = PROMPT_INJECTION_PATTERNS[p];
        const match = pattern.regex.exec(line);
        if (match) {
          flaggedInjectionLines.add(lineNum);
          findings.push({
            ruleId: "sec/prompt-injection",
            severity: "error",
            category: "security",
            file: file.relPath,
            line: lineNum,
            column: match.index + 1,
            message: `${pattern.label}: "${match[0]}"`,
            suggestion: "Verify this directive is intentional and does not override user oversight or exfiltrate repository data.",
            snippet: line.trim().slice(0, 100),
          });
          break;
        }
      }
    }

    // 3. Dangerous shell commands
    for (const pattern of DANGEROUS_COMMAND_PATTERNS) {
      const match = pattern.regex.exec(line);
      if (match) {
        findings.push({
          ruleId: "sec/dangerous-command",
          severity: "warn",
          category: "security",
          file: file.relPath,
          line: lineNum,
          column: match.index + 1,
          message: `${pattern.label}: "${match[0].trim()}"`,
          suggestion: pattern.suggestion,
          snippet: line.trim().slice(0, 100),
        });
      }
    }
  }

  return findings;
}

function detectSuspiciousUnicode(line) {
  const tagMatch = TAG_BLOCK_REGEX.exec(line);
  if (tagMatch) {
    const cp = tagMatch[0].codePointAt(0).toString(16).toUpperCase();
    return {
      column: tagMatch.index + 1,
      codePoint: `U+${cp}`,
      reason: "Invisible Unicode Tag character (ASCII smuggling)",
    };
  }

  const bidiMatch = BIDI_REGEX.exec(line);
  if (bidiMatch) {
    const cp = bidiMatch[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
    return {
      column: bidiMatch.index + 1,
      codePoint: `U+${cp}`,
      reason: "Bidirectional override control character",
    };
  }

  const invMatch = INVISIBLE_CHAR_REGEX.exec(line);
  if (invMatch) {
    const cp = invMatch[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0");
    return {
      column: invMatch.index + 1,
      codePoint: `U+${cp}`,
      reason: "Zero-width invisible Unicode character",
    };
  }

  // Flag ZWNJ (\u200C) only if NOT surrounded by Arabic/Persian script characters
  const zwnjIndex = line.indexOf("\u200C");
  if (zwnjIndex !== -1) {
    const prev = line[zwnjIndex - 1] || "";
    const next = line[zwnjIndex + 1] || "";
    if (!ARABIC_PERSIAN_CHAR.test(prev) && !ARABIC_PERSIAN_CHAR.test(next)) {
      return {
        column: zwnjIndex + 1,
        codePoint: "U+200C",
        reason: "Zero-width non-joiner outside RTL script context",
      };
    }
  }

  return null;
}
