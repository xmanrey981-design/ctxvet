/**
 * Lightweight zero-dependency TOML parser tailored for .codex/config.toml
 * and similar agent configuration files. Supports tables, dotted keys,
 * strings, booleans, numbers, single-line & multi-line arrays, and inline tables.
 * @param {string} raw
 */
export function parseToml(raw) {
  const root = {};
  let current = root;
  const lines = raw.split(/\r?\n/);

  for (let idx = 0; idx < lines.length; idx++) {
    const lineNum = idx + 1;
    let line = stripTomlComment(lines[idx]).trim();
    if (!line) continue;

    // Table header: [mcp_servers.github] or [mcp_servers."my-server"]
    if (line.startsWith("[")) {
      const isArrayTable = line.startsWith("[[") && line.endsWith("]]");
      const isStdTable = !isArrayTable && line.endsWith("]");
      if (!isArrayTable && !isStdTable) {
        return { value: null, error: `Unclosed table header at line ${lineNum}`, line: lineNum };
      }

      const header = isArrayTable ? line.slice(2, -2).trim() : line.slice(1, -1).trim();
      const parts = splitDottedKey(header);
      if (!parts.length) {
        return { value: null, error: `Empty table header at line ${lineNum}`, line: lineNum };
      }

      if (isArrayTable) {
        let target = root;
        for (let i = 0; i < parts.length - 1; i++) {
          const p = parts[i];
          if (!target[p] || typeof target[p] !== "object") target[p] = {};
          target = target[p];
        }
        const leaf = parts[parts.length - 1];
        if (!Array.isArray(target[leaf])) target[leaf] = [];
        const obj = {};
        target[leaf].push(obj);
        current = obj;
      } else {
        let target = root;
        for (const p of parts) {
          if (!target[p] || typeof target[p] !== "object") target[p] = {};
          target = target[p];
        }
        current = target;
      }
      continue;
    }

    // Key = Value
    const eqIndex = findEqualsOutsideQuotes(line);
    if (eqIndex === -1) {
      return { value: null, error: `Expected '=' assignment at line ${lineNum}`, line: lineNum };
    }

    const keyPart = line.slice(0, eqIndex).trim();
    let valPart = line.slice(eqIndex + 1).trim();

    // Support multiline arrays [...]
    if (valPart.startsWith("[") && !isBalancedBrackets(valPart)) {
      while (idx + 1 < lines.length && !isBalancedBrackets(valPart)) {
        idx++;
        const nextClean = stripTomlComment(lines[idx]).trim();
        if (nextClean) valPart += " " + nextClean;
      }
      if (!isBalancedBrackets(valPart)) {
        return { value: null, error: `Unclosed array starting at line ${lineNum}`, line: lineNum };
      }
    }

    const keys = splitDottedKey(keyPart);
    if (!keys.length) {
      return { value: null, error: `Invalid key at line ${lineNum}`, line: lineNum };
    }

    const parsedVal = parseTomlValue(valPart, lineNum);
    if (parsedVal.error) {
      return { value: null, error: parsedVal.error, line: lineNum };
    }

    let target = current;
    for (let i = 0; i < keys.length - 1; i++) {
      const k = keys[i];
      if (!target[k] || typeof target[k] !== "object") target[k] = {};
      target = target[k];
    }
    target[keys[keys.length - 1]] = parsedVal.value;
  }

  return { value: root, error: null, line: 1 };
}

function stripTomlComment(line) {
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inDouble) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") inSingle = false;
    } else {
      if (ch === '"') inDouble = true;
      else if (ch === "'") inSingle = true;
      else if (ch === "#") return line.slice(0, i);
    }
  }
  return line;
}

function findEqualsOutsideQuotes(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === "=" && !inSingle && !inDouble) return i;
  }
  return -1;
}

function splitDottedKey(keyStr) {
  const parts = [];
  let current = "";
  let inQuote = null;
  for (let i = 0; i < keyStr.length; i++) {
    const ch = keyStr[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
      else current += ch;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === ".") {
      if (current.trim()) parts.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current.trim());
  return parts;
}

function isBalancedBrackets(str) {
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inDouble) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
    } else if (inSingle) {
      if (ch === "'") inSingle = false;
    } else {
      if (ch === '"') inDouble = true;
      else if (ch === "'") inSingle = true;
      else if (ch === "[") depth++;
      else if (ch === "]") depth--;
    }
  }
  return depth === 0;
}

function parseTomlValue(val, lineNum) {
  if (!val) return { value: "", error: null };

  if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
    if (val.startsWith('"')) {
      try {
        return { value: JSON.parse(val), error: null };
      } catch {
        return { value: val.slice(1, -1), error: null };
      }
    }
    return { value: val.slice(1, -1), error: null };
  }

  if (val === "true") return { value: true, error: null };
  if (val === "false") return { value: false, error: null };

  if (/^-?\d+(\.\d+)?$/.test(val.replace(/_/g, ""))) {
    return { value: Number(val.replace(/_/g, "")), error: null };
  }

  if (val.startsWith("[") && val.endsWith("]")) {
    const inner = val.slice(1, -1).trim();
    if (!inner) return { value: [], error: null };
    const items = splitTopLevel(inner, ",");
    const result = [];
    for (const item of items) {
      if (!item.trim()) continue;
      const parsed = parseTomlValue(item.trim(), lineNum);
      if (parsed.error) return parsed;
      result.push(parsed.value);
    }
    return { value: result, error: null };
  }

  if (val.startsWith("{") && val.endsWith("}")) {
    const inner = val.slice(1, -1).trim();
    if (!inner) return { value: {}, error: null };
    const entries = splitTopLevel(inner, ",");
    const obj = {};
    for (const entry of entries) {
      const trimmed = entry.trim();
      if (!trimmed) continue;
      const eq = findEqualsOutsideQuotes(trimmed);
      if (eq === -1) {
        return { value: null, error: `Invalid inline table entry at line ${lineNum}` };
      }
      const k = splitDottedKey(trimmed.slice(0, eq).trim())[0];
      const v = parseTomlValue(trimmed.slice(eq + 1).trim(), lineNum);
      if (v.error) return v;
      obj[k] = v.value;
    }
    return { value: obj, error: null };
  }

  return { value: val, error: null };
}

function splitTopLevel(str, sep) {
  const parts = [];
  let current = "";
  let inSingle = false;
  let inDouble = false;
  let escaped = false;
  let depth = 0;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (inDouble) {
      current += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inDouble = false;
      continue;
    }
    if (inSingle) {
      current += ch;
      if (ch === "'") inSingle = false;
      continue;
    }
    if (ch === '"') inDouble = true;
    else if (ch === "'") inSingle = true;
    else if (ch === "[" || ch === "{") depth++;
    else if (ch === "]" || ch === "}") depth--;

    if (ch === sep && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += ch;
    }
  }
  if (current) parts.push(current);
  return parts;
}
