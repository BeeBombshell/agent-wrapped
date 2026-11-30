import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ingestSessionLogs } from "../src/ingest/index.js";
import { computeMetrics } from "../src/metrics/index.js";

const nativeId = "b39b3f86-a4d2-4851-8a82-dc2137a616d2";
const canary = "PRIVATE_ANTIGRAVITY_CANARY";
const start = Date.parse("2026-01-03T02:15:00Z") / 1000;
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-wrapped-antigravity-test-"));
});
afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function varint(value: number): Buffer {
  const bytes = [];
  while (value >= 128) {
    bytes.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function field(number: number, value: number | string | Buffer): Buffer {
  if (typeof value === "number") return Buffer.concat([varint(number * 8), varint(value)]);
  const bytes = Buffer.from(value);
  return Buffer.concat([varint(number * 8 + 2), varint(bytes.length), bytes]);
}

function fixture(path: string) {
  const database = new DatabaseSync(path);
  database.exec(`
    CREATE TABLE trajectory_meta (trajectory_id TEXT PRIMARY KEY, cascade_id TEXT, trajectory_type INTEGER, source INTEGER);
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, step_format INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE account (key TEXT PRIMARY KEY, value TEXT);
  `);
  database.prepare("INSERT INTO trajectory_meta VALUES ('root', ?, 4, 17)").run(nativeId);
  database.prepare("INSERT INTO account VALUES ('token', ?)").run(canary);
  const insert = database.prepare("INSERT INTO steps VALUES (?, ?, 0, ?, ?, ?)");
  const add = (idx: number, type: number, seconds?: number, name?: string, status = 3) => {
    const timestamp = seconds === undefined ? Buffer.alloc(0) : field(1, field(1, seconds));
    const tool = name
      ? field(4, Buffer.concat([field(2, name), field(3, canary)]))
      : Buffer.alloc(0);
    const payload =
      type === 14 ? field(19, field(2, `Please read ${canary}`)) : Buffer.from(canary);
    insert.run(idx, type, status, Buffer.concat([timestamp, tool]), payload);
  };
  return { database, add };
}

function stats(...args: string[]) {
  return promisify(execFile)(
    process.execPath,
    ["--import", "tsx", "src/cli/index.ts", "stats", "--json", "--year", "2026", ...args],
    { env: { ...process.env, XDG_CONFIG_HOME: root, TZ: "UTC", NODE_NO_WARNINGS: "1" } },
  );
}

describe("Antigravity CLI import", () => {
  it("requires consent and deduplicates ordered events across explicit database sources", async () => {
    const directory = join(root, "conversations");
    await mkdir(directory);
    const original = join(directory, `${nativeId}.db`);
    const replay = join(root, `${canary}.db`);
    const { database, add } = fixture(original);
    add(4, 15, start + 60);
    add(3, 132, start + 40, "edit_file");
    add(2, 132, start + 30, "edit_file", 7);
    add(1, 132, start + 20, "read_file");
    add(0, 14, start);
    database.close();
    await copyFile(original, replay);

    const args = ["--logs", `antigravity=${directory}`, "--logs", `antigravity=${replay}`];
    const pending = await stats(...args);
    expect(JSON.parse(pending.stdout).providers).toEqual([]);
    expect(pending.stderr).toContain("awaiting permission");
    const { stdout, stderr } = await stats("--approve-agent", "antigravity", ...args);
    expect(stderr).toBe("");
    expect(JSON.parse(stdout)).toMatchObject({
      providers: ["antigravity"],
      sessions: 1,
      hours: 1 / 60,
      avgPromptWords: 3,
      phrases: { please: 1 },
    });
    const result = await ingestSessionLogs({
      approvedAgents: ["antigravity"],
      sources: [original, replay].map((path) => ({ agent: "antigravity", path })),
    });
    expect(result.events.map(({ kind }) => kind)).toEqual([
      "prompt",
      "read",
      "tool",
      "edit",
      "activity",
    ]);
    expect(JSON.stringify(result)).not.toMatch(new RegExp(`${nativeId}|${canary}`));
    expect(stdout).not.toContain(canary);
    expect(await readdir(directory)).toEqual([`${nativeId}.db`]);

    const combined = await stats(
      "--approve-agent",
      "codex",
      "--logs",
      "codex=fixtures/phase-1b/codex.jsonl",
      ...args,
    );
    expect(JSON.parse(combined.stdout)).toMatchObject({
      providers: ["antigravity", "codex"],
      sessions: 2,
      activeDays: 1,
      hours: 20 / 60,
      readsBeforeEdit: 1,
    });
  });

  it("isolates incomplete, locked, and changed databases and accepts empty histories", async () => {
    const incomplete = join(root, "incomplete.db");
    const { database, add } = fixture(incomplete);
    add(0, 14);
    add(1, 132, start, "run_command");
    add(2, 15, start + 30);
    database.close();
    const locked = join(root, `${canary}-locked.db`);
    const holding = fixture(locked).database;
    const empty = join(root, "empty.db");
    fixture(empty).database.close();
    const changed = join(root, `${canary}-changed.db`);
    const oldSchema = fixture(changed).database;
    oldSchema.exec("ALTER TABLE steps RENAME COLUMN metadata TO unknown");
    oldSchema.close();

    try {
      holding.exec("BEGIN EXCLUSIVE; UPDATE account SET value = 'pending'");
      const diagnostics: string[] = [];
      const result = await ingestSessionLogs({
        approvedAgents: ["antigravity"],
        sources: [empty, locked, changed, incomplete].map((path) => ({
          agent: "antigravity",
          path,
        })),
        onDiagnostic: (message) => diagnostics.push(message),
      });
      expect(result.events.map(({ kind }) => kind)).toEqual(["tool", "activity"]);
      expect(computeMetrics(result.events, 2026).unavailable).toEqual(
        expect.arrayContaining(["avgPromptWords", "hours", "testRuns"]),
      );
      expect(diagnostics).toHaveLength(4);
      expect(diagnostics.join()).toContain("rollback journal");
      expect(diagnostics.join()).toContain("unsupported schema");
      expect(diagnostics.join()).toContain("lacked timestamps");
      expect(diagnostics.join()).not.toContain(canary);
    } finally {
      holding.close();
    }
  });
});
