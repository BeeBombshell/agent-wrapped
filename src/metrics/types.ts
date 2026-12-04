import type { ArchetypeId } from "../archetypes/types.js";
import type { Provider } from "../ingest/types.js";

export const ALLOWLISTED_PHRASES = [
  "please",
  "thanks",
  "sorry",
  "continue",
  "areYouSure",
  "why",
] as const;

export type PhraseKey = (typeof ALLOWLISTED_PHRASES)[number];
export const PER_EDIT_NET_REMOVAL_LIMIT = 8;

/**
 * Aggregated metrics produced by `/metrics`.
 * The rest of the application only ever sees this privacy-safe summary.
 */
export interface MetricValues {
  year: number;
  /** Activity windows split by at least 30 minutes of idle time. */
  sessions: number;
  /** Elapsed time from the first to last recognized event in each window. */
  hours: number;
  longestSessionMin: number;
  peakHour: number; // 0-23, local time
  afterMidnightCommits: number;
  activeDays: number;
  longestStreakDays: number;
  weekendsWorked: number;
  avgPromptWords: number;
  acceptRate: number; // 0-1
  rejectRate: number; // 0-1
  revertRate: number; // 0-1
  avgDiffLines: number;
  filesPerChange: number;
  testRuns: number;
  plannedFirstRate: number; // 0-1
  longestAutoRunMin: number;
  interruptionsPerRun: number;
  subagentsSpawned: number;
  readsBeforeEdit: number;
  netLines: number; // added - removed
  topicSwitchesPerRun: number;
  phrases: Record<PhraseKey, number>;
}

export type MetricKey =
  | Exclude<keyof MetricValues, "year">
  | "conversations"
  | "shortProductiveSessionRate"
  | "lateDayRate"
  | "gratitudePromptRate"
  | "courtesyPromptRate"
  | "verificationPromptRate";

export interface Metrics extends MetricValues {
  /** Distinct source conversations with a dated event in the target year. */
  conversations: number;
  shortProductiveSessionRate: number;
  lateDayRate: number;
  gratitudePromptRate: number;
  courtesyPromptRate: number;
  verificationPromptRate: number;
  providers: Provider[];
  coverage: Record<MetricKey, Partial<Record<Provider, number>>>;
  unavailable: MetricKey[];
  scoringSamples?: {
    sessionEvidence?: Partial<
      Record<Exclude<ArchetypeId, "hatchling">, { observed: number; supporting: number }>
    >;
    measuredEdits: number;
    netRemovingEdits: number;
    boundedNetRemoval: number;
    codexToolSessions: number;
    shortProductiveSessions: number;
  };
}
