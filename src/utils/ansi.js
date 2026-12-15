/**
 * Zero-dependency ANSI styling helper honoring NO_COLOR and explicit flags.
 * @param {boolean} enabled
 */
export function createAnsi(enabled) {
  const wrap = (open, close) => (text) => (enabled ? `\x1b[${open}m${text}\x1b[${close}m` : String(text));
  return {
    bold: wrap(1, 22),
    dim: wrap(2, 22),
    red: wrap(31, 39),
    green: wrap(32, 39),
    yellow: wrap(33, 39),
    blue: wrap(34, 39),
    magenta: wrap(35, 39),
    cyan: wrap(36, 39),
    gray: wrap(90, 39),
    bgRed: wrap(41, 49),
  };
}

export function shouldUseColor(explicitFlag) {
  if (explicitFlag === false) return false;
  if (explicitFlag === true) return true;
  if (process.env.NO_COLOR !== undefined) return false;
  if (process.env.FORCE_COLOR && process.env.FORCE_COLOR !== "0") return true;
  return Boolean(process.stdout && process.stdout.isTTY);
}
