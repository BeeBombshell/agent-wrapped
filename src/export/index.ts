import type { ArchetypeId } from "../archetypes/types.js";

export const EXPORT_SPEC = {
  cssWidth: 340,
  cssHeight: 620,
  scale: 3,
  pixelWidth: 1020,
  pixelHeight: 1860,
  maxBytes: 600 * 1024,
} as const;

export function formatExportFilename(year: number, archetype: ArchetypeId): string {
  return `agent-wrapped-${year}-${archetype}.png`;
}

export function formatCardAltText(params: {
  archetypeName: string;
  tagline: string;
  stat1: { label: string; value: string };
  stat2: { label: string; value: string };
}): string {
  const { archetypeName, tagline, stat1, stat2 } = params;
  return `${archetypeName} card: ${tagline}. ${stat1.label} ${stat1.value}, ${stat2.label} ${stat2.value}.`;
}
