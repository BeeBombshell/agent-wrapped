export const CARD_DIMENSIONS = {
  width: 340,
  height: 620,
  borderThickness: 16,
  panelWidth: 308,
  panelPadding: "18px 18px 16px",
  panelBottomPadding: 16,
  checkerTilePx: 34,
  gridTilePx: 22,
} as const;

export type CardOrientation = "vertical" | "horizontal";

/**
 * The horizontal card has two upright columns: the tagline, mascot, and name on the
 * left, and the stats, ingredients, and wordmark on the right.
 */
export const HORIZONTAL_LAYOUT = {
  width: CARD_DIMENSIONS.height,
  height: CARD_DIMENSIONS.width,
  radiusScale: 0.5,
  // Both columns sit this far inside the panel and are this wide.
  columnInset: 22,
  columnWidth: 260,
  mascotWidth: 245,
  mascotHeight: 189,
  // The site line sits at least this far above the panel edge.
  footerBottom: 12,
} as const;

export const TYPOGRAPHY = {
  displayFont: "'Bowlby One', sans-serif",
  monoFont: "'JetBrains Mono', monospace",
  wordmarkSizePx: 34,
  // The display font’s text bounds extend below its 34px CSS line box.
  wordmarkDescenderAllowancePx: 9,
  wordmarkMinHalfWidthPx: 112, // 100 + 12 clearance margin per DESIGN.md
  siteLineHeightPx: 19,
  siteMinHalfWidthPx: 109, // 24 characters in 14px JetBrains Mono plus an 8px margin
} as const;

export const COPY_LIMITS = {
  taglineMaxChars: 28,
  ingredientsMaxChars: 90,
  statLabelMaxChars: 22,
  statValueMaxChars: 8,
  handleMaxChars: 20,
} as const;

export const GRID_OVERLAY = {
  lightPanel:
    "linear-gradient(rgba(0,0,0,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.08) 1px, transparent 1px)",
  darkPanel:
    "linear-gradient(rgba(255,255,255,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.08) 1px, transparent 1px)",
} as const;
