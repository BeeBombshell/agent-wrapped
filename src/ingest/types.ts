import type { PhraseKey } from "../metrics/types.js";

export const AGENTS = ["codex", "claude", "cursor", "antigravity", "opencode", "copilot"] as const;
export type Agent = (typeof AGENTS)[number];
export type Provider = Exclude<Agent, "antigravity"> | `antigravity-${Surface}`;

export function isAgent(value: string): value is Agent {
  return AGENTS.some((agent) => agent === value);
}

export type EventKind =
  | "activity"
  | "prompt"
  | "tool"
  | "edit"
  | "test"
  | "commit"
  | "approve"
  | "reject"
  | "revert"
  | "read"
  | "search";

export interface EventMeta {
  words?: number;
  phraseHits?: Partial<Record<PhraseKey, number>>;
  planMode?: boolean;
  topicShift?: boolean;
  courtesy?: boolean;
  gratitude?: boolean;
  verification?: boolean;
  subagentSpawn?: boolean;
  linesAdded?: number;
  linesRemoved?: number;
  files?: number;
}

export type CaptureGap = "timing" | "prompts" | "tools";

/** The surface (runtime) on which the session took place.
 *  - 'cli': terminal/CLI process (e.g. `agy`, `claude`, `codex`)
 *  - 'ide': IDE thread stored by T3 Code
 *  - 'standalone-ide': thread stored by the standalone Antigravity IDE
 *  Used for coverage tracking and deduplication; two sessions on the same
 *  calendar day across surfaces still count as one active day. */
export type Surface = "cli" | "ide" | "standalone-ide";

/** Privacy-safe activity. The collector never receives native IDs or user content. */
export interface NormalizedEvent {
  provider: Agent;
  /** Surface where the session was initiated. Undefined means 'cli' for legacy events. */
  surface?: Surface;
  sessionId: string;
  ts: number;
  kind: EventKind;
  meta?: EventMeta;
  captureGaps?: readonly CaptureGap[];
}

export interface LogSource {
  agent: Agent;
  path: string;
}

export interface IngestOptions {
  year?: number;
  sources?: readonly LogSource[];
  approvedAgents?: readonly Agent[];
  legacy?: boolean;
  // Legacy programmatic JSONL import.
  logPaths?: string[];
  onDiagnostic?: (message: string) => void;
}

export interface IngestReport {
  filesScanned: number;
  linesSkipped: number;
  missing?: Partial<Record<Provider, Partial<Record<CaptureGap, number>>>>;
}

export interface IngestResult extends IngestReport {
  events: NormalizedEvent[];
}
