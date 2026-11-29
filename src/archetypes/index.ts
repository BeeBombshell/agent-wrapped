import type { Metrics } from "../metrics/types.js";
import type { ArchetypeId, ArchetypeResult } from "./types.js";

export {
  ARCHETYPE_IDS,
  type ArchetypeId,
  type ArchetypeResult,
  type CardModel,
  type CardStat,
} from "./types.js";

/**
 * Placeholder archetype selection (Phase 2).
 * Currently falls back to `hatchling` when metrics are below threshold.
 */
export function selectArchetype(metrics: Metrics, handle?: string): ArchetypeResult {
  const zeroScores = {
    "night-owl": 0,
    speedrunner: 0,
    skeptic: 0,
    architect: 0,
    surgeon: 0,
    delegator: 0,
    streaker: 0,
    diplomat: 0,
    detective: 0,
    refactorer: 0,
    "vibe-coder": 0,
    "yak-shaver": 0,
    hatchling: 1,
  } satisfies Record<ArchetypeId, number>;

  return {
    card: {
      archetype: "hatchling",
      ...(handle !== undefined ? { handle } : {}),
      stats: [
        { label: "SESSIONS", value: String(metrics.sessions) },
        { label: "HRS W/ AGENT", value: String(Math.round(metrics.hours)) },
        { label: "ACTIVE DAYS", value: String(metrics.activeDays) },
        { label: "MOOD", value: "CURIOUS" },
      ],
      ingredients: "Curiosity, a first prompt and plenty of room to grow.",
      year: metrics.year,
    },
    scores: zeroScores,
    explain: ["Stub implementation (Phase 2 pending): defaulted to hatchling."],
  };
}
