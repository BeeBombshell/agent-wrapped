import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ARCHETYPE_IDS, selectArchetype } from "../src/archetypes/index.js";
import {
  availableHalfWidth,
  CARD_DIMENSIONS,
  CARD_SHAPES,
  innerCornerRadius,
  LOCAL_FONT_ASSETS,
  TYPOGRAPHY,
  wordmarkOffset,
} from "../src/design/index.js";
import { EXPORT_SPEC, formatCardAltText, formatExportFilename } from "../src/export/index.js";
import { ALLOWLISTED_PHRASES, computeMetrics } from "../src/metrics/index.js";

describe("scaffold contracts and design invariants", () => {
  it("defines all 13 archetypes with matching card shapes", () => {
    expect(ARCHETYPE_IDS).toHaveLength(13);
    for (const id of ARCHETYPE_IDS) {
      expect(CARD_SHAPES[id]).toBeDefined();
      expect(CARD_SHAPES[id].usedBy).toBe(id);
    }
  });

  it("computes inner radii using max(outer - 16, 12)", () => {
    expect(innerCornerRadius(170)).toBe(154);
    expect(innerCornerRadius(24)).toBe(12);
    expect(innerCornerRadius(12)).toBe(12);
  });

  it("ensures wordmarkOffset gives required clearance on all circular and elliptical bottom shapes", () => {
    for (const shape of Object.values(CARD_SHAPES)) {
      const offset = wordmarkOffset(shape);
      const innerRxBl = innerCornerRadius(shape.outer[3]);
      const innerRxBr = innerCornerRadius(shape.outer[2]);
      const innerRyBl = innerCornerRadius(shape.outerVertical?.[3] ?? shape.outer[3]);
      const innerRyBr = innerCornerRadius(shape.outerVertical?.[2] ?? shape.outer[2]);
      expect(availableHalfWidth(innerRxBl, offset, innerRyBl)).toBeGreaterThanOrEqual(
        TYPOGRAPHY.wordmarkMinHalfWidthPx,
      );
      expect(availableHalfWidth(innerRxBr, offset, innerRyBr)).toBeGreaterThanOrEqual(
        TYPOGRAPHY.wordmarkMinHalfWidthPx,
      );
    }
  });

  it("keeps local Bowlby One and JetBrains Mono font assets on disk", () => {
    for (const font of LOCAL_FONT_ASSETS) {
      const fullPath = path.resolve(process.cwd(), font.relativePath);
      expect(existsSync(fullPath)).toBe(true);
    }
  });

  it("exposes allowlisted phrases and defaults empty metrics to hatchling", () => {
    expect(ALLOWLISTED_PHRASES).toEqual([
      "please",
      "thanks",
      "sorry",
      "continue",
      "areYouSure",
      "why",
    ]);
    const metrics = computeMetrics([], 2026);
    const result = selectArchetype(metrics);
    expect(result.card.archetype).toBe("hatchling");
    expect(result.card.stats).toHaveLength(4);
    expect(result.card.year).toBe(2026);
  });

  it("matches DESIGN.md export dimensions, filename, and alt text format", () => {
    expect(EXPORT_SPEC.cssWidth * EXPORT_SPEC.scale).toBe(EXPORT_SPEC.pixelWidth);
    expect(EXPORT_SPEC.cssHeight * EXPORT_SPEC.scale).toBe(EXPORT_SPEC.pixelHeight);
    expect(CARD_DIMENSIONS.panelWidth).toBe(308);
    expect(formatExportFilename(2026, "night-owl")).toBe("agent-wrapped-2026-night-owl.png");
    expect(
      formatCardAltText({
        archetypeName: "Night Owl",
        tagline: "FOR A LITTLE EXTRA SLEEP",
        stat1: { label: "PEAK HOUR", value: "2 AM" },
        stat2: { label: "HRS W/ AGENT", value: "612" },
      }),
    ).toBe("Night Owl card: FOR A LITTLE EXTRA SLEEP. PEAK HOUR 2 AM, HRS W/ AGENT 612.");
  });
});
