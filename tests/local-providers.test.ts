import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { afterEach, beforeEach, expect, it } from "vitest";
import { ingestSessionLogs, type LogSource } from "../src/ingest/index.js";

const exec = promisify(execFile);
const privateId = "PRIVATE_NATIVE_SESSION_ID";
const privateText = "PRIVATE_SESSION_CONTENT";
const start = Date.parse("2026-06-03T12:00:00Z");
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-wrapped-local-providers-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function stats(environment: NodeJS.ProcessEnv, ...args: string[]) {
  return exec(
    process.execPath,
    ["--import", "tsx", "src/cli/index.ts", "stats", "--json", "--year", "2026", ...args],
    { env: { ...process.env, TZ: "UTC", XDG_CONFIG_HOME: root, ...environment } },
  );
}

function ingest(sources: LogSource[]) {
  return ingestSessionLogs({
    sources,
    approvedAgents: [...new Set(sources.map(({ agent }) => agent))],
  });
}

it("discovers Copilot sessions and counts streamed tools once across duplicate imports", async () => {
  const directory = join(root, "session-state", privateId);
  await mkdir(directory, { recursive: true });
  await mkdir(join(root, "session-state", "empty-session"));
  const log = join(directory, "events.jsonl");
  const replay = join(root, "copy.jsonl");
  const event = (type: string, seconds: number, data: unknown, id = `${type}:${seconds}`) =>
    JSON.stringify({ type, id, timestamp: new Date(start + seconds * 1000).toISOString(), data });
  await writeFile(
    log,
    [
      event("session.start", 0, { sessionId: privateId }),
      event("user.message", 5, { content: `Please test ${privateText}` }),
      event("tool.execution_start", 15, {
        toolCallId: "one",
        toolName: "bash",
        arguments: { command: `pnpm test ${privateText}` },
      }),
      event(
        "tool.execution_start",
        15,
        {
          toolCallId: "one",
          toolName: "bash",
          arguments: { command: `pnpm test ${privateText}` },
        },
        "reissued",
      ),
      event("tool.execution_complete", 30, { toolCallId: "one", result: privateText }),
      event("tool.execution_complete", 30, { toolCallId: "one", result: privateText }, "replayed"),
      event("assistant.message", 65, { content: privateText }),
    ].join("\n"),
  );
  await copyFile(log, replay);

  const pending = await stats({ COPILOT_HOME: root }, "--agent", "copilot");
  expect(JSON.parse(pending.stdout).providers).toEqual([]);
  expect(pending.stderr).toContain("awaiting permission");

  const discovered = await stats(
    { COPILOT_HOME: root },
    "--agent",
    "copilot",
    "--approve-agent",
    "copilot",
  );
  expect(JSON.parse(discovered.stdout)).toMatchObject({
    providers: ["copilot"],
    conversations: 1,
    hours: 1 / 60,
    avgPromptWords: 3,
    testRuns: 1,
  });
  expect(discovered.stdout + discovered.stderr).not.toMatch(
    new RegExp(`${privateId}|${privateText}`),
  );

  const stateHome = join(root, "xdg-state");
  const ideHistory = join(stateHome, ".copilot", "session-state", privateId);
  await mkdir(ideHistory, { recursive: true });
  await copyFile(log, join(ideHistory, "events.jsonl"));
  const ideEnvironment = { HOME: root, XDG_STATE_HOME: stateHome, COPILOT_HOME: "" };
  const fromIde = await stats(ideEnvironment, "--agent", "copilot");
  expect(JSON.parse(fromIde.stdout)).toEqual(JSON.parse(discovered.stdout));

  const missing = await stats(
    { ...ideEnvironment, COPILOT_HOME: join(root, "missing") },
    "--agent",
    "copilot",
  );
  expect(JSON.parse(missing.stdout).providers).toEqual([]);
  expect(missing.stderr).toContain("No local GitHub Copilot session logs found");
  expect(missing.stderr).toContain("--logs copilot=<path>");

  const result = await ingest(
    [join(root, "session-state"), directory, replay].map((path) => ({ agent: "copilot", path })),
  );
  expect(result.events.map(({ kind }) => kind)).toEqual(["prompt", "test", "activity", "activity"]);
  expect(result.filesScanned).toBe(2);
  expect(result.missing).toBeUndefined();
  expect(JSON.stringify(result)).not.toMatch(new RegExp(`${privateId}|${privateText}`));
});

