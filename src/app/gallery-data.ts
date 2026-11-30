import type { ArchetypeId, CardModel } from "../archetypes/types.js";

/** Design artboard values for checking layout independently of local history. */
const ARTBOARD_COPY: Record<ArchetypeId, { stats: CardModel["stats"]; ingredients: string }> = {
  "night-owl": {
    stats: [
      { label: "PEAK HOUR", value: "2 AM" },
      { label: "HRS W/ AGENT", value: "612" },
      { label: "LONGEST RUN", value: "9H 42M" },
      { label: "AFTER-MIDNIGHT COMMITS", value: "211" },
    ],
    ingredients: "Cold coffee, one last quick fix, 3 AM clarity and 14 tabs open since Tuesday.",
  },
  speedrunner: {
    stats: [
      { label: "AVG PROMPT", value: "6 WORDS" },
      { label: "ACCEPTED", value: "94%" },
      { label: '"CONTINUE" SAID', value: "207X" },
      { label: "FASTEST FIX", value: "47 SEC" },
    ],
    ingredients: 'Short prompts, zero hesitation, one cheeky "continue" and a deploy before lunch.',
  },
  skeptic: {
    stats: [
      { label: "DIFFS REJECTED", value: "38%" },
      { label: '"ARE YOU SURE?"', value: "142X" },
      { label: "BLIND MERGES", value: "0" },
      { label: 'TIMES ASKED "WHY?"', value: "96X" },
    ],
    ingredients:
      "Healthy doubt, line-by-line review, a suspicious number of diffs and earned trust issues.",
  },
  architect: {
    stats: [
      { label: "PLANNED FIRST", value: "81%" },
      { label: "AVG DIFF", value: "14 LINES" },
      { label: "TESTS RUN", value: "412" },
      { label: "FILES PER CHANGE", value: "AVG 3" },
    ],
    ingredients:
      "Plan mode, tidy diffs, a spec nobody asked for and tests written before the fun part.",
  },
  surgeon: {
    stats: [
      { label: "AVG DIFF", value: "9 LINES" },
      { label: "FILES PER CHANGE", value: "1.4" },
      { label: "DIFFS REVERTED", value: "2%" },
      { label: "TESTS BEFORE COMMIT", value: "97%" },
    ],
    ingredients:
      "Steady hands, a very small diff, zero collateral damage and one perfectly placed semicolon.",
  },
  delegator: {
    stats: [
      { label: "LONGEST AUTO RUN", value: "2H 14M" },
      { label: "TASKS HANDED OFF", value: "311" },
      { label: "INTERRUPTIONS PER RUN", value: "0.6" },
      { label: "SUBAGENTS SPAWNED", value: "58" },
    ],
    ingredients: "A clear brief, blind faith, one tilted-back chair and a very long progress bar.",
  },
  streaker: {
    stats: [
      { label: "LONGEST STREAK", value: "63 DAYS" },
      { label: "ACTIVE DAYS", value: "291" },
      { label: "WEEKENDS WORKED", value: "18" },
      { label: "DAYS OFF", value: "74" },
    ],
    ingredients: "Daily momentum, one unbroken chain and a calendar with suspiciously few gaps.",
  },
  diplomat: {
    stats: [
      { label: '"PLEASE" SAID', value: "318X" },
      { label: '"THANKS" SAID', value: "204X" },
      { label: "POLITE PROMPTS", value: "87%" },
      { label: '"SORRY" SAID', value: "12X" },
    ],
    ingredients:
      "Good manners, a kind word for the machine and exactly one apology after a bad prompt.",
  },
  detective: {
    stats: [
      { label: "FILES READ BEFORE EDIT", value: "6" },
      { label: "TEST RUNS", value: "903" },
      { label: "STACK TRACES SOLVED", value: "140" },
      { label: '"WHY?" ASKED', value: "96X" },
    ],
    ingredients: "Magnifying glass, logs at midnight and a hunch that it was DNS.",
  },
  refactorer: {
    stats: [
      { label: "NET LINES", value: "-12,480" },
      { label: "FILES DELETED", value: "212" },
      { label: "DUPLICATES MERGED", value: "64" },
      { label: "RENAMES", value: "311" },
    ],
    ingredients: "A broom, a delete key and the quiet satisfaction of a net-negative diff.",
  },
  "vibe-coder": {
    stats: [
      { label: "AVG PROMPT", value: "48 WORDS" },
      { label: "ACCEPTED", value: "91%" },
      { label: '"MAKE IT POP"', value: "33X" },
      { label: "VIBES CHECKED", value: "100%" },
    ],
    ingredients: "Big ideas, loose specs, pure momentum and a good feeling about it.",
  },
  "yak-shaver": {
    stats: [
      { label: "SIDE QUESTS", value: "412" },
      { label: "TOPIC SWITCHES PER RUN", value: "7" },
      { label: '"FIRST I NEED TO"', value: "58X" },
      { label: "TABS OPEN", value: "47" },
    ],
    ingredients: "One small task, seven rabbit holes and a freshly reorganized toolbox.",
  },
  hatchling: {
    stats: [
      { label: "SESSIONS", value: "6" },
      { label: "FIRST PROMPT", value: "DEC 2" },
      { label: "HRS W/ AGENT", value: "3" },
      { label: "MOOD", value: "CURIOUS" },
    ],
    ingredients: "Curiosity, a first prompt and plenty of room to grow.",
  },
};

export function galleryCard(archetype: ArchetypeId): CardModel {
  return { archetype, ...ARTBOARD_COPY[archetype], handle: "DEVNAME", year: 2026 };
}
