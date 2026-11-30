import { copyFile, mkdtemp, realpath, rm, stat } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { type Adapter, hashId, IngestError, type ReadContext, timestamp } from "../adapter.js";
import { orderEvents } from "../order.js";
import { asObject, prompt, tool } from "../records.js";
import type { CaptureGap, NormalizedEvent } from "../types.js";

async function fingerprint(path: string): Promise<string | undefined> {
  try {
    const info = await stat(path, { bigint: true });
    if (!info.isFile()) throw new IngestError("the Cursor history source is not a database file.");
    return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}

async function openSnapshot(path: string, copy: string): Promise<void> {
  const wal = `${path}-wal`;
  const journal = `${path}-journal`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [mainBefore, walBefore, journalBefore] = await Promise.all(
      [path, wal, journal].map(fingerprint),
    );
    if (!mainBefore) throw new IngestError("the Cursor history database is missing.");
    if (journalBefore) {
      throw new IngestError("the Cursor history database has a rollback journal. Try again later.");
    }
    try {
      await copyFile(path, copy);
      if (walBefore) await copyFile(wal, `${copy}-wal`);
      else await rm(`${copy}-wal`, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    const [mainAfter, walAfter, journalAfter] = await Promise.all(
      [path, wal, journal].map(fingerprint),
    );
    if (mainAfter === mainBefore && walAfter === walBefore && !journalAfter) return;
  }
  throw new IngestError("the Cursor history database was changing. Try again later.");
}

function parseObject(value: unknown) {
  if (typeof value !== "string" && !(value instanceof Uint8Array)) return;
  try {
    return asObject(JSON.parse(typeof value === "string" ? value : Buffer.from(value).toString()));
  } catch {
    // Invalid records contribute no user content or activity.
  }
}

function cursorActivity(bubble: Record<string, unknown>) {
  if (bubble.type === 1 && typeof bubble.text === "string") return prompt([bubble.text]);
  if (bubble.type !== 2) return;
  const call = asObject(bubble.toolFormerData);
  if (!call)
    return typeof bubble.text === "string" && bubble.text.trim()
      ? { kind: "activity" as const }
      : undefined;

  switch (call.name) {
    case "edit_file":
    case "apply_patch":
    case "search_replace":
    case "write":
    case "delete_file":
      return tool("Edit", undefined);
    case "read_file":
    case "read_file_v2":
      return tool("Read", undefined);
    case "grep":
    case "grep_search":
    case "glob_file_search":
    case "codebase_search":
      return tool("Grep", undefined);
    case "run_terminal_cmd": {
      const params = asObject(call.params) ?? parseObject(call.params) ?? parseObject(call.rawArgs);
      return tool("Bash", params?.command);
    }
    default:
      return tool(undefined, undefined);
  }
}

function bubbleTimestamp(value: unknown): number | undefined {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(value)) return;
  return timestamp(value);
}

function decodeBubble(value: Record<string, unknown>) {
  if (value.type !== 1 && value.type !== 2) return;
  return { activity: cursorActivity(value), ts: bubbleTimestamp(value.createdAt) };
}

function* databaseRecords(database: DatabaseSync, context: ReadContext) {
  database.exec("PRAGMA trusted_schema = OFF");
  const table = database
    .prepare(
      "SELECT 1 FROM pragma_table_list WHERE schema = 'main' AND name = 'cursorDiskKV' AND type = 'table'",
    )
    .get();
  if (!table) throw new IngestError("the Cursor history schema is unsupported.");
  const composers = database.prepare(
    "SELECT key, value FROM main.cursorDiskKV WHERE key GLOB 'composerData:*' ORDER BY key",
  );
  const messages = database.prepare(
    "SELECT key, value FROM main.cursorDiskKV WHERE key GLOB ? ORDER BY key",
  );
  let composersSeen = 0;
  let composersRecognized = 0;
  let unknownRecords = 0;
  let missingTimestamps = 0;
  for (const row of composers.iterate()) {
    composersSeen += 1;
    const composer = parseObject(row.value);
    const nativeId = String(row.key).slice("composerData:".length);
    if (
      !composer ||
      !/^[A-Za-z0-9_-]+$/.test(nativeId) ||
      composer.composerId !== nativeId ||
      (!Array.isArray(composer.fullConversationHeadersOnly) &&
        !Array.isArray(composer.conversation))
    ) {
      unknownRecords += 1;
      continue;
    }
    composersRecognized += 1;
    const sessionId = hashId(context, "cursor", nativeId);
    const bubbles = new Map<string, NonNullable<ReturnType<typeof decodeBubble>>>();
    const gaps = new Set<CaptureGap>();
    for (const item of Array.isArray(composer.conversation) ? composer.conversation : []) {
      const bubble = asObject(item);
      if (!bubble || typeof bubble.bubbleId !== "string") continue;
      const decoded = decodeBubble(bubble);
      if (decoded) bubbles.set(bubble.bubbleId, decoded);
    }
    const prefix = `bubbleId:${nativeId}:`;
    for (const record of messages.iterate(`${prefix}*`)) {
      const bubble = parseObject(record.value);
      const id = String(record.key).slice(prefix.length);
      const decoded = bubble?.bubbleId === id ? decodeBubble(bubble) : undefined;
      if (!decoded) {
        unknownRecords += 1;
        gaps.add("timing").add("prompts").add("tools");
        continue;
      }
      const existing = bubbles.get(id);
      if (!existing || (decoded.ts !== undefined && (decoded.activity || !existing.activity))) {
        bubbles.set(id, decoded);
      }
    }
    const headerPositions = new Map<string, number>();
    const headers = Array.isArray(composer.fullConversationHeadersOnly)
      ? composer.fullConversationHeadersOnly
      : [];
    for (const [index, header] of headers.entries()) {
      const bubble = asObject(header);
      if (typeof bubble?.bubbleId === "string" && bubbles.has(bubble.bubbleId)) {
        if (!headerPositions.has(bubble.bubbleId)) headerPositions.set(bubble.bubbleId, index);
        continue;
      }
      unknownRecords += 1;
      gaps.add("timing").add(bubble?.type === 1 ? "prompts" : "tools");
    }

    const events: Array<{ event: NormalizedEvent; id: string; position: number }> = [];
    let positionAfterHeaders = headers.length;
    for (const [id, { activity, ts }] of bubbles) {
      if (!activity) continue;
      if (ts === undefined) {
        missingTimestamps += 1;
        gaps.add("timing");
        if (activity.kind === "prompt") gaps.add("prompts");
        else if (activity.kind !== "activity") gaps.add("tools");
        continue;
      }
      if (context.year !== undefined && new Date(ts).getFullYear() !== context.year) continue;
      events.push({
        event: { provider: "cursor", sessionId, ts, ...activity },
        id: hashId(context, "cursor", JSON.stringify([nativeId, id])),
        position: headerPositions.get(id) ?? positionAfterHeaders++,
      });
    }
    const captureGaps = [...gaps];
    for (const item of events) {
      if (captureGaps.length) item.event.captureGaps = captureGaps;
      yield item;
    }
  }
  if (composersSeen && !composersRecognized) {
    throw new IngestError("the Cursor conversation schema is unsupported.");
  }
  if (missingTimestamps || unknownRecords) {
    context.diagnose(
      "some desktop history was skipped because records were incomplete or lacked timestamps.",
    );
  }
}

async function* sources(paths: readonly string[], context: ReadContext) {
  const visited = new Set<string>();
  for (const path of paths) {
    let directory: string | undefined;
    let database: DatabaseSync | undefined;
    try {
      const source = await realpath(path);
      if (visited.has(source)) continue;
      visited.add(source);
      directory = await mkdtemp(join(tmpdir(), "agent-wrapped-cursor-"));
      const copy = join(directory, "state.vscdb");
      await openSnapshot(source, copy);
      const { DatabaseSync } = await import("node:sqlite");
      database = new DatabaseSync(copy, { readOnly: true });
      context.report.filesScanned += 1;
      yield* databaseRecords(database, context);
    } catch (error) {
      context.diagnose(
        error instanceof IngestError
          ? error.message
          : "the Cursor history database could not be read or has an unsupported schema.",
      );
    } finally {
      try {
        database?.close();
      } finally {
        if (directory) await rm(directory, { recursive: true, force: true });
      }
    }
  }
}

export const cursorAdapter: Adapter = {
  agent: "cursor",
  async discover() {
    if (process.platform !== "darwin") return [];
    const path = join(
      homedir(),
      "Library",
      "Application Support",
      "Cursor",
      "User",
      "globalStorage",
      "state.vscdb",
    );
    return (await fingerprint(path)) ? [path] : [];
  },
  read: (paths, context) => orderEvents(sources(paths, context)),
  diagnose: () => "Cursor desktop chat and agent history (macOS discovery)",
};
