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

export function cliTool(name: unknown, command: unknown): Activity {
  switch (name) {
    case "edit":
    case "write":
    case "create":
    case "multiedit":
      return { kind: "edit" };
    case "read":
    case "view":
      return { kind: "read" };
    case "grep":
    case "glob":
      return { kind: "search" };
    case "bash":
    case "powershell":
      return tool("Bash", command);
    default:
      return tool(name, command);
  }
}

function classifyCodexCommand(command: string): Activity {
  const cmd = command.trimStart();
  if (
    /^(?:(?:pnpm|npm|yarn|bun)\s+(?:exec\s+|run\s+|x\s+)?|npx\s+)?(?:vitest|playwright\s+test)(?:\s|$)/u.test(
      cmd,
    )
  )
    return { kind: "test" };
  return tool("exec_command", cmd);
}

// Commands remain local to the adapter. Classify argv directly when the log provides it.
function codexCommand(command: unknown): Activity {
  if (Array.isArray(command) && command.every((arg) => typeof arg === "string")) {
    const executable = command[0]?.split("/").at(-1) ?? "";
    if (/^(?:bash|zsh|sh)$/u.test(executable) && /^-[il]*c[il]*$/u.test(command[1] ?? "")) {
      command = command[2];
    } else {
      return classifyCodexCommand([executable, ...command.slice(1)].join(" "));
    }
  }
  if (typeof command !== "string") return { kind: "tool" };
  const shell = command.match(
    /^\s*(?:[\w./-]*\/)?(?:bash|zsh|sh)\s+-[il]*c[il]*\s+(["'])([\s\S]*)\1\s*$/u,
  );
  const script = shell?.[2] ?? command;

  // Ignore operators inside quotes and stop before a here-document's data.
  const tokens =
    script.match(/"(?:\\.|[^"\\])*"|'[^']*'|\\.|&&|\|\||<<|[;|\n]|[^"'\\;&|<\n]+/gu) ?? [];
  let segment = "";
  let first: Activity | undefined;
  for (const token of [...tokens, ";"]) {
    if (!/^(?:&&|\|\||<<|[;|\n])$/u.test(token)) {
      segment += token;
      continue;
    }
    const activity = classifyCodexCommand(segment);
    if (activity.kind === "test") return activity;
    if (activity.kind !== "tool") first ??= activity;
    if (token === "<<") break;
    segment = "";
  }
  return first ?? { kind: "tool" };
}

function completedFileChange(value: unknown): Activity {
  const changes = asObject(value);
  if (!changes || !Object.keys(changes).length) return { kind: "edit" };
  let linesAdded = 0;
  let linesRemoved = 0;
  for (const value of Object.values(changes)) {
    const change = asObject(value);
    if (change?.type === "update" && typeof change.unified_diff === "string") {
      let inHunk = false;
      for (const line of change.unified_diff.split(/\r?\n/u)) {
        if (line.startsWith("@@ ")) inHunk = true;
        else if (inHunk && line.startsWith("+")) linesAdded += 1;
        else if (inHunk && line.startsWith("-")) linesRemoved += 1;
      }
    } else if (
      (change?.type === "add" || change?.type === "delete") &&
      typeof change.content === "string"
    ) {
      const lines = change.content
        ? change.content.replace(/\r?\n$/u, "").split(/\r?\n/u).length
        : 0;
      if (change.type === "add") linesAdded += lines;
      else linesRemoved += lines;
    } else {
      return { kind: "edit" };
    }
  }
  return { kind: "edit", meta: { files: Object.keys(changes).length, linesAdded, linesRemoved } };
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

export function activitiesFromCodex(
  record: LogObject,
  planMode: boolean | undefined,
  legacy = false,
): Activity[] {
  const payload = asObject(record.payload);
  if (!payload) return [];
  if (record.type === "event_msg" && payload.type === "task_complete")
    return [{ kind: "activity" }];
  if (!legacy && record.type === "event_msg" && payload.type === "item_completed") {
    const item = asObject(payload.item);
    if (item?.type === "UserMessage") {
      const parts = contentBlocks(item.content).flatMap(({ type, text }) =>
        type === "text" && typeof text === "string" ? [text] : [],
      );
      return [prompt(parts, planMode) ?? { kind: "activity" }];
    }
    if (
      item?.type === "CommandExecution" &&
      (item.status === "completed" || item.status === "failed")
    ) {
      return [codexCommand(item.command)];
    }
    if (item?.type === "FileChange") {
      if (item.status === "completed") return [completedFileChange(item.changes)];
      if (item.status === "failed") return [{ kind: "tool" }];
    }
  }
  if (record.type !== "response_item") return [];

  if (payload.type === "message" && payload.role === "user") {
    const metadata = asObject(record.metadata);
    // Filter injected context wrappers and records explicitly marked as system-authored.
    const retained = asObject(metadata?.retained_source);
    if (metadata?.client_authored === false && (legacy || typeof retained?.id !== "string"))
      return [];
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
    if (!legacy && args?.cmd !== undefined) return [codexCommand(args.cmd)];
    if (
      !legacy &&
      (payload.name === "exec" || payload.name === "functions.exec") &&
      typeof payload.input === "string" &&
      /^\s*(?:cd|git|pnpm|npm|yarn|bun|npx|vitest|playwright|pytest|cargo|go|bash|zsh|sh|cat|head|tail|rg|grep|find)\s/u.test(
        payload.input,
      )
    )
      return [codexCommand(payload.input)];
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
