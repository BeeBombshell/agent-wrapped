import { createHmac } from "node:crypto";
import type { Agent, IngestReport, NormalizedEvent, Provider } from "./types.js";

export interface ReadContext {
  year?: number;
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

export function hashId(context: ReadContext, provider: Provider, nativeId: string): string {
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
