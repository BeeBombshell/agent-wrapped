#!/usr/bin/env node
import { parseArgs } from "node:util";
import {
  AGENTS,
  type Agent,
  discoverSources,
  isAgent,
  type LogSource,
  streamSessionEvents,
} from "../ingest/index.js";
import { computeLegacyMetrics, computeStreamingMetrics } from "../metrics/index.js";
import { approveSources } from "./consent.js";

const VERSION = "0.1.0";

class UsageError extends Error {}

function printHelp(): void {
  console.log(`agent-wrapped v${VERSION}
Your year with your coding agent, wrapped as a shareable die-cut sticker card.

Usage:
  agent-wrapped stats --json [options]

Options:
  --year <YYYY>            Target calendar year (default: current local year)
  --agent <name>           Filter to an agent (repeatable)
                           Supported agents: ${AGENTS.join(", ")}
  --logs <agent=path>      Read only the specified typed sources (repeatable)
                           Antigravity requires an explicit CLI database or directory
  --approve-agent <name>   Remember permission to read an agent locally (repeatable)
  --deny-agent <name>      Remember a decision to deny access (repeatable)
  --legacy-json            Use the Phase 1 JSON schema and counting rules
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
      year: { type: "string" },
      logs: { type: "string", multiple: true },
      agent: { type: "string", multiple: true },
      "approve-agent": { type: "string", multiple: true },
      "deny-agent": { type: "string", multiple: true },
      "legacy-json": { type: "boolean" },
    },
  });

  if (values.help || (positionals.length === 0 && process.argv.length === 2)) {
    printHelp();
    return;
  }
  if (values.version) {
    console.log(VERSION);
    return;
  }
  if (positionals.length !== 1 || positionals[0] !== "stats" || !values.json) {
    throw new UsageError(
      "Usage: agent-wrapped stats --json [--year YYYY] [--agent name] [--logs agent=path]",
    );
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

  const onDiagnostic = (message: string) => console.error(message);
  const sources =
    values.logs?.map(typedLog).filter(({ agent }) => !agents || agents.includes(agent)) ??
    (await discoverSources(agents, onDiagnostic));
  const approvedAgents = await approveSources(sources, grants, revocations);
  const events = streamSessionEvents({ year, sources, approvedAgents, onDiagnostic });
  const metrics = values["legacy-json"]
    ? await computeLegacyMetrics(events, year)
    : await computeStreamingMetrics(events, year);
  console.log(JSON.stringify(metrics, null, 2));
}

main().catch((error: NodeJS.ErrnoException) => {
  const code = error.code ?? "";
  if (error instanceof UsageError) {
    console.error(error.message);
  } else if (code.startsWith("ERR_PARSE_ARGS")) {
    console.error("Invalid command-line arguments. Run agent-wrapped --help for usage.");
  } else {
    console.error("Could not read session logs or saved permissions.");
  }
  process.exitCode = 1;
});
