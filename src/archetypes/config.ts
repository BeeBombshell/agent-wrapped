import type { MetricKey, Metrics } from "../metrics/types.js";
import type { ArchetypeId } from "./types.js";

interface ScoreSignal {
  metric: MetricKey;
  weight: number;
  value: (metrics: Metrics) => number;
  requires?: readonly MetricKey[];
}

const unit = (value: number): number => Math.max(0, Math.min(1, value));

function range(
  metric: Exclude<MetricKey, "phrases">,
  weight: number,
  zero: number,
  full: number,
): ScoreSignal {
  return { metric, weight, value: (metrics) => unit((metrics[metric] - zero) / (full - zero)) };
}

function perSession(
  metric: ScoreSignal["metric"],
  weight: number,
  full: number,
  count: ScoreSignal["value"],
): ScoreSignal {
  return {
    metric,
    weight,
    requires: ["sessions"],
    value: (metrics) => unit(count(metrics) / Math.max(1, metrics.sessions) / full),
  };
}

export const HATCHLING_SESSION_LIMIT = 10;
export const TIE_MARGIN = 0.05;

/** Fixed priority within TIE_MARGIN of the highest score. */
export const ARCHETYPE_PRIORITY = [
  "night-owl",
  "architect",
  "skeptic",
  "delegator",
  "streaker",
  "refactorer",
  "detective",
  "yak-shaver",
  "surgeon",
  "diplomat",
  "speedrunner",
  "vibe-coder",
] as const satisfies readonly Exclude<ArchetypeId, "hatchling">[];

export const ARCHETYPE_SCORES = {
  "night-owl": [
    {
      metric: "peakHour",
      weight: 0.65,
      value: (m) => unit(1 - Math.min(Math.abs(m.peakHour - 2), 24 - Math.abs(m.peakHour - 2)) / 4),
    },
    perSession("afterMidnightCommits", 0.35, 0.35, (m) => m.afterMidnightCommits),
  ],
  speedrunner: [
    {
      metric: "avgPromptWords",
      weight: 0.45,
      value: (m) => (m.avgPromptWords > 0 ? unit((12 - m.avgPromptWords) / 10) : 0),
    },
    {
      metric: "longestSessionMin",
      weight: 0.3,
      value: (m) => (m.longestSessionMin > 0 ? unit((12 - m.longestSessionMin) / 11) : 0),
    },
    range("acceptRate", 0.15, 0.75, 1),
    perSession("phrases", 0.1, 1, (m) => m.phrases.continue),
  ],
  skeptic: [
    range("rejectRate", 0.45, 0.05, 0.5),
    perSession("phrases", 0.35, 0.9, (m) => m.phrases.areYouSure),
    perSession("phrases", 0.2, 0.9, (m) => m.phrases.why),
  ],
  architect: [
    range("plannedFirstRate", 0.85, 0.15, 0.85),
    perSession("testRuns", 0.15, 2, (m) => m.testRuns),
  ],
  surgeon: [
    {
      metric: "avgDiffLines",
      weight: 0.55,
      value: (m) => (m.avgDiffLines > 0 ? unit((36 - m.avgDiffLines) / 34) : 0),
    },
    {
      metric: "filesPerChange",
      weight: 0.3,
      value: (m) => (m.filesPerChange > 0 ? unit((5 - m.filesPerChange) / 4) : 0),
    },
    range("revertRate", 0.15, 0.15, 0),
  ],
  delegator: [
    range("longestAutoRunMin", 0.6, 8, 24),
    perSession("subagentsSpawned", 0.3, 2, (m) => m.subagentsSpawned),
    {
      metric: "interruptionsPerRun",
      weight: 0.1,
      requires: ["longestAutoRunMin"],
      value: (m) => (m.longestAutoRunMin >= 8 ? unit((3 - m.interruptionsPerRun) / 3) : 0),
    },
  ],
  streaker: [range("longestStreakDays", 0.85, 3, 24), range("activeDays", 0.15, 10, 90)],
  diplomat: [
    perSession("phrases", 0.5, 2, (m) => m.phrases.please),
    perSession("phrases", 0.35, 1, (m) => m.phrases.thanks),
    perSession("phrases", 0.15, 1, (m) => m.phrases.sorry),
  ],
  detective: [
    range("readsBeforeEdit", 0.9, 0, 2),
    perSession("testRuns", 0.1, 1, (m) => m.testRuns),
  ],
  refactorer: [perSession("netLines", 1, 8, (m) => -m.netLines)],
  "vibe-coder": [range("avgPromptWords", 0.9, 15, 42), range("acceptRate", 0.1, 0.75, 1)],
  "yak-shaver": [range("topicSwitchesPerRun", 1, 0, 3)],
} satisfies Record<Exclude<ArchetypeId, "hatchling">, readonly ScoreSignal[]>;
