import { expect, it } from "vitest";
import { buildCard } from "../src/archetypes/copy.js";
import { formatCount, formatDuration } from "../src/archetypes/format.js";
import { createEmptyMetrics } from "../src/metrics/index.js";

it("formats counts and durations in fixed English notation within eight characters", () => {
  expect({
    count: formatCount(12345),
    negative: formatCount(-12480),
    repeatedPhrase: formatCount(12345, "X"),
    unit: formatCount(12, " WORDS"),
    compactUnit: formatCount(12345, " WORDS"),
    average: formatCount(2.25, "", "AVG ", true),
    enormous: formatCount(-Number.MAX_VALUE, " LINES"),
    unavailable: formatCount(Infinity),
    seconds: formatDuration(0.25),
    minutes: formatDuration(47),
    hoursAndMinutes: formatDuration(582),
    roundsOverHour: formatDuration(59.9),
    longDuration: formatDuration(1234 * 60 + 35),
  }).toMatchInlineSnapshot(`
    {
      "average": "AVG 2.3",
      "compactUnit": "12.3KW",
      "count": "12,345",
      "enormous": "-2e+308L",
      "hoursAndMinutes": "9H 42M",
      "longDuration": "1,234H",
      "minutes": "47M",
      "negative": "-12,480",
      "repeatedPhrase": "12,345X",
      "roundsOverHour": "1H",
      "seconds": "<1M",
      "unavailable": "—",
      "unit": "12 WORDS",
    }
  `);
});

it("prefers covered activity over zero counts and preserves midnight as a peak hour", () => {
  const metrics = {
    ...createEmptyMetrics(2026),
    hours: 12,
    longestSessionMin: 47,
    activeDays: 7,
    sessions: 11,
  };
  const model = buildCard("night-owl", metrics, new Set(), " @abcdefghijklmnopqrst-more ");
  expect(model.handle).toBe("abcdefghijklmnopqrst");
  expect(model.stats).toEqual([
    { label: "PEAK HOUR", value: "12 AM" },
    { label: "HRS W/ AGENT", value: "12" },
    { label: "LONGEST RUN", value: "47M" },
    { label: "ACTIVE DAYS", value: "7" },
  ]);
});

it("uses dashes for missing data and keeps Hatchling mood with empty history", () => {
  const metrics = createEmptyMetrics(2026);
  const model = buildCard("hatchling", metrics, new Set(metrics.unavailable), "  @  ");
  expect(model.handle).toBeUndefined();
  expect(model.stats).toEqual([
    { label: "SESSIONS", value: "—" },
    { label: "ACTIVE DAYS", value: "—" },
    { label: "HRS W/ AGENT", value: "—" },
    { label: "MOOD", value: "CURIOUS" },
  ]);
});
