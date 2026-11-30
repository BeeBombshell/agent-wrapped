import { createReadStream } from "node:fs";
import { opendir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { type Adapter, hashId, type ReadContext, timestamp } from "../adapter.js";
import { orderEvents } from "../order.js";
import { activitiesFromClaude, activitiesFromCodex, asObject } from "../records.js";
import type { CaptureGap, NormalizedEvent } from "../types.js";

type JsonlAgent = "codex" | "claude";

async function* jsonlFiles(path: string): AsyncGenerator<string> {
  const info = await stat(path);
  if (info.isFile() && path.endsWith(".jsonl")) yield path;
  if (!info.isDirectory()) return;

  const entries = [];
  for await (const entry of await opendir(path)) entries.push(entry);
  entries.sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const location = join(path, entry.name);
    if (entry.isFile() && entry.name.endsWith(".jsonl")) yield location;
    if (entry.isDirectory() && entry.name !== "subagents" && entry.name !== "tool-results") {
      yield* jsonlFiles(location);
    }
  }
}

async function* fileRecords(
  path: string,
  context: ReadContext,
  gaps: Map<string, Set<CaptureGap>>,
  agent?: JsonlAgent,
): AsyncGenerator<{ event: NormalizedEvent; id?: string; position?: number }> {
  let codexSession: string | undefined;
  let planMode: boolean | undefined;
  const sessionIds = new Map<string, string>();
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
        context.report.linesSkipped += 1;
        continue;
      }
      const payload = asObject(record.payload);
      if (record.type === "session_meta" && agent !== "claude") {
        const id = payload?.id ?? payload?.session_id;
        const nextSession = typeof id === "string" ? id : undefined;
        if (nextSession !== codexSession) {
          codexSession = nextSession;
          planMode = undefined;
        }
        continue;
      }

      const isCodex = record.type === "response_item" || record.type === "event_msg";
      const provider = isCodex ? "codex" : "claude";
      if (agent && agent !== provider) continue;
      if (!isCodex && record.type !== "user" && record.type !== "assistant") continue;
      if (isCodex && record.type === "event_msg") {
        if (payload?.type === "task_started") {
          const mode = payload.collaboration_mode_kind;
          planMode = typeof mode === "string" ? mode === "plan" : undefined;
          continue;
        }
        if (payload?.type !== "task_complete") continue;
      }

      const activities = isCodex
        ? activitiesFromCodex(record, planMode)
        : activitiesFromClaude(record);
      if (!activities.length) continue;

      const nativeSession = isCodex ? codexSession : (record.sessionId ?? record.session_id);
      const sessionKey = typeof nativeSession === "string" ? `id:${nativeSession}` : `file:${path}`;
      const cacheKey = `${provider}:${sessionKey}`;
      let sessionId = sessionIds.get(cacheKey);
      if (sessionId === undefined) {
        sessionId = hashId(context, provider, sessionKey);
        sessionIds.set(cacheKey, sessionId);
      }

      const ts = timestamp(record.timestamp);
      if (ts === undefined) {
        const missing = gaps.get(sessionId) ?? new Set<CaptureGap>();
        missing.add("timing");
        for (const { kind } of activities) {
          if (kind === "prompt") missing.add("prompts");
          else if (kind !== "activity") missing.add("tools");
        }
        gaps.set(sessionId, missing);
        continue;
      }
      if (context.year !== undefined && new Date(ts).getFullYear() !== context.year) continue;
      const nativeId = isCodex ? (record.ordinal ?? payload?.id) : record.uuid;
      const recordId =
        typeof nativeId === "string" || typeof nativeId === "number"
          ? hashId(context, provider, JSON.stringify([sessionId, nativeId]))
          : undefined;
      const position =
        isCodex && typeof record.ordinal === "number" && Number.isSafeInteger(record.ordinal)
          ? record.ordinal
          : undefined;
      for (const [index, activity] of activities.entries()) {
        yield {
          event: { provider, sessionId, ts, ...activity },
          ...(position === undefined ? {} : { position }),
          ...(recordId === undefined ? {} : { id: `${recordId}:${index}` }),
        };
      }
    }
  } finally {
    lines.close();
    input.destroy();
  }
}

async function* sourceRecords(
  paths: readonly string[],
  context: ReadContext,
  gaps: Map<string, Set<CaptureGap>>,
  agent?: JsonlAgent,
) {
  const visited = new Set<string>();
  for (const root of paths) {
    try {
      for await (const path of jsonlFiles(root)) {
        const canonical = await realpath(path);
        if (visited.has(canonical)) continue;
        visited.add(canonical);
        context.report.filesScanned += 1;
        yield* fileRecords(canonical, context, gaps, agent);
      }
    } catch {
      context.diagnose("a JSONL input could not be read.");
    }
  }
}

export async function* readJsonl(
  paths: readonly string[],
  context: ReadContext,
  agent?: JsonlAgent,
) {
  const gaps = new Map<string, Set<CaptureGap>>();
  for await (const event of orderEvents(sourceRecords(paths, context, gaps, agent))) {
    const missing = gaps.get(event.sessionId);
    if (missing) event.captureGaps = [...missing];
    yield event;
  }
  if (gaps.size) context.diagnose("some records were skipped because they lacked timestamps.");
}

export function jsonlAdapter(agent: JsonlAgent): Adapter {
  return {
    agent,
    async discover() {
      const path =
        agent === "codex"
          ? join(process.env.CODEX_HOME || join(homedir(), ".codex"), "sessions")
          : join(process.env.CLAUDE_CONFIG_DIR || join(homedir(), ".claude"), "projects");
      try {
        return (await stat(path)).isDirectory() ? [path] : [];
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
        throw error;
      }
    },
    read: (paths, context) => readJsonl(paths, context, agent),
    diagnose: () => (agent === "codex" ? "Codex CLI session JSONL" : "Claude Code project JSONL"),
  };
}
