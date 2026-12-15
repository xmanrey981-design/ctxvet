/**
 * Strips single-line (//) and block (/* *\/) comments plus trailing commas
 * from JSONC content while preserving string literals and line numbers.
 * @param {string} input
 */
export function stripJsonc(input) {
  let out = "";
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    const next = input[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i++;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i++;
      continue;
    }

    // Line comment //
    if (ch === "/" && next === "/") {
      i += 2;
      while (i < input.length && input[i] !== "\n") {
        i++;
      }
      continue;
    }

    // Block comment /* ... */
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) {
        if (input[i] === "\n") out += "\n";
        i++;
      }
      i += 2;
      continue;
    }

    out += ch;
    i++;
  }

  // Remove trailing commas outside strings
  return removeTrailingCommas(out);
}

function removeTrailingCommas(input) {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (inString) {
      out += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }
    if (ch === ",") {
      let j = i + 1;
      while (j < input.length && /\s/.test(input[j])) j++;
      if (input[j] === "}" || input[j] === "]") {
        continue;
      }
    }
    out += ch;
  }

  return out;
}

/**
 * Parses JSON or JSONC safely and returns { value, error, line }.
 * @param {string} raw
 */
export function parseJsonc(raw) {
  const cleaned = stripJsonc(raw);
  try {
    return { value: JSON.parse(cleaned), error: null, line: 1 };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    let line = 1;
    const posMatch = message.match(/position\s+(\d+)/i);
    if (posMatch) {
      const pos = Number(posMatch[1]);
      line = cleaned.slice(0, pos).split("\n").length;
    } else {
      const lineMatch = message.match(/line\s+(\d+)/i);
      if (lineMatch) line = Number(lineMatch[1]);
    }
    return { value: null, error: message, line };
  }
}
