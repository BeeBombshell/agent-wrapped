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
  sample?: "codexToolSessions",
): ScoreSignal {
  return {
    metric,
    weight,
    requires: sample ? [] : ["sessions"],
    value: (metrics) =>
      unit(
        count(metrics) /
          Math.max(1, (sample && metrics.scoringSamples?.[sample]) ?? metrics.sessions) /
          full,
      ),
  };
}

export const HATCHLING_SESSION_LIMIT = 10;
const MIN_SCORING_SAMPLE = 3;
// This is a scoring target. The metrics layer caps the influence of each edit separately.
const FULL_REFACTORER_NET_REMOVAL_PER_EDIT = 4;

export function hasDefiningEvidence(
  id: Exclude<ArchetypeId, "hatchling">,
  drivers: ReadonlySet<MetricKey>,
  metrics: Metrics,
): boolean {
  switch (id) {
    case "night-owl":
      return (
        drivers.has("lateDayRate") && metrics.lateDayRate * metrics.activeDays >= 2 - Number.EPSILON
      );
    case "architect":
      return drivers.has("plannedFirstRate");
    case "detective":
      return drivers.has("readsBeforeEdit");
    case "speedrunner":
      return (
        drivers.has("shortProductiveSessionRate") &&
        (metrics.scoringSamples?.shortProductiveSessions ?? 0) >= MIN_SCORING_SAMPLE
      );
    case "surgeon":
      return (
        drivers.has("avgDiffLines") &&
        (metrics.scoringSamples?.measuredEdits ?? 0) >= MIN_SCORING_SAMPLE
      );
    case "refactorer":
      return (
        drivers.has("netLines") &&
        (metrics.scoringSamples?.netRemovingEdits ?? 0) >= MIN_SCORING_SAMPLE
      );
    case "streaker":
      return drivers.has("longestStreakDays");
    default:
      return drivers.size > 0;
  }
}

export const ARCHETYPE_SCORES: Record<Exclude<ArchetypeId, "hatchling">, readonly ScoreSignal[]> = {
  "night-owl": [range("lateDayRate", 1, 0.1, 0.8)],
  speedrunner: [
    range("shortProductiveSessionRate", 0.8, 0.25, 0.85),
    {
      metric: "avgPromptWords",
      weight: 0.2,
      value: (m) => (m.avgPromptWords > 0 ? unit((12 - m.avgPromptWords) / 10) : 0),
    },
  ],
  skeptic: [range("verificationPromptRate", 1, 0.05, 0.8)],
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
    range("longestAutoRunMin", 0.6, 8, 21),
    perSession("subagentsSpawned", 0.3, 2, (m) => m.subagentsSpawned, "codexToolSessions"),
    {
      metric: "interruptionsPerRun",
      weight: 0.1,
      requires: ["longestAutoRunMin"],
      value: (m) => (m.longestAutoRunMin >= 8 ? unit((3 - m.interruptionsPerRun) / 3) : 0),
    },
  ],
  streaker: [range("longestStreakDays", 0.85, 3, 28), range("activeDays", 0.15, 10, 90)],
  diplomat: [
    range("courtesyPromptRate", 0.8, 0.05, 0.85),
    range("gratitudePromptRate", 0.2, 0, 0.5),
  ],
  detective: [
    range("readsBeforeEdit", 0.9, 0, 2.4),
    perSession("testRuns", 0.1, 1, (m) => m.testRuns),
  ],
  refactorer: [
    {
      metric: "netLines",
      weight: 1,
      value: (m) =>
        unit(
          (m.scoringSamples?.boundedNetRemoval ?? 0) /
            Math.max(1, m.scoringSamples?.measuredEdits ?? 0) /
            FULL_REFACTORER_NET_REMOVAL_PER_EDIT,
        ),
    },
  ],
  "vibe-coder": [range("avgPromptWords", 0.9, 15, 48), range("acceptRate", 0.1, 0.75, 1)],
  "yak-shaver": [range("topicSwitchesPerRun", 1, 0, 2.75)],
};
