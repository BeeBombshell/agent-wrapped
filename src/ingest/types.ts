import type { PhraseKey } from "../metrics/types.js";

export const AGENTS = ["codex", "claude", "cursor", "antigravity"] as const;
export type Agent = (typeof AGENTS)[number];
export type Provider = Agent;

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
  subagentSpawn?: boolean;
  linesAdded?: number;
  linesRemoved?: number;
  files?: number;
}

export type CaptureGap = "timing" | "prompts" | "tools";

/** Privacy-safe activity. The collector never receives native IDs or user content. */
export interface NormalizedEvent {
  provider: Provider;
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
  // Legacy programmatic JSONL import.
  logPaths?: string[];
  onDiagnostic?: (message: string) => void;
}

export interface IngestReport {
  filesScanned: number;
  linesSkipped: number;
}

export interface IngestResult extends IngestReport {
  events: NormalizedEvent[];
}
