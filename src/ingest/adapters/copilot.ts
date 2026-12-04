import { createReadStream } from "node:fs";
import { readdir, realpath, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { type Adapter, hashId, type ReadContext, recordLoss, timestamp } from "../adapter.js";
import { orderEvents } from "../order.js";
import { asObject, cliTool, prompt } from "../records.js";
import type { NormalizedEvent } from "../types.js";

const agent = "copilot";
const eventFile = "events.jsonl";

async function statIfPresent(path: string) {
  try {
    return await stat(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

async function* sessionFiles(path: string): AsyncGenerator<string> {
  const info = await stat(path);
  if (info.isFile() && path.endsWith(".jsonl")) {
    yield path;
    return;
  }
  if (!info.isDirectory()) return;

  const entries = await readdir(path, { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name === eventFile)) {
    yield join(path, eventFile);
    return;
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = join(path, entry.name, eventFile);
    if ((await statIfPresent(candidate))?.isFile()) yield candidate;
  }
}

async function* readFile(
  path: string,
  context: ReadContext,
): AsyncGenerator<{ event: NormalizedEvent; position: number; id?: string }> {
  const input = createReadStream(path);
  const lines = createInterface({ input, crlfDelay: Infinity });
  let nativeSession = basename(path) === eventFile ? dirname(path) : path;
  let malformed = 0;
  let recognized = false;
  let position = 0;
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
      position += 1;
      let record: ReturnType<typeof asObject>;
      try {
        record = asObject(JSON.parse(line));
      } catch {
        // A malformed or partially written line does not prevent reading later records.
      }
      if (typeof record?.type !== "string") {
        recordLoss(context, agent);
        malformed += 1;
        continue;
      }
      if (record.ephemeral === true) continue;
      const data = asObject(record.data);
      if (record.type === "session.start") {
        recognized = true;
        if (typeof data?.sessionId === "string" && data.sessionId) nativeSession = data.sessionId;
        continue;
      }

      let activity: ReturnType<typeof cliTool> = { kind: "activity" };
      let nativeId = typeof record.id === "string" ? record.id : undefined;
      switch (record.type) {
        case "user.message": {
          const content = data?.content;
          activity = (typeof content === "string" ? prompt([content]) : undefined) ?? {
            kind: "prompt",
          };
          if (typeof content !== "string") recordLoss(context, agent, ["prompts"]);
          break;
        }
        case "tool.execution_start": {
          const args = asObject(data?.arguments);
          activity = cliTool(data?.toolName, args?.command);
          if (typeof data?.toolCallId === "string") nativeId = `tool:${data.toolCallId}`;
          break;
        }
        case "tool.execution_complete":
          if (typeof data?.toolCallId === "string") nativeId = `complete:${data.toolCallId}`;
          break;
        case "assistant.message":
        case "assistant.turn_end":
          break;
        default:
          continue;
      }
      recognized = true;

      const ts = timestamp(record.timestamp);
      if (ts === undefined) {
        const gaps =
          activity.kind === "prompt"
            ? (["timing", "prompts"] as const)
            : activity.kind === "activity"
              ? (["timing"] as const)
              : (["timing", "tools"] as const);
        recordLoss(context, agent, gaps);
        malformed += 1;
        continue;
      }
      if (context.year !== undefined && new Date(ts).getFullYear() !== context.year) continue;

      const sessionId = hashId(context, agent, nativeSession);
      yield {
        event: { provider: agent, sessionId, ts, ...activity },
        position,
        ...(nativeId === undefined
          ? {}
          : { id: hashId(context, agent, JSON.stringify([sessionId, nativeId])) }),
      };
    }
    context.report.filesScanned += 1;
  } finally {
    lines.close();
    input.destroy();
  }
  if (malformed) {
    context.report.linesSkipped += malformed;
    context.diagnose("some session records were incomplete or malformed.");
  }
  if (!recognized) recordLoss(context, agent);
}

async function* sources(paths: readonly string[], context: ReadContext) {
  const visited = new Set<string>();
  for (const path of paths) {
    try {
      let found = false;
      for await (const file of sessionFiles(path)) {
        found = true;
        try {
          const source = await realpath(file);
          if (visited.has(source)) continue;
          visited.add(source);
          yield* readFile(source, context);
        } catch {
          recordLoss(context, agent);
          context.diagnose("a session event log could not be read.");
        }
      }
      if (!found) {
        recordLoss(context, agent);
        context.diagnose("no session event logs were found in an approved source.");
      }
    } catch {
      recordLoss(context, agent);
      context.diagnose("an approved history source could not be read.");
    }
  }
}

export const copilotAdapter: Adapter = {
  agent,
  async discover() {
    const { COPILOT_HOME, XDG_STATE_HOME } = process.env;
    const homes = COPILOT_HOME
      ? [COPILOT_HOME]
      : new Set([join(homedir(), ".copilot"), join(XDG_STATE_HOME || homedir(), ".copilot")]);
    const paths = [];
    for (const home of homes) {
      const root = join(home, "session-state");
      if (!(await statIfPresent(root))?.isDirectory()) continue;
      for await (const path of sessionFiles(root)) paths.push(path);
    }
    return paths;
  },
  read: (paths, context) => orderEvents(sources(paths, context)),
  diagnose: () => "GitHub Copilot CLI session event logs",
};
