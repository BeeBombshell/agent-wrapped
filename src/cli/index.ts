#!/usr/bin/env node
import { parseArgs } from "node:util";
import { streamSessionEvents } from "../ingest/index.js";
import { computeStreamingMetrics } from "../metrics/index.js";

const VERSION = "0.1.0";

function printHelp(): void {
  console.log(`agent-wrapped v${VERSION}
Your year with your coding agent, wrapped as a shareable die-cut sticker card.

Usage:
  agent-wrapped stats --json [options]

Options:
  --year <YYYY>     Target calendar year (default: current local year)
  --logs <path>     JSONL file or directory (repeat to read multiple paths)
  --help, -h        Show this help message
  --version, -v     Show version`);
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
    console.error("Usage: agent-wrapped stats --json [--year YYYY] [--logs path]");
    process.exitCode = 1;
    return;
  }
  if (values.year !== undefined && !/^[1-9]\d{3}$/.test(values.year)) {
    console.error("--year requires a four-digit calendar year.");
    process.exitCode = 1;
    return;
  }

  const year = values.year === undefined ? new Date().getFullYear() : Number(values.year);
  const options = { year, ...(values.logs === undefined ? {} : { logPaths: values.logs }) };
  const metrics = await computeStreamingMetrics(streamSessionEvents(options), year);
  console.log(JSON.stringify(metrics, null, 2));
}

main().catch((error: NodeJS.ErrnoException) => {
  const code = error.code ?? "";
  if (code.startsWith("ERR_PARSE_ARGS")) {
    console.error("Invalid command-line arguments. Run agent-wrapped --help for usage.");
  } else {
    console.error("Could not read session logs. Check the log paths and permissions.");
  }
  process.exitCode = 1;
});
