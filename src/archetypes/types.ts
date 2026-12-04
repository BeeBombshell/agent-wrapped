import type { MetricKey } from "../metrics/types.js";

export const ARCHETYPE_IDS = [
  "night-owl",
  "speedrunner",
  "skeptic",
  "architect",
  "surgeon",
  "delegator",
  "streaker",
  "diplomat",
  "detective",
  "refactorer",
  "vibe-coder",
  "yak-shaver",
  "hatchling",
] as const;

export type ArchetypeId = (typeof ARCHETYPE_IDS)[number];

export interface CardStat {
  label: string;
  value: string;
}

export interface CardModel {
  archetype: ArchetypeId;
  handle?: string;
  stats: [CardStat, CardStat, CardStat, CardStat];
  ingredients: string;
  year: number;
}

export interface ArchetypeResult {
  card: CardModel;
  scores: Record<ArchetypeId, number>;
  explain: string[];
  ranking: ArchetypeCandidate[];
  closeMatch: ArchetypeCandidate["id"] | null;
}

export interface ArchetypeCandidate {
  id: Exclude<ArchetypeId, "hatchling">;
  score: number;
  eligible: boolean;
  observedSessions: number;
  supportingSessions: number;
  availableWeight: number;
  drivers: MetricKey[];
  missingMetrics: MetricKey[];
}
