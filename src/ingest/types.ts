import type { PhraseKey } from "../metrics/types.js";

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
  linesAdded?: number;
  linesRemoved?: number;
  files?: number;
}

/**
 * Normalized event produced by `/ingest`.
 * Never retains raw prompt text, file paths, repo names, or code.
 */
export interface NormalizedEvent {
  sessionId: string;
  ts: number; // epoch ms
  kind: EventKind;
  meta?: EventMeta;
}

export interface IngestOptions {
  year?: number;
  logPaths?: string[];
}

export interface IngestResult {
  events: NormalizedEvent[];
  filesScanned: number;
  linesSkipped: number;
}
