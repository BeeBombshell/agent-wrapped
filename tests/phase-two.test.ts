import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { ARCHETYPE_IDS, type ArchetypeId, selectArchetype } from "../src/archetypes/index.js";
import { streamSessionEvents } from "../src/ingest/index.js";
import { computeStreamingMetrics, createEmptyMetrics } from "../src/metrics/index.js";
import type { MetricKey, Metrics } from "../src/metrics/types.js";

function metricsWith(values: Partial<Metrics>, available: MetricKey[]): Metrics {
  const empty = createEmptyMetrics(2026);
  return {
    ...empty,
    sessions: 12,
    ...values,
    unavailable: empty.unavailable.filter((metric) => !available.includes(metric)),
  };
}

describe("phase two archetype scoring", () => {
  it("classifies every generated JSONL fixture through the normal metrics path", async () => {
    const root = await mkdtemp(join(tmpdir(), "agent-wrapped-phase-two-"));
    const expectedSignals: Partial<Record<ArchetypeId, Partial<Metrics>>> = {
      surgeon: { avgDiffLines: 2, filesPerChange: 1, netLines: 0 },
      delegator: { subagentsSpawned: 36, longestAutoRunMin: (24 * 60 - 4) / 60 },
      refactorer: { avgDiffLines: 17, netLines: -540 },
      "yak-shaver": { topicSwitchesPerRun: 3 },
    };
    vi.stubEnv("TZ", "UTC");
    try {
      execFileSync(process.execPath, ["--import", "tsx", "fixtures/generate.ts", "--out", root]);
      for (const intended of ARCHETYPE_IDS) {
        const events = streamSessionEvents({
          approvedAgents: ["codex"],
          sources: [{ agent: "codex", path: join(root, intended) }],
          year: 2026,
        });
        const metrics = await computeStreamingMetrics(events, 2026);
        const signals = expectedSignals[intended];
        if (signals) expect(metrics).toMatchObject(signals);
        const result = selectArchetype(metrics);
        expect(result.card.archetype, JSON.stringify(result.scores)).toBe(intended);
        expect(result.card.stats).toHaveLength(4);
        expect(result.card).not.toHaveProperty("explain");
        expect(JSON.stringify(result)).not.toContain("synthetic-canary-prompt");
      }
    } finally {
      vi.unstubAllEnvs();
      await rm(root, { recursive: true, force: true });
    }
  });

  it("renormalizes unavailable signals and replaces their card stats with covered values", () => {
    const metrics = metricsWith(
      {
        peakHour: 2,
        hours: 612,
        longestSessionMin: 582,
        afterMidnightCommits: 211,
        activeDays: 24,
      },
      ["sessions", "peakHour", "hours", "longestSessionMin", "activeDays"],
    );

    expect(selectArchetype(metrics, "OWL")).toMatchObject({
      scores: { "night-owl": 1 },
      explain: ["peakHour contributed to the night-owl score."],
      card: {
        archetype: "night-owl",
        handle: "OWL",
        stats: [
          { label: "PEAK HOUR", value: "2 AM" },
          { label: "HRS W/ AGENT", value: "612" },
          { label: "LONGEST RUN", value: "9H 42M" },
          { label: "ACTIVE DAYS", value: "24" },
        ],
      },
    });

    metrics.unavailable = metrics.unavailable.filter((key) => key !== "afterMidnightCommits");
    metrics.afterMidnightCommits = 0;
    expect(selectArchetype(metrics).scores["night-owl"]).toBe(0.65);
  });

  it("resolves a near tie by priority and uses the higher score outside the tie range", () => {
    const available = [
      "sessions",
      "peakHour",
      "plannedFirstRate",
      "testRuns",
    ] satisfies MetricKey[];
    const score = (architect: number) =>
      selectArchetype(
        metricsWith({ peakHour: 3, plannedFirstRate: 0.15 + (architect * 0.7) / 0.85 }, available),
      );

    expect(score(0.79).card.archetype).toBe("night-owl");
    expect(score(0.8).card.archetype).toBe("night-owl");
    expect(score(0.82).card.archetype).toBe("architect");
    expect(
      selectArchetype({ ...metricsWith({ peakHour: 2 }, ["peakHour"]), sessions: 9 }).card
        .archetype,
    ).toBe("hatchling");
    expect(
      selectArchetype({ ...metricsWith({ peakHour: 2 }, ["peakHour"]), sessions: 10 }).card
        .archetype,
    ).toBe("night-owl");
  });

  it("keeps uncovered candidates out of ties and uses covered Hatchling fallback stats", () => {
    const weakDetour = metricsWith({ topicSwitchesPerRun: 0.1 }, ["topicSwitchesPerRun"]);
    expect(selectArchetype(weakDetour).card.archetype).toBe("yak-shaver");

    const hatchling = metricsWith(
      { sessions: 2, activeDays: 1, longestSessionMin: 22, hours: 531 },
      ["sessions", "activeDays", "longestSessionMin"],
    );
    expect(selectArchetype(hatchling).card.stats).toEqual([
      { label: "SESSIONS", value: "2" },
      { label: "ACTIVE DAYS", value: "1" },
      { label: "LONGEST RUN", value: "22M" },
      { label: "MOOD", value: "CURIOUS" },
    ]);
  });

  it("keeps scores bounded, cards deterministic, and archetypes distributed across 200 mixed profiles", () => {
    let randomState = 2179;
    const random = () => {
      randomState = (Math.imul(1_664_525, randomState) + 1_013_904_223) >>> 0;
      return randomState / 2 ** 32;
    };
    const selectionCounts = new Map<ArchetypeId, number>();
    const baseline = createEmptyMetrics(2026);

    for (let sample = 0; sample < 200; sample++) {
      const sessions = 3 + Math.floor(random() * 320);
      const peakHour = Math.floor(random() * 24);
      const metrics: Metrics = {
        ...baseline,
        sessions,
        hours: random() * 10_000,
        longestSessionMin: random() * 180,
        peakHour,
        afterMidnightCommits: Math.floor(sessions * random() * (peakHour < 6 ? 0.45 : 0.1)),
        activeDays: Math.min(sessions, Math.ceil(random() * 140)),
        longestStreakDays: Math.ceil(random() ** 1.8 * 34),
        weekendsWorked: Math.floor(random() * 80),
        avgPromptWords: random() * 50,
        acceptRate: random(),
        rejectRate: random() * 0.45,
        revertRate: random() * 0.4,
        avgDiffLines: random() * 85,
        filesPerChange: random() * 8 + 1,
        testRuns: Math.floor(random() * sessions * 2),
        plannedFirstRate: random(),
        longestAutoRunMin: random() * 24,
        interruptionsPerRun: random() * 2,
        subagentsSpawned: Math.floor(random() * sessions * 1.6),
        readsBeforeEdit: random() * 2.3,
        netLines: Math.round(sessions * (random() * 16 - 5)),
        topicSwitchesPerRun: random() * 2.5,
        phrases: {
          please: Math.floor(random() * sessions * 2),
          thanks: Math.floor(random() * sessions),
          sorry: Math.floor(random() * sessions),
          continue: Math.floor(random() * sessions),
          areYouSure: Math.floor(random() * sessions * 0.5),
          why: Math.floor(random() * sessions),
        },
        unavailable: baseline.unavailable.filter(
          (metric) => metric !== "sessions" && metric !== "conversations" && random() < 0.14,
        ),
      };
      const result = selectArchetype(metrics);
      expect(
        selectArchetype({ ...metrics, unavailable: [...metrics.unavailable].reverse() }),
      ).toEqual(result);
      expect(Object.keys(result.scores)).toHaveLength(ARCHETYPE_IDS.length);
      for (const score of Object.values(result.scores)) {
        expect(score).toBeGreaterThanOrEqual(0);
        expect(score).toBeLessThanOrEqual(1);
      }
      for (const { label, value } of result.card.stats) {
        expect(label.length).toBeLessThanOrEqual(22);
        expect(value.length).toBeLessThanOrEqual(8);
      }
      const id = result.card.archetype;
      selectionCounts.set(id, (selectionCounts.get(id) ?? 0) + 1);
    }

    expect(selectionCounts.size).toBeGreaterThanOrEqual(8);
    expect(
      Math.max(...selectionCounts.values()),
      JSON.stringify([...selectionCounts]),
    ).toBeLessThanOrEqual(50);
  });
});
