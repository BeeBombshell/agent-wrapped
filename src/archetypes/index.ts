import type { MetricKey, Metrics } from "../metrics/types.js";
import { ARCHETYPE_SCORES, HATCHLING_SESSION_LIMIT, hasDefiningEvidence } from "./config.js";
import { buildCard } from "./copy.js";
import { ARCHETYPE_IDS, type ArchetypeCandidate, type ArchetypeResult } from "./types.js";

export {
  ARCHETYPE_IDS,
  type ArchetypeId,
  type ArchetypeResult,
  type CardModel,
  type CardStat,
} from "./types.js";

export function compareCandidates(a: ArchetypeCandidate, b: ArchetypeCandidate): number {
  const share = (candidate: ArchetypeCandidate) =>
    candidate.supportingSessions / Math.max(1, candidate.observedSessions);
  return (
    Number(b.eligible) - Number(a.eligible) ||
    b.score - a.score ||
    share(b) - share(a) ||
    b.supportingSessions - a.supportingSessions ||
    b.id.localeCompare(a.id, "en")
  );
}

export function selectArchetype(metrics: Metrics, handle?: string): ArchetypeResult {
  const unavailable = new Set(metrics.unavailable);
  const entries = ARCHETYPE_IDS.filter((id) => id !== "hatchling").map((id) => {
    let totalWeight = 0;
    let total = 0;
    const drivers = new Set<MetricKey>();
    const missingMetrics = new Set<MetricKey>();
    for (const { metric, weight, value, requires = [] } of ARCHETYPE_SCORES[id]) {
      const missing = [metric, ...requires].filter((key) => unavailable.has(key));
      if (missing.length) {
        for (const key of missing) missingMetrics.add(key);
        continue;
      }
      const score = value(metrics);
      if (!Number.isFinite(score)) continue;
      totalWeight += weight;
      total += weight * score;
      if (score > 0) drivers.add(metric);
    }
    const eligible = hasDefiningEvidence(id, drivers, metrics);
    return {
      id,
      eligible,
      observedSessions: metrics.scoringSamples?.sessionEvidence?.[id]?.observed ?? 0,
      supportingSessions: metrics.scoringSamples?.sessionEvidence?.[id]?.supporting ?? 0,
      availableWeight: totalWeight,
      score: eligible ? Math.min(1, total / totalWeight) : 0,
      drivers: [...drivers],
      missingMetrics: [...missingMetrics],
    } satisfies ArchetypeCandidate;
  });

  const hatchling = metrics.sessions < HATCHLING_SESSION_LIMIT;
  const ranked = entries.sort(compareCandidates);
  const [winner, second] = ranked.filter(({ eligible }) => eligible);
  const id = hatchling ? "hatchling" : (winner?.id ?? "hatchling");
  const scores = Object.fromEntries([
    ...entries.map(({ id, score }) => [id, score]),
    ["hatchling", Number(id === "hatchling")],
  ]) as ArchetypeResult["scores"];

  return {
    card: buildCard(id, metrics, unavailable, handle),
    scores,
    ranking: ranked,
    closeMatch:
      !hatchling &&
      winner &&
      second &&
      winner.score === second.score &&
      winner.supportingSessions === second.supportingSessions &&
      winner.observedSessions === second.observedSessions
        ? second.id
        : null,
    explain: hatchling
      ? [`Fewer than ${HATCHLING_SESSION_LIMIT} sessions.`]
      : (winner?.drivers.map((metric) => `${metric} contributed to the ${id} score.`) ?? [
          "No archetype had enough defining evidence.",
        ]),
  };
}
