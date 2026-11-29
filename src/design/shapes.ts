import type { ArchetypeId } from "../archetypes/types.js";
import { CARD_DIMENSIONS, TYPOGRAPHY } from "./tokens.js";

/** [top-left, top-right, bottom-right, bottom-left] in px */
export type CornerRadii = readonly [number, number, number, number];

export interface CardShape {
  id: string;
  name: string;
  usedBy: ArchetypeId;
  outer: CornerRadii;
  /** Optional vertical radii for elliptical shapes (CSS slash syntax). */
  outerVertical?: CornerRadii;
}

export const CARD_SHAPES: Record<ArchetypeId, CardShape> = {
  "night-owl": {
    id: "arch",
    name: "Arch",
    usedBy: "night-owl",
    outer: [170, 170, 24, 24],
  },
  speedrunner: {
    id: "inverted-arch",
    name: "Inverted arch",
    usedBy: "speedrunner",
    outer: [26, 26, 170, 170],
  },
  skeptic: {
    id: "bell",
    name: "Bell",
    usedBy: "skeptic",
    outer: [170, 170, 40, 40],
  },
  architect: {
    id: "leaf",
    name: "Leaf",
    usedBy: "architect",
    outer: [190, 26, 190, 26],
  },
  surgeon: {
    id: "capsule",
    name: "Capsule",
    usedBy: "surgeon",
    outer: [170, 170, 170, 170],
  },
  delegator: {
    id: "corner-tab",
    name: "Corner tab",
    usedBy: "delegator",
    outer: [170, 28, 28, 28],
  },
  streaker: {
    id: "egg",
    name: "Egg",
    usedBy: "streaker",
    outer: [170, 170, 170, 170],
    outerVertical: [300, 300, 200, 200],
  },
  diplomat: {
    id: "soft-square",
    name: "Soft square",
    usedBy: "diplomat",
    outer: [60, 60, 60, 60],
  },
  detective: {
    id: "mirror-leaf",
    name: "Mirror leaf",
    usedBy: "detective",
    outer: [26, 170, 26, 170],
  },
  refactorer: {
    id: "three-corner",
    name: "Three-corner",
    usedBy: "refactorer",
    outer: [170, 170, 170, 28],
  },
  "vibe-coder": {
    id: "blob",
    name: "Blob",
    usedBy: "vibe-coder",
    outer: [220, 120, 200, 140],
    outerVertical: [160, 220, 180, 200],
  },
  "yak-shaver": {
    id: "dome",
    name: "Dome",
    usedBy: "yak-shaver",
    outer: [120, 120, 28, 28],
  },
  hatchling: {
    id: "chick",
    name: "Chick",
    usedBy: "hatchling",
    outer: [170, 170, 100, 100],
  },
};

export function innerCornerRadius(outerCorner: number): number {
  return Math.max(outerCorner - CARD_DIMENSIONS.borderThickness, 12);
}

export function innerRadii(radii: CornerRadii): CornerRadii {
  return [
    innerCornerRadius(radii[0]),
    innerCornerRadius(radii[1]),
    innerCornerRadius(radii[2]),
    innerCornerRadius(radii[3]),
  ];
}

export function formatBorderRadius(radii: CornerRadii, vertical?: CornerRadii): string {
  const h = radii.map((r) => `${r}px`).join(" ");
  if (!vertical) return h;
  const v = vertical.map((r) => `${r}px`).join(" ");
  return `${h} / ${v}`;
}

/**
 * Computes available half-width at offset `d` px from panel bottom
 * against an inner bottom corner radius `(rx, ry)` (DESIGN.md section 2,
 * generalized to elliptical corners).
 */
export function availableHalfWidth(
  innerBottomRadiusX: number,
  offsetFromBottomPx: number,
  innerBottomRadiusY = innerBottomRadiusX,
): number {
  const halfPanel = CARD_DIMENSIONS.panelWidth / 2;
  if (
    offsetFromBottomPx >= innerBottomRadiusY ||
    innerBottomRadiusX <= 0 ||
    innerBottomRadiusY <= 0
  ) {
    return halfPanel;
  }
  const dyRatio = (innerBottomRadiusY - offsetFromBottomPx) / innerBottomRadiusY;
  const inset = innerBottomRadiusX * (1 - Math.sqrt(1 - dyRatio ** 2));
  return halfPanel - inset;
}

/**
 * Computes minimum bottom offset (px) needed for the centered WRAPPED wordmark
 * to clear both bottom corners of a card shape.
 */
export function wordmarkOffset(shape: CardShape): number {
  const innerX = innerRadii(shape.outer);
  const innerY = shape.outerVertical ? innerRadii(shape.outerVertical) : innerX;
  const maxBottomY = Math.max(innerY[2], innerY[3]);
  const bothCornersLarge = innerX[2] >= 80 && innerX[3] >= 80;
  const baseline = bothCornersLarge ? 48 : Math.max(innerX[2], innerX[3]) >= 80 ? 60 : 8;

  for (let d = baseline; d <= maxBottomY; d += 1) {
    const leftClear = availableHalfWidth(innerX[3], d, innerY[3]);
    const rightClear = availableHalfWidth(innerX[2], d, innerY[2]);
    if (Math.min(leftClear, rightClear) >= TYPOGRAPHY.wordmarkMinHalfWidthPx) {
      return d;
    }
  }
  return baseline;
}
