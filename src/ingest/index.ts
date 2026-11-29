import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { opendir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { activitiesFromClaude, activitiesFromCodex, asObject } from "./records.js";
import type { IngestOptions, IngestResult, NormalizedEvent } from "./types.js";

export type {
  EventKind,
  EventMeta,
  IngestOptions,
  IngestResult,
  NormalizedEvent,
} from "./types.js";

const RECENT_IDS_LIMIT = 4096;

function defaultLogPaths(): string[] {
  return [
    join(process.env.CODEX_HOME || join(homedir(), ".codex"), "sessions"),
    join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects"),
  ];
}

async function* jsonlFiles(path: string, defaultPath = false): AsyncGenerator<string> {
  const info = await stat(path).catch((error: NodeJS.ErrnoException) => {
    if (defaultPath && error.code === "ENOENT") return;
    throw error;
  });
  if (info?.isFile() && path.endsWith(".jsonl")) yield path;
  if (!info?.isDirectory()) return;

  for await (const entry of await opendir(path)) {
    const location = join(path, entry.name);
    if (entry.isFile() && entry.name.endsWith(".jsonl")) yield location;
    if (entry.isDirectory() && entry.name !== "subagents" && entry.name !== "tool-results") {
      yield* jsonlFiles(location);
    }
  }
}

function hashSession(identifier: string): string {
  return createHash("sha256").update(identifier).digest("hex");
}

async function* readEvents(
  path: string,
  options: IngestOptions,
  report: Pick<IngestResult, "linesSkipped">,
): AsyncGenerator<NormalizedEvent> {
  let codexSession: string | undefined;
  let lastSessionKey: string | undefined;
  let sessionId = hashSession(path);
  let planMode = false;
  const recentIds = new Set<string>();

  const input = createReadStream(path);
  const lines = createInterface({ input, crlfDelay: Infinity });
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      let record: ReturnType<typeof asObject>;
      try {
        record = asObject(JSON.parse(line));
      } catch {
        // A truncated final line or malformed record has no usable event.
      }
      if (!record) {
        report.linesSkipped += 1;
        continue;
      }
      const payload = asObject(record.payload);
      if (record.type === "session_meta") {
        const id = payload?.id ?? payload?.session_id;
        const nextSession = typeof id === "string" ? id : undefined;
        if (nextSession !== codexSession) {
          codexSession = nextSession;
          planMode = false;
          recentIds.clear();
        }
        continue;
      }

      const isCodex = record.type === "response_item" || record.type === "event_msg";
      if (!isCodex && record.type !== "user" && record.type !== "assistant") continue;
      if (
        isCodex &&
        record.type === "event_msg" &&
        payload?.type !== "task_started" &&
        payload?.type !== "task_complete"
      )
        continue;
      const providerId = isCodex ? codexSession : (record.sessionId ?? record.session_id);
      const sessionKey =
        typeof providerId === "string" ? `${isCodex ? "codex" : "claude"}:${providerId}` : path;
      if (sessionKey !== lastSessionKey) {
        sessionId = hashSession(sessionKey);
        lastSessionKey = sessionKey;
      }

      const nativeId = isCodex ? (record.ordinal ?? payload?.id) : record.uuid;
      if (typeof nativeId === "string" || typeof nativeId === "number") {
        const key = `${sessionId}:${nativeId}`;
        if (recentIds.has(key)) continue;
        recentIds.add(key);
        if (recentIds.size > RECENT_IDS_LIMIT) {
          const oldest = recentIds.values().next().value;
          if (oldest !== undefined) recentIds.delete(oldest);
        }
      }
      if (isCodex && payload?.type === "task_started") {
        planMode = payload.collaboration_mode_kind === "plan";
        continue;
      }

      if (typeof record.timestamp !== "string") continue;
      const ts = Date.parse(record.timestamp);
      if (
        !Number.isFinite(ts) ||
        (options.year !== undefined && new Date(ts).getFullYear() !== options.year)
      ) {
        continue;
      }
      const activities = isCodex
        ? activitiesFromCodex(record, planMode)
        : activitiesFromClaude(record);
      for (const activity of activities) yield { sessionId, ts, ...activity };
    }
  } finally {
    lines.close();
    input.destroy();
  }
}

export async function* streamSessionEvents(
  options: IngestOptions = {},
  report: Pick<IngestResult, "filesScanned" | "linesSkipped"> = {
    filesScanned: 0,
    linesSkipped: 0,
  },
): AsyncGenerator<NormalizedEvent> {
  const visited = new Set<string>();
  for (const root of options.logPaths ?? defaultLogPaths()) {
    for await (const path of jsonlFiles(root, options.logPaths === undefined)) {
      const canonical = await realpath(path);
      if (visited.has(canonical)) continue;
      visited.add(canonical);
      report.filesScanned += 1;
      yield* readEvents(canonical, options, report);
    }
  }
}

/** Compatibility helper for callers that need a materialized snapshot. */
export async function ingestSessionLogs(options: IngestOptions = {}): Promise<IngestResult> {
  const result: IngestResult = { events: [], filesScanned: 0, linesSkipped: 0 };
  for await (const event of streamSessionEvents(options, result)) result.events.push(event);
  return result;
}
