import { execFileSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  ARCHETYPE_IDS,
  type ArchetypeId,
  compareCandidates,
  selectArchetype,
} from "../src/archetypes/index.js";
import { streamSessionEvents } from "../src/ingest/index.js";
import { prompt } from "../src/ingest/records.js";
import type { NormalizedEvent } from "../src/ingest/types.js";
import {
  computeMetrics,
  computeStreamingMetrics,
  createEmptyMetrics,
} from "../src/metrics/index.js";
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
  function promptHistory(text: string, hour = 14): NormalizedEvent[] {
    const activity = prompt([text]);
    if (!activity) throw new Error("Expected a prompt");
    return Array.from({ length: 12 }, (_, i) => ({
      provider: "claude",
      ts: new Date(2026, 0, 2 + i * 2, hour).getTime(),
      sessionId: String(i),
      ...activity,
    }));
  }

  it("keeps Night Owl stable when optional tool records disappear", () => {
    const history = promptHistory("Review this", 2);
    const complete = computeMetrics(
      history.flatMap((event): NormalizedEvent[] => [
        event,
        { ...event, kind: "commit", ts: event.ts + 10 * 60_000 },
      ]),
      2026,
    );
    const incomplete = computeMetrics(
      history.map((event) => ({
        ...event,
        captureGaps: ["tools"] as const,
      })),
      2026,
    );
    for (const metrics of [complete, incomplete]) {
      expect(selectArchetype(metrics)).toMatchObject({
        card: { archetype: "night-owl" },
        scores: { "night-owl": 1 },
      });
    }
    const oneNight = history.map((event) => ({ ...event, ts: new Date(2026, 0, 2, 2).getTime() }));
    expect(selectArchetype(computeMetrics(oneNight, 2026)).scores["night-owl"]).toBe(0);
  });

  it.each([
    [
      "diplomat",
      "Please help, thanks",
      "Please please please help, thanks",
      "Por favor ayuda, gracias",
    ],
    ["skeptic", "Are you sure?", "Are you sure? Are you sure?", "¿Estás seguro?"],
  ] as const)("keeps %s stable across repetition and Spanish wording", (id, ...texts) => {
    for (const text of texts) {
      const result = selectArchetype(computeMetrics(promptHistory(text), 2026));
      expect(result.card.archetype).toBe(id);
      expect(result.scores[id]).toBe(1);
    }
  });

  it("recognizes equivalent topic changes in later English and Spanish prompts", () => {
    for (const text of [
      "Switching gears, check the build",
      "Cambiando de tema, revisa la compilación",
    ]) {
      const followup = prompt([text]);
      if (!followup) throw new Error("Expected a follow-up prompt");
      const events = promptHistory("Review this").flatMap((event) => [
        event,
        { ...event, ...followup, ts: event.ts + 60_000 },
      ]);
      const result = selectArchetype(computeMetrics(events, 2026));
      expect(result.card.archetype).toBe("yak-shaver");
    }
  });

  it("breaks tied scores by session share, then sample size, and reports unresolved ties", () => {
    const result = selectArchetype(computeMetrics(promptHistory("Please check, thanks", 2), 2026));
    const [a, b] = result.ranking;
    if (!a || !b) throw new Error("Expected two ranked candidates");
    expect(result.closeMatch).toBe(b.id);
    expect([b, a].sort(compareCandidates)).toEqual([a, b]);
    const more = { ...b, observedSessions: 20, supportingSessions: 20 };
    expect(compareCandidates(more, a)).toBeLessThan(0);
    expect(compareCandidates({ ...more, supportingSessions: 19 }, a)).toBeGreaterThan(0);
  });

  it("preserves measured edit scores when histories without diff support are added", () => {
    const edits = Array.from(
      { length: 12 },
      (_, index): NormalizedEvent => ({
        provider: "codex",
        sessionId: String(index),
        ts: new Date(2026, 0, 2 + index * 2, 14).getTime(),
        kind: "edit",
        meta: { linesAdded: 1, linesRemoved: 3, files: 1 },
      }),
    );
    const claude = edits.map(
      ({ ts, sessionId }): NormalizedEvent => ({ ts, sessionId, provider: "claude", kind: "edit" }),
    );
    const codexOnly = selectArchetype(computeMetrics(edits, 2026));
    const mixed = computeMetrics([...edits, ...claude], 2026);
    expect(mixed.coverage.netLines).toEqual({ claude: 0, codex: 1 });
    expect(mixed.scoringSamples).toMatchObject({ measuredEdits: 12, netRemovingEdits: 12 });
    expect(codexOnly.scores.refactorer).toBe(0.5);
    expect(selectArchetype(mixed).scores).toMatchObject({
      refactorer: codexOnly.scores.refactorer,
      surgeon: codexOnly.scores.surgeon,
    });
    expect(computeMetrics(claude, 2026).unavailable).toContain("netLines");
    const partialCodex = claude.map(
      (event): NormalizedEvent => ({
        ...event,
        provider: "codex",
        sessionId: `unmeasured-${event.sessionId}`,
      }),
    );
    expect(computeMetrics([...edits, ...partialCodex], 2026).unavailable).toContain("netLines");
    const isolatedRemoval = edits.map((event, index) => ({
      ...event,
      meta: { files: 1, linesAdded: 1, linesRemoved: index === 0 ? 10_000 : 1 },
    }));
    expect(selectArchetype(computeMetrics(isolatedRemoval, 2026)).scores.refactorer).toBe(0);
  });

  it.each(["surgeon", "refactorer"] as const)(
    "classifies equivalent Codex and Claude edit histories as %s",
    async (intended) => {
      const root = await mkdtemp(join(tmpdir(), "agent-wrapped-claude-edits-"));
      try {
        execFileSync(process.execPath, ["--import", "tsx", "fixtures/generate.ts", "--out", root]);
        const claude = join(root, "claude.jsonl");
        const rows = Array.from({ length: 12 }, (_, i) => {
          let ordinal = 0;
          const row = (role: "user" | "assistant", content: unknown, minute: number) => ({
            type: role,
            sessionId: `claude-${i}`,
            uuid: `row-${i}-${ordinal++}`,
            timestamp: new Date(2026, 0, 2 + i * 2, 14, minute).toISOString(),
            message: { role, content },
          });
          const edit = (id: string) => ({
            type: "tool_use",
            id,
            name: "Edit",
            input: {
              file_path: "PRIVATE_EDIT_PATH",
              old_string: Array.from(
                { length: intended === "surgeon" ? 1 : 16 },
                () => "PRIVATE_OLD_LINE",
              ).join("\n"),
              new_string: "PRIVATE_NEW_LINE",
            },
          });
          const successful = Array.from({ length: intended === "surgeon" ? 1 : 3 }, (_, j) =>
            edit(`edit-${j}`),
          );
          return [
            row("user", "Update the existing test fixture", 0),
            row("assistant", [...successful, edit("failed")], 1),
            row(
              "user",
              [
                ...successful.map(({ id }) => ({
                  type: "tool_result",
                  tool_use_id: id,
                  content: "ok",
                })),
                { type: "tool_result", tool_use_id: "failed", is_error: true },
              ],
              2,
            ),
            row("assistant", [{ type: "text", text: "Done" }], 8),
          ];
        }).flat();
        await writeFile(claude, rows.map((row) => JSON.stringify(row)).join("\n"));
        for (const sources of [
          [{ agent: "codex", path: join(root, intended) }],
          [{ agent: "claude", path: claude }],
          [
            { agent: "codex", path: join(root, intended) },
            { agent: "claude", path: claude },
          ],
        ] as const) {
          const metrics = await computeStreamingMetrics(
            streamSessionEvents({
              approvedAgents: sources.map(({ agent }) => agent),
              sources: [...sources],
              year: 2026,
            }),
            2026,
          );
          expect(metrics.scoringSamples?.measuredEdits).toBe(
            sources.length * (intended === "surgeon" ? 12 : 36),
          );
          expect(selectArchetype(metrics).card.archetype).toBe(intended);
          expect(JSON.stringify(metrics)).not.toContain("PRIVATE_");
        }
      } finally {
        await rm(root, { recursive: true, force: true });
      }
    },
  );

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
        lateDayRate: 1,
        hours: 612,
        longestSessionMin: 582,
        afterMidnightCommits: 211,
        activeDays: 24,
      },
      ["sessions", "lateDayRate", "peakHour", "hours", "longestSessionMin", "activeDays"],
    );

    expect(selectArchetype(metrics, "OWL")).toMatchObject({
      scores: { "night-owl": 1 },
      explain: ["lateDayRate contributed to the night-owl score."],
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
    expect(selectArchetype(metrics).scores["night-owl"]).toBe(1);
  });

  it("uses the higher score for near ties and requires planning evidence", () => {
    const available = [
      "sessions",
      "lateDayRate",
      "plannedFirstRate",
      "testRuns",
    ] satisfies MetricKey[];
    const score = (architect: number) =>
      selectArchetype(
        metricsWith(
          { lateDayRate: 0.625, activeDays: 12, plannedFirstRate: 0.15 + (architect * 0.7) / 0.85 },
          available,
        ),
      );

    expect(score(0.74).card.archetype).toBe("night-owl");
    expect(score(0.76).card.archetype).toBe("architect");
    const testsOnly = selectArchetype(metricsWith({ testRuns: 30 }, ["sessions", "testRuns"]));
    expect(testsOnly.card.archetype).toBe("hatchling");
    expect(testsOnly.scores.architect).toBe(0);
    expect(
      selectArchetype({
        ...metricsWith({ lateDayRate: 1, activeDays: 10 }, ["lateDayRate"]),
        sessions: 9,
      }).card.archetype,
    ).toBe("hatchling");
    expect(
      selectArchetype({
        ...metricsWith({ lateDayRate: 1, activeDays: 10 }, ["lateDayRate"]),
        sessions: 10,
      }).card.archetype,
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

  it("keeps repeated short chats without tool activity out of Speedrunner", () => {
    const events = Array.from({ length: 12 }, (_, index): NormalizedEvent[] => {
      const ts = new Date(2026, 0, 2 + index * 2, 14).getTime();
      const session = { provider: "claude", sessionId: String(index) } as const;
      return [
        { ...session, ts, kind: "prompt", meta: { words: 2 } },
        { ...session, ts: ts + 60_000, kind: "activity" },
      ];
    }).flat();
    const metrics = computeMetrics(events, 2026);
    expect(metrics.shortProductiveSessionRate).toBe(0);
    expect(selectArchetype(metrics).scores.speedrunner).toBe(0);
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
      const shortProductiveSessionRate = random() ** 3;
      const measuredEdits = Math.round(sessions * random());
      const peakHour = Math.floor(random() * 24);
      const metrics: Metrics = {
        ...baseline,
        sessions,
        hours: random() * 10_000,
        longestSessionMin: random() * 180,
        peakHour,
        lateDayRate: peakHour < 5 ? 0.8 : 0.1,
        courtesyPromptRate: random() ** 3,
        verificationPromptRate: random() ** 3,
        afterMidnightCommits: Math.floor(sessions * random() * (peakHour < 6 ? 0.45 : 0.1)),
        activeDays: Math.min(sessions, Math.ceil(random() * 140)),
        longestStreakDays: Math.ceil(random() ** 1.8 * 34),
        weekendsWorked: Math.floor(random() * 80),
        avgPromptWords: random() * 50,
        shortProductiveSessionRate,
        scoringSamples: {
          shortProductiveSessions: Math.floor(sessions * shortProductiveSessionRate),
          measuredEdits,
          netRemovingEdits: Math.floor(measuredEdits * random()),
          boundedNetRemoval: Math.round(measuredEdits * (random() - 0.5) * 8),
          codexToolSessions: sessions,
        },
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
          (metric) =>
            ["acceptRate", "rejectRate", "revertRate"].includes(metric) ||
            (metric !== "sessions" && metric !== "conversations" && random() < 0.14),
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

    const frequencies = [...selectionCounts.values()].sort((a, b) => b - a);
    const topThree = frequencies.slice(0, 3).reduce((total, count) => total + count, 0);
    expect(selectionCounts.size).toBeGreaterThanOrEqual(12);
    expect(topThree, JSON.stringify([...selectionCounts])).toBeLessThanOrEqual(90);
  });
});