it("reads migrated OpenCode messages once and keeps legacy-only and split tool rows", async () => {
  const path = join(root, "opencode.db");
  const db = new DatabaseSync(path);
  try {
    db.exec(`
      CREATE TABLE message (id TEXT PRIMARY KEY, session_id TEXT, time_created INTEGER, data TEXT);
      CREATE TABLE part (id TEXT PRIMARY KEY, message_id TEXT, time_created INTEGER, data TEXT);
      CREATE TABLE session_message (id TEXT PRIMARY KEY, session_id TEXT, type TEXT, time_created INTEGER, data TEXT);
      CREATE TABLE session_part (message_id TEXT, ordinal INTEGER, time_created INTEGER, data TEXT);
      CREATE TABLE credential (secret TEXT);
    `);
    db.prepare("INSERT INTO credential VALUES (?)").run(privateText);
    const oldMessage = db.prepare("INSERT INTO message VALUES (?, ?, ?, ?)");
    const oldPart = db.prepare("INSERT INTO part VALUES (?, ?, ?, ?)");
    const currentMessage = db.prepare("INSERT INTO session_message VALUES (?, ?, ?, ?, ?)");
    const currentPart = db.prepare("INSERT INTO session_part VALUES (?, ?, ?, ?)");
    oldMessage.run("m1", privateId, start, JSON.stringify({ role: "user" }));
    oldPart.run("p1", "m1", start, JSON.stringify({ type: "text", text: "superseded words here" }));
    currentMessage.run(
      "m1",
      privateId,
      "user",
      start,
      JSON.stringify({ text: `Please ${privateText}` }),
    );
    oldMessage.run("m2", privateId, start + 15_000, JSON.stringify({ role: "user" }));
    oldPart.run(
      "p2",
      "m2",
      start + 15_000,
      JSON.stringify({ type: "text", synthetic: true, text: privateText }),
    );
    oldPart.run(
      "p3",
      "m2",
      start + 15_000,
      JSON.stringify({ type: "text", text: "Please continue" }),
    );
    currentMessage.run(
      "m3",
      privateId,
      "assistant",
      start + 20_000,
      JSON.stringify({
        time: { completed: start + 60_000 },
        content: [{ type: "text", text: privateText }],
      }),
    );
    currentPart.run(
      "m3",
      0,
      start + 30_000,
      JSON.stringify({
        type: "tool",
        id: "edit-call",
        name: "edit",
        time: { created: start + 25_000, ran: start + 30_000, completed: start + 40_000 },
        state: { status: "completed", input: { filePath: privateText } },
      }),
    );
    oldMessage.run("m4", privateId, start + 50_000, JSON.stringify({ role: "assistant" }));
    oldPart.run(
      "p4",
      "m4",
      start + 55_000,
      JSON.stringify({
        type: "tool",
        callID: "test-call",
        tool: "bash",
        state: { status: "completed", input: { command: `pnpm test ${privateText}` } },
      }),
    );
  } finally {
    db.close();
  }

  const { stdout, stderr } = await stats(
    { OPENCODE_DB: path },
    "--agent",
    "opencode",
    "--approve-agent",
    "opencode",
  );
  expect(JSON.parse(stdout)).toMatchObject({
    providers: ["opencode"],
    conversations: 1,
    hours: 1 / 60,
    avgPromptWords: 2,
    phrases: { please: 2 },
    testRuns: 1,
  });
  expect(stdout + stderr).not.toMatch(new RegExp(`${privateId}|${privateText}`));

  const result = await ingest([{ agent: "opencode", path }]);
  expect(result.events.map(({ kind }) => kind)).toEqual([
    "prompt",
    "prompt",
    "activity",
    "edit",
    "activity",
    "activity",
    "test",
    "activity",
  ]);
  expect(JSON.stringify(result)).not.toMatch(new RegExp(`${privateId}|${privateText}`));
});

it("surfaces unreadable sources in coverage without exposing their paths", async () => {
  const path = join(root, privateText);
  const { stdout, stderr } = await stats(
    {},
    "--approve-agent",
    "opencode",
    "--logs",
    `opencode=${path}`,
    "--approve-agent",
    "copilot",
    "--logs",
    `copilot=${path}`,
  );
  expect(JSON.parse(stdout)).toMatchObject({
    providers: [],
    coverage: { hours: { copilot: 0, opencode: 0 } },
  });
  expect(stderr).toContain("opencode:");
  expect(stderr).toContain("copilot:");
  expect(stderr).not.toContain(privateText);
});
