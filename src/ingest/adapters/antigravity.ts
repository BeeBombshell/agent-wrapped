import { readdir, realpath, stat } from "node:fs/promises";
import { extname, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { type Adapter, hashId, IngestError, type ReadContext } from "../adapter.js";
import { orderEvents } from "../order.js";
import { prompt } from "../records.js";
import { readSnapshot } from "../sqlite.js";
import type { CaptureGap, NormalizedEvent } from "../types.js";

// Observed in the root CLI trajectories produced by agy 1.5.15 and 1.5.20.
const CLI_SOURCE = 17;
const ROOT_TRAJECTORY = 4;
const USER_INPUT = 14;
const AGENT_RESPONSE = 15;
const TOOL_CALL = 132;
const DONE = 3;
const ERROR = 7;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BLOB_BYTES = 1024 * 1024;
const UTF8 = new TextDecoder("utf-8", { fatal: true });
const ALL_GAPS: readonly CaptureGap[] = ["timing", "prompts", "tools"];

function invalidRecord(): never {
  throw new IngestError("the Antigravity step format is unsupported.");
}

/** Read only protobuf scalars and submessages used by the known step format. */
function* fields(bytes: Uint8Array): Generator<[number, bigint | Uint8Array]> {
  let offset = 0;
  function varint() {
    let value = 0n;
    for (let shift = 0n; shift < 64n; shift += 7n) {
      const byte = bytes[offset++];
      if (byte === undefined || (shift === 63n && byte > 1)) invalidRecord();
      value |= BigInt(byte & 127) << shift;
      if (byte < 128) return value;
    }
    return invalidRecord();
  }

  while (offset < bytes.length) {
    const tag = varint();
    const field = Number(tag >> 3n);
    if (field < 1 || field > 0x1fffffff) invalidRecord();
    switch (Number(tag & 7n)) {
      case 0:
        yield [field, varint()];
        break;
      case 1:
        offset += 8;
        break;
      case 2: {
        const length = varint();
        if (length > BigInt(bytes.length - offset)) invalidRecord();
        const end = offset + Number(length);
        yield [field, bytes.subarray(offset, end)];
        offset = end;
        break;
      }
      case 5:
        offset += 4;
        break;
      default:
        invalidRecord();
    }
    if (offset > bytes.length) invalidRecord();
  }
}

function message(bytes: Uint8Array, number: number): Uint8Array | undefined {
  let result: Uint8Array | undefined;
  for (const [field, value] of fields(bytes)) {
    if (field !== number) continue;
    if (result !== undefined || !(value instanceof Uint8Array)) invalidRecord();
    result = value;
  }
  return result;
}

function createdAt(metadata: Uint8Array): number | undefined {
  // StepMetadata field 1 holds a protobuf Timestamp in UTC.
  const timestamp = message(metadata, 1);
  if (!timestamp) return;
  let seconds: bigint | undefined;
  let nanos: bigint | undefined;
  for (const [field, value] of fields(timestamp)) {
    if (field === 1 && typeof value === "bigint" && seconds === undefined) seconds = value;
    else if (field === 2 && typeof value === "bigint" && nanos === undefined) nanos = value;
    else return;
  }
  if (seconds === undefined || seconds === 0n || seconds > 253_402_300_799n) return;
  if (nanos !== undefined && nanos >= 1_000_000_000n) return;
  return Number(seconds * 1000n + (nanos ?? 0n) / 1_000_000n);
}

function toolKind(metadata: Uint8Array): NormalizedEvent["kind"] | undefined {
  // The name is in metadata. Tool parameters, command strings and results are unnecessary.
  const call = message(metadata, 4);
  const name = call && message(call, 2);
  switch (name && UTF8.decode(name)) {
    case "read_file":
    case "view_file":
    case "list_dir":
      return "read";
    case "edit_file":
    case "write_to_file":
    case "replace_file_content":
    case "multi_replace_file_content":
    case "sed_file":
      return "edit";
    case "grep_search":
    case "find_by_name":
      return "search";
  }
}

function* databaseRecords(database: DatabaseSync, context: ReadContext) {
  const tables = database
    .prepare(
      "SELECT count(*) AS count FROM pragma_table_list WHERE schema = 'main' AND type = 'table' AND name IN ('trajectory_meta', 'steps')",
    )
    .get();
  const unsupported = new IngestError("the Antigravity CLI history schema is unsupported.");
  if (tables?.count !== 2) throw unsupported;
  const identities = database
    .prepare("SELECT cascade_id, trajectory_type, source FROM main.trajectory_meta LIMIT 2")
    .all();
  const identity = identities[0];
  if (
    identities.length !== 1 ||
    typeof identity?.cascade_id !== "string" ||
    !UUID.test(identity.cascade_id) ||
    identity.trajectory_type !== ROOT_TRAJECTORY ||
    identity.source !== CLI_SOURCE
  )
    throw unsupported;

  const nativeId = identity.cascade_id.toLowerCase();
  const sessionId = hashId(context, "antigravity", nativeId);
  const steps = database.prepare(`
    SELECT idx, step_type, step_format, status,
      CASE WHEN length(metadata) <= ? THEN metadata END AS metadata,
      CASE WHEN step_type = ? AND length(step_payload) <= ? THEN step_payload END AS prompt_payload
    FROM main.steps ORDER BY idx
  `);
  const events: Array<{ event: NormalizedEvent; id: string; position: number }> = [];
  const gaps = new Set<CaptureGap>();
  let skipped = 0;
  let unclassifiedTools = false;
  for (const row of steps.iterate(MAX_BLOB_BYTES, USER_INPUT, MAX_BLOB_BYTES)) {
    const position = row.idx;
    const step = row.step_type;
    if (
      typeof position !== "number" ||
      !Number.isSafeInteger(position) ||
      position < 0 ||
      row.step_format !== 0 ||
      (step !== USER_INPUT && step !== AGENT_RESPONSE && step !== TOOL_CALL)
    ) {
      skipped += 1;
      for (const gap of ALL_GAPS) gaps.add(gap);
      continue;
    }
    if (!(row.metadata instanceof Uint8Array)) {
      skipped += 1;
      gaps.add("timing");
      if (step === USER_INPUT) gaps.add("prompts");
      if (step === TOOL_CALL) gaps.add("tools");
      continue;
    }

    try {
      const ts = createdAt(row.metadata);
      if (ts === undefined) {
        skipped += 1;
        gaps.add("timing");
        if (step === USER_INPUT) gaps.add("prompts");
        if (step === TOOL_CALL) gaps.add("tools");
        continue;
      }
      if (context.year !== undefined && new Date(ts).getFullYear() !== context.year) continue;

      const event: NormalizedEvent = { provider: "antigravity", sessionId, ts, kind: "activity" };
      if (step === USER_INPUT) {
        // Step field 19 is UserInput. Its field 2 is the submitted text.
        const input =
          row.prompt_payload instanceof Uint8Array ? message(row.prompt_payload, 19) : undefined;
        const text = input && message(input, 2);
        const activity = text && prompt([UTF8.decode(text)]);
        event.kind = "prompt";
        if (activity?.meta) event.meta = activity.meta;
        else {
          gaps.add("prompts");
          skipped += 1;
        }
      } else if (step === TOOL_CALL) {
        const kind = row.status === DONE ? toolKind(row.metadata) : undefined;
        event.kind = kind ?? "tool";
        // A denied attempt is activity without a successful tool result.
        if (!kind && row.status !== ERROR) {
          gaps.add("tools");
          unclassifiedTools = true;
        }
      }

      events.push({
        event,
        id: hashId(context, "antigravity", JSON.stringify([nativeId, position])),
        position,
      });
    } catch (error) {
      if (!(error instanceof IngestError) && !(error instanceof TypeError)) throw error;
      skipped += 1;
      for (const gap of ALL_GAPS) gaps.add(gap);
    }
  }
  if (skipped) {
    context.report.linesSkipped += skipped;
    context.diagnose(
      "some CLI step data was skipped because records were incomplete, unsupported, or lacked timestamps.",
    );
  }
  if (unclassifiedTools) context.diagnose("some CLI tool activity could not be classified.");
  const captureGaps = [...gaps];
  for (const record of events) {
    if (captureGaps.length) record.event.captureGaps = captureGaps;
    yield record;
  }
}

async function* sources(paths: readonly string[], context: ReadContext) {
  const visited = new Set<string>();
  for (const path of paths) {
    let files: string[];
    try {
      const root = await realpath(path);
      if ((await stat(root)).isDirectory()) {
        const entries = await readdir(root, { withFileTypes: true });
        files = entries
          .filter(
            (entry) =>
              entry.isFile() && entry.name.endsWith(".db") && UUID.test(entry.name.slice(0, -3)),
          )
          .map((entry) => join(root, entry.name))
          .sort();
      } else {
        files = [root];
      }
    } catch {
      context.diagnose("the CLI history source could not be opened.");
      continue;
    }
    for (const file of files) {
      if (visited.has(file)) continue;
      visited.add(file);
      if (extname(file) !== ".db") {
        context.diagnose("the CLI history source must be a .db file or a conversations directory.");
        continue;
      }
      try {
        yield* readSnapshot(file, (database) => {
          context.report.filesScanned += 1;
          return databaseRecords(database, context);
        });
      } catch (error) {
        context.diagnose(
          error instanceof IngestError
            ? error.message
            : "the CLI history database could not be read or has an unsupported schema.",
        );
      }
    }
  }
}

export const antigravityAdapter: Adapter = {
  agent: "antigravity",
  discover: async () => [],
  read: (paths, context) => orderEvents(sources(paths, context)),
  diagnose: () => "Antigravity CLI conversation databases (explicit import)",
};
