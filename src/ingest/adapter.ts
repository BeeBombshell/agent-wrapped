import { createHmac } from "node:crypto";
import type { Agent, CaptureGap, IngestReport, NormalizedEvent, Provider } from "./types.js";

export interface ReadContext {
  year?: number;
  legacy?: boolean;
  salt: Buffer;
  report: IngestReport;
  diagnose: (message: string) => void;
}

export interface Adapter {
  agent: Agent;
  discover(): Promise<string[]>;
  read(paths: readonly string[], context: ReadContext): AsyncIterable<NormalizedEvent>;
  diagnose(): string;
}

export class IngestError extends Error {}

export function hashId(context: ReadContext, provider: Agent, nativeId: string): string {
  return createHmac("sha256", context.salt)
    .update(provider)
    .update("\0")
    .update(nativeId)
    .digest("hex");
}

export function timestamp(value: unknown, year?: number): number | undefined {
  const ts =
    typeof value === "string" ? Date.parse(value) : typeof value === "number" ? value : NaN;
  const date = new Date(ts);
  if (!Number.isFinite(date.getTime())) return;
  if (year === undefined || date.getFullYear() === year) return ts;
}

export function recordLoss(
  context: ReadContext,
  provider: Provider,
  gaps: Iterable<CaptureGap> = ["timing", "prompts", "tools"],
  units = 1,
): void {
  context.report.missing ??= {};
  const missing = context.report.missing;
  missing[provider] ??= {};
  const counts = missing[provider];
  for (const gap of gaps) counts[gap] = (counts[gap] ?? 0) + units;
}
