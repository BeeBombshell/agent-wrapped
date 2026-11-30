import type { MetricKey, Metrics } from "../metrics/types.js";
import type { ArchetypeId, CardModel, CardStat } from "./types.js";

interface StatDefinition {
  label: string;
  metric?: MetricKey;
  format: (metrics: Metrics) => string;
}

const VALUE_LIMIT = 8;
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const shortUnit: Readonly<Record<string, string>> = {
  " WORDS": "W",
  " LINES": "L",
  " DAYS": "D",
};

function count(value: number, suffix = "", prefix = "", oneDecimal = false): string {
  if (!Number.isFinite(value)) return "—";
  const normal = `${prefix}${(oneDecimal ? decimal : integer).format(value)}${suffix}`;
  if (normal.length <= VALUE_LIMIT) return normal;
  const unit = shortUnit[suffix] ?? suffix;
  const abbreviated = `${prefix}${compact.format(value)}${unit}`;
  if (abbreviated.length <= VALUE_LIMIT) return abbreviated;
  return `${value.toExponential(0)}${unit}`;
}

function duration(minutes: number): string {
  if (!Number.isFinite(minutes)) return "—";
  const rounded = Math.round(minutes);
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  if (hours === 0) return count(remainder, "M");
  const formatted = `${hours}H ${remainder}M`;
  return remainder && formatted.length <= VALUE_LIMIT ? formatted : count(hours, "H");
}

function stat<K extends MetricKey>(
  label: string,
  metric: K,
  format: (value: Metrics[K]) => string,
): StatDefinition {
  return { label, metric, format: (metrics) => format(metrics[metric]) };
}

const number = (value: number) => count(value);
const fraction = (value: number) => count(value, "", "", true);
const words = (value: number) => count(value, " WORDS");
const lines = (value: number) => count(value, " LINES");
const percent = (value: number) => count(value * 100, "%");

const sessions = stat("SESSIONS", "sessions", number);
const hours = stat("HRS W/ AGENT", "hours", number);
const run = stat("LONGEST RUN", "longestSessionMin", duration);
const activeDays = stat("ACTIVE DAYS", "activeDays", number);
const streak = stat("LONGEST STREAK", "longestStreakDays", (value) => count(value, " DAYS"));
const weekends = stat("WEEKENDS WORKED", "weekendsWorked", number);
const tests = stat("TEST RUNS", "testRuns", number);
const prompt = stat("AVG PROMPT", "avgPromptWords", words);
const accepted = stat("ACCEPTED", "acceptRate", percent);
const diff = stat("AVG DIFF", "avgDiffLines", lines);
const changed = stat("FILES PER CHANGE", "filesPerChange", fraction);
const editsReverted = stat("DIFFS REVERTED", "revertRate", percent);
const reads = stat("FILES READ BEFORE EDIT", "readsBeforeEdit", fraction);
const planned = stat("PLANNED FIRST", "plannedFirstRate", percent);
const lateCommits = stat("AFTER-MIDNIGHT COMMITS", "afterMidnightCommits", number);
const subagents = stat("SUBAGENTS SPAWNED", "subagentsSpawned", number);
const netLines = stat("NET LINES", "netLines", number);
const switches = stat("TOPIC SWITCHES PER RUN", "topicSwitchesPerRun", fraction);

function daysOff(metrics: Metrics): string {
  const { year, activeDays: active } = metrics;
  const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
  return count(Math.max(0, (leap ? 366 : 365) - active));
}

function phrase(label: string, key: keyof Metrics["phrases"]): StatDefinition {
  return stat(label, "phrases", (values) => count(values[key], "X"));
}

const continued = phrase('"CONTINUE" SAID', "continue");
const pleased = phrase('"PLEASE" SAID', "please");
const thanked = phrase('"THANKS" SAID', "thanks");
const sorry = phrase('"SORRY" SAID', "sorry");
const why = phrase('"WHY?" ASKED', "why");

interface CardCopy {
  primary: readonly StatDefinition[];
  fallback: readonly StatDefinition[];
  ingredients: string;
}

