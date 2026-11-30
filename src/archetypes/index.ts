import type { Metrics } from "../metrics/types.js";
import {
  ARCHETYPE_PRIORITY,
  ARCHETYPE_SCORES,
  HATCHLING_SESSION_LIMIT,
  TIE_MARGIN,
} from "./config.js";
import { buildCard } from "./copy.js";
import type { ArchetypeResult } from "./types.js";

export {
  ARCHETYPE_IDS,
  type ArchetypeId,
  type ArchetypeResult,
  type CardModel,
  type CardStat,
} from "./types.js";

export function selectArchetype(metrics: Metrics, handle?: string): ArchetypeResult {
  const unavailable = new Set(metrics.unavailable);
  const entries = ARCHETYPE_PRIORITY.map((id, priority) => {
    let totalWeight = 0;
    let total = 0;
    const drivers: string[] = [];
    for (const { metric, weight, value, requires = [] } of ARCHETYPE_SCORES[id]) {
      if (unavailable.has(metric) || requires.some((dependency) => unavailable.has(dependency))) {
        continue;
      }
      const score = value(metrics);
      if (!Number.isFinite(score)) continue;
      totalWeight += weight;
      total += weight * score;
      if (score > 0 && !drivers.includes(metric)) drivers.push(metric);
    }
    return {
      id,
      priority,
      covered: totalWeight > 0,
      score: totalWeight ? Math.min(1, total / totalWeight) : 0,
      drivers,
    };
  });

  const hatchling = metrics.sessions < HATCHLING_SESSION_LIMIT;
  const [first, second] = entries
    .filter(({ covered }) => covered)
    .sort((a, b) => b.score - a.score);
  const winner =
    first &&
    second &&
    first.score - second.score <= TIE_MARGIN + Number.EPSILON &&
    second.priority < first.priority
      ? second
      : first;
  const id = hatchling ? "hatchling" : (winner?.id ?? ARCHETYPE_PRIORITY[0]);
  const scores = Object.fromEntries([
    ...entries.map(({ id, score }) => [id, score]),
    ["hatchling", Number(hatchling)],
  ]) as ArchetypeResult["scores"];

  return {
    card: buildCard(id, metrics, unavailable, handle),
    scores,
    explain: hatchling
      ? [`Fewer than ${HATCHLING_SESSION_LIMIT} sessions.`]
      : (winner?.drivers.map((metric) => `${metric} contributed to the ${id} score.`) ?? [
          "No covered metrics were available for scoring.",
        ]),
  };
}
