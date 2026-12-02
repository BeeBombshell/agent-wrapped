import { randomBytes } from "node:crypto";
import type { Adapter, ReadContext } from "./adapter.js";
import { antigravityAdapter } from "./adapters/antigravity.js";
import { copilotAdapter } from "./adapters/copilot.js";
import { cursorAdapter } from "./adapters/cursor.js";
import { jsonlAdapter, readJsonl } from "./adapters/jsonl.js";
import { opencodeAdapter } from "./adapters/opencode.js";
import type {
  Agent,
  IngestOptions,
  IngestReport,
  IngestResult,
  LogSource,
  NormalizedEvent,
} from "./types.js";

export type {
  Agent,
  EventKind,
  EventMeta,
  IngestOptions,
  IngestReport,
  IngestResult,
  LogSource,
  NormalizedEvent,
  Provider,
  Surface,
} from "./types.js";
export { AGENTS, isAgent } from "./types.js";

const adapters: readonly Adapter[] = [
  jsonlAdapter("codex"),
  jsonlAdapter("claude"),
  cursorAdapter,
  antigravityAdapter,
  opencodeAdapter,
  copilotAdapter,
];

export function describeAgent(agent: Agent): string {
  return adapters.find((adapter) => adapter.agent === agent)?.diagnose() ?? agent;
}

export async function discoverSources(
  agents?: readonly Agent[],
  diagnose?: IngestOptions["onDiagnostic"],
): Promise<LogSource[]> {
  const detected = await Promise.all(
    adapters
      .filter(({ agent }) => !agents || agents.includes(agent))
      .map(async (adapter) => {
        try {
          return (await adapter.discover()).map((path) => ({ agent: adapter.agent, path }));
        } catch {
          diagnose?.(`${adapter.agent}: history could not be detected.`);
          return [];
        }
      }),
  );
  return detected.flat();
}

export function streamSessionEvents(
  options: IngestOptions = {},
  report: IngestReport = { filesScanned: 0, linesSkipped: 0 },
): AsyncGenerator<NormalizedEvent> & { readonly report: IngestReport } {
  return Object.assign(readSessionEvents(options, report), { report });
}

async function* readSessionEvents(
  options: IngestOptions,
  report: IngestReport,
): AsyncGenerator<NormalizedEvent> {
  const salt = randomBytes(32);
  const createContext = (label: string): ReadContext => ({
    salt,
    report,
    ...(options.legacy ? { legacy: true } : {}),
    ...(options.year === undefined ? {} : { year: options.year }),
    diagnose: (message) => options.onDiagnostic?.(`${label}: ${message}`),
  });
  if (options.logPaths && options.approvedAgents === undefined && options.sources === undefined) {
    yield* readJsonl(options.logPaths, createContext("JSONL"));
    return;
  }

  const approved = options.approvedAgents ?? [];
  const sources =
    options.sources ??
    (options.logPaths
      ? approved.flatMap((agent) =>
          agent === "codex" || agent === "claude"
            ? (options.logPaths?.map((path) => ({ agent, path })) ?? [])
            : [],
        )
      : await discoverSources(approved, options.onDiagnostic));
  for (const adapter of adapters) {
    if (!approved.includes(adapter.agent)) continue;
    const paths = sources.filter(({ agent }) => agent === adapter.agent).map(({ path }) => path);
    if (!paths.length) continue;
    try {
      yield* adapter.read(paths, createContext(adapter.agent));
    } catch {
      options.onDiagnostic?.(`${adapter.agent}: history could not be processed.`);
    }
  }
}

/** Compatibility helper for callers that need a materialized snapshot. */
export async function ingestSessionLogs(options: IngestOptions = {}): Promise<IngestResult> {
  const result: IngestResult = { events: [], filesScanned: 0, linesSkipped: 0 };
  for await (const event of streamSessionEvents(options, result)) result.events.push(event);
  return result;
}
