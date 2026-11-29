export const ALLOWLISTED_PHRASES = [
  "please",
  "thanks",
  "sorry",
  "continue",
  "areYouSure",
  "why",
] as const;

export type PhraseKey = (typeof ALLOWLISTED_PHRASES)[number];

/**
 * Aggregated metrics produced by `/metrics`.
 * The rest of the application only ever sees this privacy-safe summary.
 */
export interface Metrics {
  year: number;
  sessions: number;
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
