import type { ArchetypeId } from "../archetypes/types.js";
import type { CardOrientation } from "../design/tokens.js";

export const EXPORT_SPEC = {
  cssWidth: 340,
  cssHeight: 620,
  scale: 3,
  pixelWidth: 1020,
  pixelHeight: 1860,
  maxBytes: 600 * 1024,
} as const;

/** The horizontal card swaps the vertical card's width and height. */
export function exportSpec(orientation: CardOrientation = "vertical") {
  if (orientation === "vertical") return EXPORT_SPEC;
  const { cssWidth, cssHeight, pixelWidth, pixelHeight } = EXPORT_SPEC;
  return {
    ...EXPORT_SPEC,
    cssWidth: cssHeight,
    cssHeight: cssWidth,
    pixelWidth: pixelHeight,
    pixelHeight: pixelWidth,
  };
}

export function formatExportFilename(
  year: number,
  archetype: ArchetypeId,
  orientation: CardOrientation = "vertical",
): string {
  return `agent-wrapped-${year}-${archetype}${orientation === "horizontal" ? "-horizontal" : ""}.png`;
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
