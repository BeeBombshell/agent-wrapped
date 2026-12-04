import type { MetricKey, Metrics } from "../metrics/types.js";
import { HATCHLING_SESSION_LIMIT } from "./config.js";
import type { ArchetypeId } from "./types.js";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const count = (value: number) => number.format(value);
const percent = (value: number) => `${count(value * 100)}%`;
const span = (value: number) => `${value > 0 && value < 0.1 ? "<0.1" : count(value)} min`;
const quantity = (value: number, singular: string, plural = `${singular}s`) =>
  `${count(value)} ${value === 1 ? singular : plural}`;

type Summary = readonly [readonly MetricKey[], (metrics: Metrics) => string];

const summaries = {
  "night-owl": [
    ["peakHour", "longestSessionMin"],
    (m) =>
      `You hit your stride at ${m.peakHour % 12 || 12} ${m.peakHour < 12 ? "AM" : "PM"}, with a longest run of ${span(m.longestSessionMin)}.`,
  ],
  speedrunner: [
    ["avgPromptWords", "longestSessionMin"],
    (m) =>
      `${quantity(m.avgPromptWords, "word")} per prompt on average, with a longest run of ${span(m.longestSessionMin)}. Straight to it.`,
  ],
  skeptic: [
    ["rejectRate", "phrases"],
    (m) =>
      `You rejected ${percent(m.rejectRate)} of proposed diffs and asked “why?” ${quantity(m.phrases.why, "time")}.`,
  ],
  architect: [
    ["plannedFirstRate", "testRuns"],
    (m) =>
      `You planned first in ${percent(m.plannedFirstRate)} of observed sessions and logged ${quantity(m.testRuns, "test run")}.`,
  ],
  surgeon: [
    ["avgDiffLines", "filesPerChange"],
    (m) =>
      `${quantity(m.avgDiffLines, "line")} and ${quantity(m.filesPerChange, "file")} per measured change, on average. Steady hands.`,
  ],
  delegator: [
    ["longestAutoRunMin", "subagentsSpawned"],
    (m) =>
      `You handed off to ${quantity(m.subagentsSpawned, "subagent")}, with a longest tool run of ${span(m.longestAutoRunMin)}.`,
  ],
  streaker: [
    ["longestStreakDays", "activeDays"],
    (m) =>
      `${quantity(m.activeDays, "active day")}, with ${quantity(m.longestStreakDays, "day")} in a row. There’s a rhythm to it.`,
  ],
  diplomat: [
    ["phrases"],
    (m) =>
      `You said “please” ${quantity(m.phrases.please, "time")} and “thanks” ${quantity(m.phrases.thanks, "time")}. Always a kind word.`,
  ],
  detective: [
    ["readsBeforeEdit", "testRuns"],
    (m) =>
      `${quantity(m.readsBeforeEdit, "read")} before each edit on average, plus ${quantity(m.testRuns, "test run")}. Following the clues.`,
  ],
  refactorer: [
    ["netLines", "avgDiffLines"],
    (m) =>
      `A net change of ${quantity(m.netLines, "line")}, averaging ${quantity(m.avgDiffLines, "line")} per measured diff.`,
  ],
  "vibe-coder": [
    ["avgPromptWords", "acceptRate"],
    (m) =>
      `An average of ${quantity(m.avgPromptWords, "word")} per prompt and ${percent(m.acceptRate)} of observed diffs accepted. You kept things moving.`,
  ],
  "yak-shaver": [
    ["topicSwitchesPerRun", "testRuns"],
    (m) =>
      `${quantity(m.topicSwitchesPerRun, "topic switch", "topic switches")} per run on average and ${quantity(m.testRuns, "test run")}. There’s always another little thing.`,
  ],
  hatchling: [
    ["sessions", "activeDays"],
    (m) =>
      `${quantity(m.sessions, "session")} across ${quantity(m.activeDays, "day")}. Every good idea starts somewhere.`,
  ],
} satisfies Record<ArchetypeId, Summary>;

const fallback: Record<ArchetypeId, string> = {
  "night-owl": "One last quick fix has a way of turning into two.",
  speedrunner: "You got straight to it.",
  skeptic: "A little healthy doubt goes a long way.",
  architect: "You like to start with a plan.",
  surgeon: "You make the little details count.",
  delegator: "You know when to hand things off.",
  streaker: "You found a rhythm.",
  diplomat: "Good manners go a long way.",
  detective: "You like to follow a clue.",
  refactorer: "You make room for what matters.",
  "vibe-coder": "You kept things moving.",
  "yak-shaver": "There’s always another little thing.",
  hatchling: "Every good idea starts somewhere.",
};

export function summarizeArchetype(archetype: ArchetypeId, metrics: Metrics): string {
  if (!metrics.sessions) return `No approved history found for ${metrics.year}.`;
  if (archetype === "hatchling" && metrics.sessions >= HATCHLING_SESSION_LIMIT) {
    return "Your history had too little evidence to pick a more specific archetype.";
  }
  const [required, format] = summaries[archetype];
  if (required.every((metric) => !metrics.unavailable.includes(metric))) return format(metrics);
  return `${quantity(metrics.sessions, "session")} across ${quantity(metrics.activeDays, "day")}. ${fallback[archetype]}`;
}
