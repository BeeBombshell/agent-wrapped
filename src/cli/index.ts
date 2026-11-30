#!/usr/bin/env node
import { stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { selectArchetype } from "../archetypes/index.js";
import { summarizeArchetype } from "../archetypes/summary.js";
import {
  AGENTS,
  type Agent,
  discoverSources,
  isAgent,
  type LogSource,
  streamSessionEvents,
} from "../ingest/index.js";
import {
  computeLegacyMetrics,
  computeStreamingMetrics,
  createEmptyMetrics,
  type Metrics,
} from "../metrics/index.js";
import { approveSources } from "./consent.js";
import { PreviewError, preparePreview } from "./preview.js";

const VERSION = "0.1.0";
const SOURCE_LABELS: Record<Agent, string> = {
  codex: "Codex",
  claude: "Claude",
  cursor: "Cursor desktop",
  antigravity: "Antigravity CLI",
};

async function hasAntigravityIdeFolder(): Promise<boolean> {
  const folder = join(homedir(), ".gemini", "antigravity", "conversations");
  return stat(folder).then(
    (info) => info.isDirectory(),
    () => false,
  );
}

class UsageError extends Error {}

function printHelp(): void {
  console.log(`agent-wrapped v${VERSION}
Your year with your coding agent, wrapped as a shareable die-cut sticker card.

Usage:
  agent-wrapped [options]
  agent-wrapped stats --json [options]

Options:
  --year <YYYY>            Target calendar year (default: current local year)
  --agent <name>           Filter to an agent (repeatable)
                           Supported agents: ${AGENTS.join(", ")}
  --logs <agent=path>      Read only the specified typed sources (repeatable)
                           Antigravity requires an explicit CLI database or directory
  --approve-agent <name>   Remember permission to read an agent locally (repeatable)
  --deny-agent <name>      Remember a decision to deny access (repeatable)
  --handle <name>          Include an optional handle on the card (20 characters)
  --legacy-json            Use the Phase 1 JSON schema and counting rules for stats
  --help, -h               Show this help message
  --version, -v            Show version`);
}

function parseAgent(value: string): Agent {
  if (isAgent(value)) return value;
  throw new UsageError(`Choose a supported agent: ${AGENTS.join(", ")}.`);
}

function typedLog(value: string): LogSource {
  const equals = value.indexOf("=");
  if (equals < 1 || equals === value.length - 1) {
    throw new UsageError("--logs requires agent=path, such as --logs cursor=/path/to/state.vscdb.");
  }
  return { agent: parseAgent(value.slice(0, equals)), path: value.slice(equals + 1) };
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      help: { type: "boolean", short: "h" },
      version: { type: "boolean", short: "v" },
      json: { type: "boolean" },
      handle: { type: "string" },
      year: { type: "string" },
      logs: { type: "string", multiple: true },
      agent: { type: "string", multiple: true },
      "approve-agent": { type: "string", multiple: true },
      "deny-agent": { type: "string", multiple: true },
      "legacy-json": { type: "boolean" },
    },
  });

  if (values.help) {
    printHelp();
    return;
  }
  if (values.version) {
    console.log(VERSION);
    return;
  }
  const stats = positionals.length === 1 && positionals[0] === "stats" && values.json;
  const preview = positionals.length === 0 && !values.json && !values["legacy-json"];
  if ((!stats && !preview) || (stats && values.handle !== undefined)) {
    throw new UsageError("Run agent-wrapped --help for usage.");
  }
  if (values.year !== undefined && !/^[1-9]\d{3}$/.test(values.year)) {
    throw new UsageError("--year requires a four-digit calendar year.");
  }

  const year = values.year === undefined ? new Date().getFullYear() : Number(values.year);
  const agents = values.agent?.map(parseAgent);
  const grants = values["approve-agent"]?.map(parseAgent) ?? [];
  const revocations = values["deny-agent"]?.map(parseAgent) ?? [];
  if (grants.some((agent) => revocations.includes(agent))) {
    throw new UsageError("Choose either --approve-agent or --deny-agent for each agent.");
  }

  const explicitSources = values.logs
    ?.map(typedLog)
    .filter(({ agent }) => !agents || agents.includes(agent));
  const previewPage = preview ? await preparePreview() : undefined;
  const onDiagnostic = (message: string) => console.error(message);
  const sources = explicitSources ?? (await discoverSources(agents, onDiagnostic));
  const approvedAgents = await approveSources(sources, grants, revocations);
  const events = streamSessionEvents({
    year,
    sources,
    approvedAgents,
    onDiagnostic,
    legacy: values["legacy-json"] === true,
  });
  if (values["legacy-json"]) {
    console.log(JSON.stringify(await computeLegacyMetrics(events, year), null, 2));
    return;
  }

  if (previewPage) {
    const toPreview = (metrics: Metrics, coverage = "") => {
      const { card } = selectArchetype(metrics, values.handle);
      return { card, summary: summarizeArchetype(card.archetype, metrics), coverage };
    };
    const placeholder = toPreview(createEmptyMetrics(year));
    const url = await previewPage(placeholder, async () => {
      const [metrics, ideFolder] = await Promise.all([
        computeStreamingMetrics(events, year),
        explicitSources === undefined && (!agents || agents.includes("antigravity"))
          ? hasAntigravityIdeFolder()
          : false,
      ]);
      const included = metrics.providers.map((agent) => SOURCE_LABELS[agent]);
      const excluded = AGENTS.filter(
        (agent) =>
          sources.some((source) => source.agent === agent) && !approvedAgents.includes(agent),
      ).map((agent) => SOURCE_LABELS[agent]);
      if (ideFolder) excluded.push("Antigravity IDE");
      const coverage = [
        included.length ? `Based on ${included.join(", ")}.` : "",
        excluded.length ? `Excluded sources: ${excluded.join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return toPreview(metrics, coverage);
    });
    console.log(`Open your local card at ${url}\nPress Ctrl+C when finished.`);
    return;
  }

  const metrics = await computeStreamingMetrics(events, year);
  console.log(
    JSON.stringify(
      {
        ...metrics,
        acceptRate: null,
        rejectRate: null,
        revertRate: null,
      },
      null,
      2,
    ),
  );
}

main().catch((error: NodeJS.ErrnoException) => {
  const code = error.code ?? "";
  if (error instanceof UsageError || error instanceof PreviewError) {
    console.error(error.message);
  } else if (code.startsWith("ERR_PARSE_ARGS")) {
    console.error("Invalid command-line arguments. Run agent-wrapped --help for usage.");
  } else {
    console.error("Could not read session logs or saved permissions.");
  }
  process.exitCode = 1;
});
