import { COPY_LIMITS } from "../design/tokens.js";

const VALUE_LIMIT = COPY_LIMITS.statValueMaxChars;
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const decimal = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const shortUnit: Readonly<Record<string, string>> = {
  " WORDS": "W",
  " LINES": "L",
  " DAYS": "D",
};

export function formatCount(value: number, suffix = "", prefix = "", oneDecimal = false): string {
  if (!Number.isFinite(value)) return "—";
  const normal = `${prefix}${(oneDecimal ? decimal : integer).format(value)}${suffix}`;
  if (normal.length <= VALUE_LIMIT) return normal;
  const unit = shortUnit[suffix] ?? suffix;
  const abbreviated = `${prefix}${compact.format(value)}${unit}`;
  if (abbreviated.length <= VALUE_LIMIT) return abbreviated;
  return `${value.toExponential(0)}${unit}`;
}

export function formatDuration(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) return "—";
  const rounded = Math.round(minutes);
  if (rounded === 0 && minutes > 0) return "<1M";
  const hours = Math.floor(rounded / 60);
  const remainder = rounded % 60;
  if (hours === 0) return formatCount(remainder, "M");
  const formatted = `${integer.format(hours)}H ${remainder}M`;
  return remainder && formatted.length <= VALUE_LIMIT ? formatted : formatCount(hours, "H");
}
