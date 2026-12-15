export type Severity = "error" | "warn" | "info";

export type Category = "security" | "mcp" | "references" | "tokens";

export type FileKind = "instruction" | "mcp-config" | "codex-config" | "skill";

export interface DiscoveredFile {
  /** Absolute path on disk */
  absPath: string;
  /** Workspace-relative POSIX path */
  relPath: string;
  /** Logical category of config file */
  kind: FileKind;
  /** Ecosystem tool associated with this file */
  tool: string;
  /** Raw UTF-8 content */
  content: string;
  /** Byte size */
  bytes: number;
  /** Estimated token count */
  tokens: number;
}

export interface Finding {
  ruleId: string;
  severity: Severity;
  category: Category;
  file: string;
  line: number;
  column: number;
  message: string;
  suggestion?: string;
  snippet?: string;
}

export interface ScanSummary {
  filesScanned: number;
  totalTokens: number;
  errors: number;
  warnings: number;
  infos: number;
  score: number;
}

export interface ScanReport {
  tool: string;
  version: string;
  rootDir: string;
  timestamp: string;
  files: Array<{
    path: string;
    kind: FileKind;
    tool: string;
    bytes: number;
    tokens: number;
  }>;
  findings: Finding[];
  summary: ScanSummary;
}

export interface CtxvetConfig {
  ignore?: string[];
  disableRules?: string[];
  severityOverrides?: Record<string, Severity>;
  tokenBudget?: {
    fileWarn?: number;
    fileError?: number;
    totalWarn?: number;
  };
  checkBinaries?: boolean;
}

export interface ScanOptions {
  rootDir?: string;
  config?: CtxvetConfig;
  checkBinaries?: boolean;
}

export function scanProject(options?: ScanOptions): ScanReport;
export function loadConfig(rootDir: string, explicitPath?: string): CtxvetConfig;
export function formatTerminal(report: ScanReport, options?: { color?: boolean; verbose?: boolean }): string;
export function formatJson(report: ScanReport): string;
export function formatSarif(report: ScanReport): string;
