import { ALLOWLISTED_PHRASES } from "../metrics/types.js";
import type { EventKind, EventMeta } from "./types.js";

type LogObject = Record<string, unknown>;
type Activity = { kind: EventKind; meta?: EventMeta };

export function asObject(value: unknown): LogObject | undefined {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as LogObject;
}

function contentBlocks(value: unknown): LogObject[] {
  return Array.isArray(value) ? value.flatMap<LogObject>((item) => asObject(item) ?? []) : [];
}

export function prompt(parts: string[], planMode?: boolean): Activity | undefined {
  const text = parts.join(" ").trim();
  if (!text) return;

  const phraseHits: EventMeta["phraseHits"] = {};
  for (const key of ALLOWLISTED_PHRASES) {
    const phrase = key === "areYouSure" ? "are\\s+you\\s+sure" : key;
    let hits = 0;
    const pattern = new RegExp(`\\b${phrase}\\b`, "gi");
    while (pattern.test(text)) hits += 1;
    if (hits > 0) phraseHits[key] = hits;
  }
  return {
    kind: "prompt",
    meta: {
      words: text.split(/\s+/u).length,
      phraseHits,
      ...(/^(?:first i need to|switching gears|separate question|unrelated question|new topic)\b/iu.test(
        text,
      )
        ? { topicShift: true }
        : {}),
      ...(planMode === undefined ? {} : { planMode }),
    },
  };
}

export function tool(name: unknown, command: unknown): Activity {
  switch (name) {
    case "EnterPlanMode":
    case "update_plan":
    case "functions.update_plan":
      return { kind: "tool", meta: { planMode: true } };
    case "spawn_agent":
    case "functions.spawn_agent":
      return { kind: "tool", meta: { subagentSpawn: true } };
    case "Edit":
    case "MultiEdit":
    case "Write":
    case "apply_patch":
    case "functions.apply_patch":
      return { kind: "edit" };
    case "Read":
      return { kind: "read" };
    case "Grep":
    case "Glob":
      return { kind: "search" };
    case "Bash":
    case "exec_command":
    case "functions.exec_command": {
      if (typeof command !== "string") break;
      const cmd = command.trimStart();
      if (/^git\s+commit(?:\s|$)/.test(cmd)) return { kind: "commit" };
      if (/^git\s+revert(?:\s|$)/.test(cmd)) return { kind: "revert" };
      if (
        /^(?:(?:pnpm|npm|yarn|bun)\s+(?:run\s+)?test|(?:python3?\s+-m\s+)?pytest|cargo\s+test|go\s+test)(?:\s|$)/.test(
          cmd,
        )
      ) {
        return { kind: "test" };
      }
      if (/^(?:cat|head|tail)\s/.test(cmd)) return { kind: "read" };
      if (/^(?:rg|grep|find)\s/.test(cmd)) return { kind: "search" };
      break;
    }
  }
  return { kind: "tool" };
}

function patchActivity(input: string): Activity {
  const edit: Activity = { kind: "edit" };
  const rows = input.trimEnd().split(/\r?\n/u);
  if (rows[0] !== "*** Begin Patch" || rows.at(-1) !== "*** End Patch") return edit;

  let linesAdded = 0;
  let linesRemoved = 0;
  let files = 0;
  for (const row of rows.slice(1, -1)) {
    // Delete File does not include the removed file's contents.
    if (row.startsWith("*** Delete File: ")) return edit;
    if (row.startsWith("*** Update File: ") || row.startsWith("*** Add File: ")) files += 1;
    else if (row.startsWith("+")) linesAdded += 1;
    else if (row.startsWith("-")) linesRemoved += 1;
  }
  return files > 0 ? { ...edit, meta: { files, linesAdded, linesRemoved } } : edit;
}

export function activitiesFromCodex(record: LogObject, planMode: boolean | undefined): Activity[] {
  const payload = asObject(record.payload);
  if (!payload) return [];
  if (record.type === "event_msg" && payload.type === "task_complete")
    return [{ kind: "activity" }];
  if (record.type !== "response_item") return [];

  if (payload.type === "message" && payload.role === "user") {
    const metadata = asObject(record.metadata);
    // Filter injected context wrappers and records explicitly marked as system-authored.
    if (metadata?.client_authored === false) return [];
    const parts = contentBlocks(payload.content).flatMap(({ type, text }) => {
      if (
        type !== "input_text" ||
        typeof text !== "string" ||
        /^(?:# AGENTS\.md instructions|<environment_context>|<permissions instructions>|<user_action>)/.test(
          text.trimStart(),
        )
      )
        return [];
      return [text];
    });
    const activity = prompt(parts, planMode);
    return activity ? [activity] : [];
  }
  if (payload.type === "function_call" || payload.type === "custom_tool_call") {
    if (
      payload.type === "custom_tool_call" &&
      (payload.name === "apply_patch" || payload.name === "functions.apply_patch") &&
      typeof payload.input === "string"
    ) {
      return [patchActivity(payload.input)];
    }
    let args: LogObject | undefined;
    if (
      (payload.name === "exec_command" || payload.name === "functions.exec_command") &&
      typeof payload.arguments === "string"
    ) {
      try {
        args = asObject(JSON.parse(payload.arguments));
      } catch {
        // A partial tool call still counts as generic tool activity.
      }
    }
    return [tool(payload.name, args?.cmd)];
  }
  return [];
}

export function activitiesFromClaude(record: LogObject): Activity[] {
  if (
    record.isSidechain === true ||
    record.isMeta === true ||
    record.isCompactSummary === true ||
    record.isApiErrorMessage === true
  )
    return [];

  const message = asObject(record.message);
  if (!message) return [];
  const blocks = contentBlocks(message.content);
  if (record.type === "user" && message.role === "user") {
    // Claude puts tool results in user-role records as part of the tool protocol.
    if (blocks.some((block) => block.type === "tool_result")) return [];
    const parts =
      typeof message.content === "string"
        ? [message.content]
        : blocks.flatMap(({ type, text }) =>
            type === "text" && typeof text === "string" ? [text] : [],
          );
    const activity = prompt(
      parts,
      typeof record.permissionMode === "string" ? record.permissionMode === "plan" : undefined,
    );
    return activity ? [activity] : [];
  }
  if (record.type === "assistant" && message.role === "assistant") {
    const calls = blocks.flatMap((block) =>
      block.type === "tool_use" ? [tool(block.name, asObject(block.input)?.command)] : [],
    );
    if (calls.length > 0) return calls;
    if (blocks.some((block) => block.type === "text")) return [{ kind: "activity" }];
  }
  return [];
}
