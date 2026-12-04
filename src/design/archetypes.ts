import type { ArchetypeId } from "../archetypes/types.js";

export interface ArchetypeDesign {
  name: string;
  nameSize: number;
  panel: string;
  body: string | readonly [string, string];
  checker: readonly [string, string];
  ink: string;
  tagline: string;
  arc?: boolean;
  arcPath?: string;
  dark?: boolean;
  wordmarkMargin: number;
}

export const ARCHETYPE_DESIGNS: Record<ArchetypeId, ArchetypeDesign> = {
  "night-owl": {
    name: "Night Owl",
    nameSize: 38,
    panel: "#dccffb",
    body: "#6a3fd9",
    checker: ["#2b1f6b", "#9b7bf2"],
    ink: "#1b1240",
    tagline: "FOR A LITTLE EXTRA SLEEP",
    arc: true,
    wordmarkMargin: 8,
  },
  speedrunner: {
    name: "Speedrunner",
    nameSize: 30,
    panel: "#ffe45c",
    body: "#ff7a1a",
    checker: ["#e63b2e", "#ff9a5c"],
    ink: "#2a1400",
    tagline: "GOTTA GO FAST",
    wordmarkMargin: 48,
  },
  skeptic: {
    name: "Skeptic",
    nameSize: 44,
    panel: "#a9d8ff",
    body: "#1f9a6b",
    checker: ["#1f9a6b", "#d7f2e3"],
    ink: "#0f2a3d",
    tagline: "TRUST BUT VERIFY",
    arc: true,
    wordmarkMargin: 12,
  },
  architect: {
    name: "Architect",
    nameSize: 40,
    panel: "#f4f0e8",
    body: "#ff6fa5",
    checker: ["#ff5b4d", "#f6a9d2"],
    ink: "#2a1020",
    tagline: "MEASURE TWICE, SHIP ONCE",
    wordmarkMargin: 60,
  },
  surgeon: {
    name: "Surgeon",
    nameSize: 44,
    panel: "#d9f7f3",
    body: "#1aa89a",
    checker: ["#1aa89a", "#bff0ea"],
    ink: "#06302c",
    tagline: "SMALL CUTS, BIG WINS",
    arc: true,
    wordmarkMargin: 34,
  },
  delegator: {
    name: "Delegator",
    nameSize: 38,
    panel: "#ffd9c2",
    body: "#4a5de8",
    checker: ["#4a5de8", "#c7cdfb"],
    ink: "#151a52",
    tagline: "I'LL BE IN A MEETING",
    wordmarkMargin: 8,
  },
  streaker: {
    name: "Streaker",
    nameSize: 42,
    panel: "#fff4e0",
    body: "#ff4d2e",
    checker: ["#ff4d2e", "#ffc233"],
    ink: "#3a0d00",
    tagline: "DON'T BREAK THE CHAIN",
    arc: true,
    arcPath: "M41 165 A99 135 0 0 1 239 165",
    wordmarkMargin: 42,
  },
  diplomat: {
    name: "Diplomat",
    nameSize: 42,
    panel: "#fff0d6",
    body: "#4fb3f6",
    checker: ["#4fb3f6", "#cfeaff"],
    ink: "#0d2a44",
    tagline: "MANNERS COST NOTHING",
    wordmarkMargin: 8,
  },
  detective: {
    name: "Detective",
    nameSize: 38,
    panel: "#f1e0c5",
    body: "#8a5a3c",
    checker: ["#8a5a3c", "#e8c9a0"],
    ink: "#2b1a0e",
    tagline: "FOLLOW THE STACK TRACE",
    wordmarkMargin: 34,
  },
  refactorer: {
    name: "Refactorer",
    nameSize: 34,
    panel: "#17301f",
    body: "#b8e03a",
    checker: ["#b8e03a", "#2f5a3a"],
    ink: "#eaffc2",
    tagline: "LESS CODE, MORE JOY",
    arc: true,
    dark: true,
    wordmarkMargin: 34,
  },
  "vibe-coder": {
    name: "Vibe Coder",
    nameSize: 34,
    panel: "#efe3ff",
    body: ["#ff7ab8", "#ffb84d"],
    checker: ["#7a5cff", "#ffd23f"],
    ink: "#24124d",
    tagline: "GOOD VIBES, GREEN BUILDS",
    wordmarkMargin: 44,
  },
  "yak-shaver": {
    name: "Yak Shaver",
    nameSize: 34,
    panel: "#ece8ff",
    body: "#e0a100",
    checker: ["#e0a100", "#fff0b3"],
    ink: "#2b2000",
    tagline: "WAIT, FIRST I NEED TO...",
    wordmarkMargin: 8,
  },
  hatchling: {
    name: "Hatchling",
    nameSize: 38,
    panel: "#fff7e8",
    body: "#ffd84d",
    checker: ["#ffd84d", "#fff0b3"],
    ink: "#3a2a00",
    tagline: "FRESH OUT OF THE SHELL",
    arc: true,
    wordmarkMargin: 8,
  },
};
