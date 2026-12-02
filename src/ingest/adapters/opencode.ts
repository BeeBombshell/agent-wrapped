import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import {
  type Adapter,
  hashId,
  IngestError,
  type ReadContext,
  recordLoss,
  timestamp,
} from "../adapter.js";
import { orderEvents } from "../order.js";
import { asObject, cliTool, prompt } from "../records.js";
import { fingerprint, readSnapshot } from "../sqlite.js";
import type { CaptureGap, NormalizedEvent } from "../types.js";

const agent = "opencode";

function parseObject(value: unknown) {
  if (typeof value !== "string") return;
  try {
    return asObject(JSON.parse(value));
  } catch {
    // Leave malformed records for the coverage report.
  }
}

function* databaseRecords(database: DatabaseSync, context: ReadContext) {
  const tables = new Set(
    database
      .prepare("SELECT name FROM sqlite_schema WHERE type = 'table'")
      .all()
      .map(({ name }) => name),
  );
  const current = tables.has("session_message");
  const legacy = tables.has("message") && tables.has("part");
  if (!current && !legacy)
    throw new IngestError("the OpenCode database has an unsupported schema.");

  const statements = [];
  if (current) {
    statements.push({
      messages: database.prepare(
        "SELECT id, session_id, type, time_created, data FROM session_message",
      ),
      parts: tables.has("session_part")
        ? database.prepare(
            "SELECT data, time_created FROM session_part WHERE message_id = ? ORDER BY ordinal",
          )
        : undefined,
    });
  }
  if (legacy) {
    // A migrated message may exist in both layouts. Keep legacy-only messages even
    // when the same conversation already contains current rows.
    const unmigrated = current
      ? "WHERE NOT EXISTS (SELECT 1 FROM session_message WHERE id = message.id)"
      : "";
    statements.push({
      messages: database.prepare(
        `SELECT id, session_id, time_created, data FROM message ${unmigrated}`,
      ),
      parts: database.prepare(
        "SELECT data, time_created FROM part WHERE message_id = ? ORDER BY id",
      ),
    });
  }

  let malformed = 0;
  function missing(gaps?: CaptureGap[]) {
    malformed += 1;
    recordLoss(context, agent, gaps);
  }

  for (const { messages, parts } of statements) {
    for (const row of messages.iterate()) {
      const message = parseObject(row.data);
      if (!message || typeof row.session_id !== "string" || typeof row.id !== "string") {
        missing();
        continue;
      }
      const nativeMessage = row.id;
      const role = row.type ?? message.role;
      if (role !== "user" && role !== "assistant") continue;
      const time = asObject(message.time);
      const created = timestamp(time?.created) ?? timestamp(row.time_created);
      const sessionId = hashId(context, agent, row.session_id);
      function* event(
        key: string,
        ts: number | undefined,
        activity: Pick<NormalizedEvent, "kind" | "meta">,
      ): Generator<{ event: NormalizedEvent; id: string }> {
        if (ts === undefined) {
          if (activity.kind === "prompt") missing(["timing", "prompts"]);
          else if (activity.kind === "activity") missing(["timing"]);
          else missing(["timing", "tools"]);
        } else if (context.year === undefined || new Date(ts).getFullYear() === context.year) {
          yield {
            event: { provider: agent, sessionId, ts, ...activity },
            id: hashId(context, agent, JSON.stringify([sessionId, nativeMessage, key])),
          };
        }
      }

      const content = [];
      for (const part of parts?.iterate(row.id) ?? []) {
        const value = parseObject(part.data);
        if (!value) missing([role === "user" ? "prompts" : "tools"]);
        else content.push({ value, time: part.time_created });
      }
      if (Array.isArray(message.content)) {
        for (const item of message.content) {
          const value = asObject(item);
          if (!value) missing([role === "user" ? "prompts" : "tools"]);
          else content.push({ value, time: undefined });
        }
      }

      if (role === "user") {
        const text =
          typeof message.text === "string"
            ? [message.text]
            : content.flatMap(({ value }) =>
                value.type === "text" &&
                value.synthetic !== true &&
                value.ignored !== true &&
                typeof value.text === "string"
                  ? [value.text]
                  : [],
              );
        const activity = prompt(text);
        if (activity) yield* event("prompt", created, activity);
        else if (message.text === "" || content.some(({ value }) => value.type === "file")) {
          yield* event("prompt", created, { kind: "prompt" });
        } else {
          if (row.type === "user") missing(["prompts"]);
          yield* event("message", created, { kind: "activity" });
        }
        continue;
      }

      yield* event("message", created, { kind: "activity" });
      for (const [index, { value, time: stored }] of content.entries()) {
        if (value.type !== "tool") continue;
        const state = asObject(value.state);
        if (state?.status === "pending") continue;
        const timing = asObject(state?.time) ?? asObject(value.time);
        const started =
          timestamp(timing?.ran ?? timing?.start ?? timing?.created) ??
          timestamp(stored) ??
          created;
        const ended = timestamp(timing?.completed ?? timing?.end);
        const callId =
          typeof value.id === "string"
            ? value.id
            : typeof value.callID === "string"
              ? value.callID
              : index;
        const args = asObject(state?.input);
        const activity = cliTool(value.name ?? value.tool, args?.command);
        yield* event(`tool:${callId}`, started, activity);
        if (ended !== undefined && (started === undefined || ended > started)) {
          yield* event(`complete:${callId}`, ended, { kind: "activity" });
        }
      }
      const completed = timestamp(time?.completed);
      if (completed !== undefined && (created === undefined || completed > created)) {
        yield* event("completed", completed, { kind: "activity" });
      }
    }
  }
  if (malformed) {
    context.report.linesSkipped += malformed;
    context.diagnose("some OpenCode history records were incomplete or malformed.");
  }
}

async function* sources(paths: readonly string[], context: ReadContext) {
  const visited = new Set<string>();
  for (const path of paths) {
    try {
      const source = await realpath(path);
      if (visited.has(source)) continue;
      visited.add(source);
      yield* readSnapshot(source, (database) => {
        context.report.filesScanned += 1;
        return databaseRecords(database, context);
      });
    } catch (error) {
      recordLoss(context, agent);
      context.diagnose(
        error instanceof IngestError
          ? error.message
          : "the OpenCode database could not be read or has an unsupported schema.",
      );
    }
  }
}

export const opencodeAdapter: Adapter = {
  agent,
  async discover() {
    const directory = join(
      process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"),
      "opencode",
    );
    const override = process.env.OPENCODE_DB;
    if (override === ":memory:") return [];
    const path =
      override && isAbsolute(override) ? override : join(directory, override || "opencode.db");
    return (await fingerprint(path)) ? [path] : [];
  },
  read: (paths, context) => orderEvents(sources(paths, context)),
  diagnose: () => "OpenCode SQLite session history",
};
