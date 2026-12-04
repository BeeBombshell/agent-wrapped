import { createReadStream } from "node:fs";
import { opendir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { type Adapter, hashId, type ReadContext, recordLoss, timestamp } from "../adapter.js";
import { orderEvents } from "../order.js";
import {
  activitiesFromClaude,
  activitiesFromCodex,
  asObject,
  claudeEditResults,
} from "../records.js";
import type { CaptureGap, NormalizedEvent } from "../types.js";

interface Candidate {
  event: NormalizedEvent;
  id?: string;
  position?: number;
  undated?: boolean;
  fallbackPrompt?: boolean;
  superseded?: boolean;
}

type JsonlAgent = "codex" | "claude";
type SessionGaps = Map<string, { provider: JsonlAgent; signals: Set<CaptureGap> }>;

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
  gaps: SessionGaps,
  datedSessions: Set<string>,
  agent?: JsonlAgent,
): AsyncGenerator<{ event: NormalizedEvent; id?: string; position?: number }> {
  let codexSession: string | undefined;
  let planMode: boolean | undefined;
  let withinTurn = false;
  let hasCompletedPrompt = false;
  let pending: Candidate[] = [];
  const toolCalls = new Map<string, Candidate>();
  const claudeEdits = new Map<string, Candidate>();
  let claudePosition = 0;
  let lastTool: { name: unknown; candidate: Candidate } | undefined;

  function* flush() {
    for (const candidate of pending) {
      if (candidate.superseded || (hasCompletedPrompt && candidate.fallbackPrompt)) continue;
      const { event } = candidate;
      if (candidate.undated) {
        const provider = event.provider === "codex" ? "codex" : "claude";
        const entry = gaps.get(event.sessionId) ?? { provider, signals: new Set<CaptureGap>() };
        entry.signals.add("timing");
        if (event.kind === "prompt") entry.signals.add("prompts");
        else if (event.kind !== "activity") entry.signals.add("tools");
        gaps.set(event.sessionId, entry);
      } else {
        datedSessions.add(event.sessionId);
        if (context.year === undefined || new Date(event.ts).getFullYear() === context.year) {
          yield candidate;
        }
      }
    }
    pending = [];
    hasCompletedPrompt = false;
    toolCalls.clear();
    lastTool = undefined;
  }
  const sessionIds = new Map<string, string>();
  const identifiedAgents = new Set<JsonlAgent>();
  let malformed = 0;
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
        malformed += 1;
        continue;
      }
      const payload = asObject(record.payload);
      if (record.type === "session_meta" && agent !== "claude") {
        identifiedAgents.add("codex");
        const id = payload?.id ?? payload?.session_id;
        const nextSession = typeof id === "string" ? id : undefined;
        if (nextSession !== codexSession) {
          yield* flush();
          withinTurn = false;
          codexSession = nextSession;
          planMode = undefined;
        }
        continue;
      }

      const isCodex = record.type === "response_item" || record.type === "event_msg";
      const provider = isCodex ? "codex" : "claude";
      if (agent && agent !== provider) continue;
      if (!isCodex && record.type !== "user" && record.type !== "assistant") continue;
      identifiedAgents.add(provider);
      if (isCodex && record.type === "event_msg") {
        if (payload?.type === "task_started") {
          yield* flush();
          withinTurn = true;
          const mode = payload.collaboration_mode_kind;
          planMode = typeof mode === "string" ? mode === "plan" : undefined;
          continue;
        }
        if (payload?.type !== "task_complete" && payload?.type !== "item_completed") continue;
      }

      const activities = isCodex
        ? activitiesFromCodex(record, planMode, context.legacy)
        : activitiesFromClaude(record, context.legacy);
      const editResults = !isCodex && !context.legacy ? claudeEditResults(record) : [];
      if (!activities.length && !editResults.length) continue;

      const nativeSession = isCodex ? codexSession : (record.sessionId ?? record.session_id);
      const sessionKey = typeof nativeSession === "string" ? `id:${nativeSession}` : `file:${path}`;
      const cacheKey = `${provider}:${sessionKey}`;
      let sessionId = sessionIds.get(cacheKey);
      if (sessionId === undefined) {
        sessionId = hashId(context, provider, sessionKey);
        sessionIds.set(cacheKey, sessionId);
      }

      const ts = timestamp(record.timestamp);
      const item = payload?.type === "item_completed" ? asObject(payload.item) : undefined;
      const nativeId = isCodex ? (record.ordinal ?? payload?.id) : record.uuid;
      const itemId = typeof item?.id === "string" ? item.id : undefined;
      const recordId =
        itemId !== undefined
          ? hashId(context, provider, JSON.stringify([sessionId, item?.type, itemId]))
          : typeof nativeId === "string" || typeof nativeId === "number"
            ? hashId(context, provider, JSON.stringify([sessionId, nativeId]))
            : undefined;
      const position =
        isCodex && typeof record.ordinal === "number" && Number.isSafeInteger(record.ordinal)
          ? record.ordinal
          : undefined;
      for (const { id, failed } of editResults) {
        const key = JSON.stringify([sessionId, id]);
        const edit = claudeEdits.get(key);
        if (!edit) continue;
        claudeEdits.delete(key);
        if (failed) {
          edit.event.kind = "tool";
          delete edit.event.meta;
        }
        pending.push(edit);
        yield* flush();
      }
      for (const [index, { editCallId, ...activity }] of activities.entries()) {
        const candidate: Candidate = {
          event: { provider, sessionId, ts: ts ?? 0, ...activity },
          ...(ts === undefined ? { undated: true } : {}),
          ...(isCodex
            ? position === undefined
              ? {}
              : { position }
            : { position: ++claudePosition }),
          ...(recordId === undefined ? {} : { id: `${recordId}:${index}` }),
        };
        if (editCallId !== undefined) {
          claudeEdits.set(JSON.stringify([sessionId, editCallId]), candidate);
          continue;
        }
        if (!isCodex || context.legacy) {
          pending.push(candidate);
          yield* flush();
          continue;
        }
        if (item?.type === "UserMessage") {
          if (ts !== undefined) hasCompletedPrompt = true;
        } else if (activity.kind === "prompt") {
          // Older logs can omit task boundaries. Flush the preceding prompt group.
          if (!withinTurn) yield* flush();
          candidate.fallbackPrompt = true;
        } else if (payload?.type === "function_call" || payload?.type === "custom_tool_call") {
          lastTool = { name: payload.name, candidate };
          if (typeof payload.call_id === "string") {
            toolCalls.set(hashId(context, provider, payload.call_id), candidate);
          }
        } else if (item && ts !== undefined) {
          const callId = item.call_id ?? item.id;
          const matched =
            typeof callId === "string"
              ? toolCalls.get(hashId(context, provider, callId))
              : undefined;
          const name =
            typeof lastTool?.name === "string" ? lastTool.name.replace(/^functions\./u, "") : "";
          // exec is a wrapper that may produce several underlying command or edit events.
          const wraps =
            name === "exec" ||
            (item.type === "FileChange" && name === "apply_patch") ||
            (item.type === "CommandExecution" && name === "exec_command");
          const superseded =
            matched ?? (wraps && item.call_id === undefined ? lastTool?.candidate : undefined);
          if (superseded) superseded.superseded = true;
        }
        pending.push(candidate);
      }
      if (payload?.type === "task_complete") {
        yield* flush();
        withinTurn = false;
      }
    }
    for (const edit of claudeEdits.values()) {
      delete edit.event.meta;
      pending.push(edit);
    }
    yield* flush();
  } finally {
    if (malformed) {
      for (const provider of agent ? [agent] : identifiedAgents) {
        recordLoss(context, provider, undefined, malformed);
      }
      context.diagnose("some JSONL records were skipped because they were malformed.");
    }
    lines.close();
    input.destroy();
  }
}

async function* sourceRecords(
  paths: readonly string[],
  context: ReadContext,
  gaps: SessionGaps,
  datedSessions: Set<string>,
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
        yield* fileRecords(canonical, context, gaps, datedSessions, agent);
      }
    } catch {
      if (agent) recordLoss(context, agent);
      context.diagnose("a JSONL input could not be read.");
    }
  }
}

export async function* readJsonl(
  paths: readonly string[],
  context: ReadContext,
  agent?: JsonlAgent,
) {
  const gaps: SessionGaps = new Map();
  const datedSessions = new Set<string>();
  for await (const event of orderEvents(
    sourceRecords(paths, context, gaps, datedSessions, agent),
  )) {
    const missing = gaps.get(event.sessionId);
    if (missing) {
      event.captureGaps = [...missing.signals];
    }
    yield event;
  }
  for (const [sessionId, { provider, signals }] of gaps) {
    if (!datedSessions.has(sessionId)) recordLoss(context, provider, signals);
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
