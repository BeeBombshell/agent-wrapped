import type { ArchetypeId } from "../archetypes/types.js";

// Light headline, light small text, dark accent. Small text needs 4.5:1.
export const SCREEN_ACCENTS = {
  "night-owl": ["#6a3fd9", "#6a3fd9", "#a88bff"],
  speedrunner: ["#d9560a", "#b84909", "#ff9a4d"],
  skeptic: ["#1a7f58", "#197b55", "#4fd8a0"],
  architect: ["#e0457f", "#be3b6c", "#ff8fbb"],
  surgeon: ["#12877b", "#107a6f", "#4fe0d0"],
  delegator: ["#4a5de8", "#4a5de8", "#9aa9ff"],
  streaker: ["#e03a1c", "#ca3419", "#ff7a5c"],
  diplomat: ["#1d8fd8", "#1772ad", "#7cc8ff"],
  detective: ["#8a5a3c", "#8a5a3c", "#d09a6e"],
  refactorer: ["#5f8a00", "#527700", "#c9ee5a"],
  "vibe-coder": ["#c42d8a", "#c22d89", "#ff9ccf"],
  "yak-shaver": ["#b07f00", "#8d6600", "#ffc633"],
  hatchling: ["#a87d00", "#8a6700", "#ffd84d"],
} as const satisfies Record<ArchetypeId, readonly [string, string, string]>;