const COPY = {
  "night-owl": {
    primary: [
      stat("PEAK HOUR", "peakHour", (hour) => `${hour % 12 || 12} ${hour < 12 ? "AM" : "PM"}`),
      hours,
      run,
      lateCommits,
    ],
    fallback: [activeDays, streak, sessions],
    ingredients: "Cold coffee, one last quick fix, 3 AM clarity and 14 tabs open since Tuesday.",
  },
  speedrunner: {
    primary: [prompt, accepted, continued, run],
    fallback: [sessions, tests, activeDays],
    ingredients: 'Short prompts, zero hesitation, one cheeky "continue" and a deploy before lunch.',
  },
  skeptic: {
    primary: [
      stat("DIFFS REJECTED", "rejectRate", percent),
      phrase('"ARE YOU SURE?"', "areYouSure"),
      phrase('TIMES ASKED "WHY?"', "why"),
    ],
    fallback: [activeDays, sessions, reads, tests],
    ingredients:
      "Healthy doubt, line-by-line review, a suspicious number of diffs and earned trust issues.",
  },
  architect: {
    primary: [
      planned,
      diff,
      stat("TESTS RUN", "testRuns", number),
      stat("FILES PER CHANGE", "filesPerChange", (value) => count(value, "", "AVG ", true)),
    ],
    fallback: [reads, run, activeDays, sessions],
    ingredients:
      "Plan mode, tidy diffs, a spec nobody asked for and tests written before the fun part.",
  },
  surgeon: {
    primary: [diff, changed, editsReverted],
    fallback: [tests, reads, activeDays, sessions],
    ingredients:
      "Steady hands, a very small diff, zero collateral damage and one perfectly placed semicolon.",
  },
  delegator: {
    primary: [
      stat("LONGEST AUTO RUN", "longestAutoRunMin", duration),
      stat("INTERRUPTIONS PER RUN", "interruptionsPerRun", fraction),
      subagents,
    ],
    fallback: [sessions, hours, run],
    ingredients: "A clear brief, blind faith, one tilted-back chair and a very long progress bar.",
  },
  streaker: {
    primary: [
      streak,
      activeDays,
      weekends,
      { label: "DAYS OFF", metric: "activeDays", format: daysOff },
    ],
    fallback: [sessions, hours, run],
    ingredients: "Daily momentum, one unbroken chain and a calendar with suspiciously few gaps.",
  },
  diplomat: {
    primary: [pleased, thanked, sorry],
    fallback: [prompt, continued, activeDays, sessions],
    ingredients:
      "Good manners, a kind word for the machine and exactly one apology after a bad prompt.",
  },
  detective: {
    primary: [reads, tests, why],
    fallback: [run, sessions, activeDays],
    ingredients: "Magnifying glass, logs at midnight and a hunch that it was DNS.",
  },
  refactorer: {
    primary: [netLines],
    fallback: [diff, changed, tests, reads, sessions],
    ingredients: "A broom, a delete key and the quiet satisfaction of a net-negative diff.",
  },
  "vibe-coder": {
    primary: [prompt, accepted],
    fallback: [continued, pleased, run, activeDays, sessions],
    ingredients: "Big ideas, loose specs, pure momentum and a good feeling about it.",
  },
  "yak-shaver": {
    primary: [switches],
    fallback: [tests, reads, continued, run, sessions],
    ingredients: "One small task, seven rabbit holes and a freshly reorganized toolbox.",
  },
  hatchling: {
    primary: [sessions, activeDays, hours, { label: "MOOD", format: () => "CURIOUS" }],
    fallback: [run, tests, prompt],
    ingredients: "Curiosity, a first prompt and plenty of room to grow.",
  },
} satisfies Record<ArchetypeId, CardCopy>;

export function buildCard(
  archetype: ArchetypeId,
  metrics: Metrics,
  unavailable: ReadonlySet<MetricKey>,
  handle?: string,
): CardModel {
  const { primary, fallback, ingredients } = COPY[archetype];
  const definitions: readonly StatDefinition[] = [...primary, ...fallback];
  const available = definitions.filter(({ metric }) => !metric || !unavailable.has(metric));
  const missing = definitions.filter(({ metric }) => metric && unavailable.has(metric));
  const selected = [...available, ...missing].slice(0, 4);
  if (archetype === "hatchling") {
    // The mood row stays last when coverage changes the numeric rows above it.
    selected.sort((a, b) => Number(a.metric === undefined) - Number(b.metric === undefined));
  }
  const stats = selected.map(
    ({ label, metric, format }): CardStat => ({
      label,
      value: metric && unavailable.has(metric) ? "—" : format(metrics),
    }),
  ) as CardModel["stats"];

  return {
    archetype,
    ...(handle !== undefined ? { handle } : {}),
    stats,
    ingredients,
    year: metrics.year,
  };
}
