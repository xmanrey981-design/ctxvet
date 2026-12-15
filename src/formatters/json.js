/**
 * Serializes a ScanReport as formatted JSON.
 */
export function formatJson(report) {
  return JSON.stringify(report, null, 2) + "\n";
}
