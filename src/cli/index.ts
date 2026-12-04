#!/usr/bin/env node
import { createRequire } from "node:module";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { selectArchetype } from "../archetypes/index.js";
import { summarizeArchetype } from "../archetypes/summary.js";
import { discoverAntigravityLocalSources } from "../ingest/adapters/antigravity.js";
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
import { SOURCE_LABELS, sourceProvider } from "./sources.js";

const { version: VERSION } = createRequire(import.meta.url)("../../package.json") as {
  version: string;
};

class UsageError extends Error {}

function printHelp(): void {
  console.log(`agent-wrapped v${VERSION}
Your year with your coding agent, wrapped as a shareable die-cut sticker card.

Usage:
  agent-wrapped [options]
  agent-wrapped stats --json [options]

Card options:
  --year <YYYY>            Target calendar year (default: current local year)
  --choose-sources        Review or change your saved sources
  --handle <name>          Set the handle on your card (up to 20 characters)
  --no-handle              Make a card without a handle prompt
  --help, -h               Show this help message
  --version, -v            Show version

Advanced source and report options:
  --agent <name>           Filter to an agent (repeatable)
  --logs <agent=path>      Read only the specified typed sources (repeatable)
  --approve-agent <name>   Remember permission to read an agent locally (repeatable)
  --deny-agent <name>      Remember a decision to deny access (repeatable)
  --legacy-json            Use the Phase 1 JSON schema and counting rules for stats
  --archetypes             Include archetype rankings in stats --json

Supported local histories:
${AGENTS.map((agent) => `  ${agent === "antigravity" ? "Antigravity" : SOURCE_LABELS[agent]} (--agent ${agent})`).join("\n")}

Interactive previews ask for a handle. Press Enter to leave it off the card.`);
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
      "no-handle": { type: "boolean" },
      year: { type: "string" },
      logs: { type: "string", multiple: true },
      agent: { type: "string", multiple: true },
      "choose-sources": { type: "boolean" },
      "approve-agent": { type: "string", multiple: true },
      "deny-agent": { type: "string", multiple: true },
      "legacy-json": { type: "boolean" },
      archetypes: { type: "boolean" },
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
  if ((!stats && !preview) || (stats && (values.handle !== undefined || values["no-handle"]))) {
    throw new UsageError("Run agent-wrapped --help for usage.");
  }
  if (values.archetypes && (!stats || values["legacy-json"])) {
    throw new UsageError("--archetypes requires stats --json without --legacy-json.");
  }
  if (values.handle !== undefined && values["no-handle"]) {
    throw new UsageError("Choose either --handle or --no-handle.");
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
  const choose = values["choose-sources"] === true;
  const interactive = process.stdin.isTTY && process.stderr.isTTY;
  if (choose && !interactive) {
    throw new UsageError("--choose-sources requires an interactive terminal.");
  }
  if (choose && (grants.length || revocations.length)) {
    throw new UsageError("Use --choose-sources without the agent permission flags.");
  }

  const explicitSources = values.logs
    ?.map(typedLog)
    .filter(({ agent }) => !agents || agents.includes(agent));
  const previewPage = preview ? await preparePreview() : undefined;
  const onDiagnostic = (message: string) => console.error(message);
  let sources = explicitSources;
  if (sources === undefined) {
    const [discovered, antigravityPaths] = await Promise.all([
      discoverSources(agents, onDiagnostic),
      !agents || agents.includes("antigravity") ? discoverAntigravityLocalSources() : [],
    ]);
    sources = [
      ...discovered,
      ...antigravityPaths.map((path): LogSource => ({ agent: "antigravity", path })),
    ];
    if (agents?.includes("copilot") && !sources.some(({ agent }) => agent === "copilot")) {
      console.error(
        "No local GitHub Copilot session logs found. Use --logs copilot=<path> to import a session directory or events.jsonl file.",
      );
    }
  }
  let handle = values.handle;
  let includedSources: LogSource[];
  const terminal = interactive
    ? createInterface({ input: process.stdin, output: process.stderr })
    : undefined;
  try {
    includedSources = await approveSources(
      sources,
      grants,
      revocations,
      { explicit: explicitSources !== undefined, choose },
      terminal,
    );
    if (preview && terminal && handle === undefined && !values["no-handle"]) {
      handle = (await terminal.question("Handle for your card (Enter to skip): ")).trim();
    }
  } finally {
    terminal?.close();
  }
  const events = streamSessionEvents({
    year,
    sources: includedSources,
    approvedAgents: [...new Set(includedSources.map(({ agent }) => agent))],
    onDiagnostic,
    legacy: values["legacy-json"] === true,
  });
  if (values["legacy-json"]) {
    console.log(JSON.stringify(await computeLegacyMetrics(events, year), null, 2));
    return;
  }

  if (previewPage) {
    if (!sources.length) {
      console.error(
        "No supported history found. Open the empty-history card below or import a history with --logs.",
      );
    } else if (!includedSources.length) {
      console.error("No histories selected. Use --choose-sources to review your choices.");
    }
    const toPreview = (metrics: Metrics, coverage = "") => {
      const { card } = selectArchetype(metrics, handle);
      return { card, summary: summarizeArchetype(card.archetype, metrics), coverage };
    };
    const placeholder = toPreview(createEmptyMetrics(year));
    const url = await previewPage(placeholder, async () => {
      const metrics = await computeStreamingMetrics(events, year);
      if (includedSources.length && !metrics.providers.length) {
        console.error(
          events.report.missing
            ? "Could not read usable activity from the selected histories. Check the paths or use --choose-sources."
            : `No dated activity found for ${year}. Try another --year or review --choose-sources.`,
        );
      }
      const included = metrics.providers.map((provider) => SOURCE_LABELS[provider]);
      const approved = new Set(includedSources.map(sourceProvider));
      const excluded = new Set(
        sources
          .map(sourceProvider)
          .filter((provider) => !approved.has(provider))
          .map((provider) => SOURCE_LABELS[provider]),
      );
      const coverage = [
        included.length ? `Based on ${included.join(", ")}.` : "",
        excluded.size ? `Excluded sources: ${[...excluded].join(", ")}.` : "",
      ]
        .filter(Boolean)
        .join(" ");
      return toPreview(metrics, coverage);
    });
    console.log(`Open your local card at ${url}`);
    return;
  }

  const metrics = await computeStreamingMetrics(events, year);
  const result = values.archetypes ? selectArchetype(metrics) : undefined;
  const { scoringSamples, ...report } = metrics;
  console.log(
    JSON.stringify(
      {
        ...report,
        acceptRate: null,
        rejectRate: null,
        revertRate: null,
        ...(result && {
          archetypes: {
            scoringSamples,
            winner: result.card.archetype,
            runnerUp:
              result.card.archetype === "hatchling"
                ? null
                : (result.ranking.find(
                    ({ id, eligible }) => eligible && id !== result.card.archetype,
                  )?.id ?? null),
            closeMatch: result.closeMatch,
            ranking: result.ranking,
          },
        }),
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
