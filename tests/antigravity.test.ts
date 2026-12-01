import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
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

function fixture(path: string, options: { id?: string; text?: string; source?: number } = {}) {
  const database = new DatabaseSync(path);
  database.exec(`
    CREATE TABLE trajectory_meta (trajectory_id TEXT PRIMARY KEY, cascade_id TEXT, trajectory_type INTEGER, source INTEGER);
    CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, step_format INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    CREATE TABLE account (key TEXT PRIMARY KEY, value TEXT);
  `);
  database
    .prepare("INSERT INTO trajectory_meta VALUES ('root', ?, 4, ?)")
    .run(options.id ?? nativeId, options.source ?? 17);
  database.prepare("INSERT INTO account VALUES ('token', ?)").run(canary);
  const insert = database.prepare("INSERT INTO steps VALUES (?, ?, 0, ?, ?, ?)");
  const add = (idx: number, type: number, seconds?: number, name?: string, status = 3) => {
    const timestamp = seconds === undefined ? Buffer.alloc(0) : field(1, field(1, seconds));
    const tool = name
      ? field(4, Buffer.concat([field(2, name), field(3, canary)]))
      : Buffer.alloc(0);
    const payload =
      type === 14
        ? field(19, field(2, options.text ?? `Please read ${canary}`))
        : Buffer.from(canary);
    insert.run(idx, type, status, Buffer.concat([timestamp, tool]), payload);
  };
  return { database, add };
}

function stats(...args: string[]) {
  return promisify(execFile)(
    process.execPath,
    ["--import", "tsx", "src/cli/index.ts", "stats", "--json", "--year", "2026", ...args],
    {
      env: { ...process.env, HOME: root, XDG_CONFIG_HOME: root, TZ: "UTC", NODE_NO_WARNINGS: "1" },
    },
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
      providers: ["antigravity-cli"],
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
      providers: ["antigravity-cli", "codex"],
      sessions: 2,
      activeDays: 1,
      hours: 20 / 60,
      readsBeforeEdit: 1,
    });
  });

  it("reports Antigravity surfaces separately and strips T3 wrapper text", async () => {
    const dir = join(root, "antigravity-acp", "conversations");
    await mkdir(dir, { recursive: true });
    const idePath = join(dir, `${nativeId}.db`);
    const ide = fixture(idePath, {
      text: `<t3_code_instructions>Please continue ${canary}</t3_code_instructions>
<user_request>Thanks for helping <assistant_citations>Why continue?</assistant_citations></user_request>
<runtime_info>please continue</runtime_info><workspace_folders>why</workspace_folders>`,
    });
    ide.add(0, 14, start);
    ide.add(1, 15, start + 60);
    ide.database.close();

    const cliPath = join(root, "cli.db");
    const cli = fixture(cliPath, { id: "c39b3f86-a4d2-4851-8a82-dc2137a616d2" });
    cli.add(0, 14, start);
    cli.add(1, 15, start + 60);
    cli.database.close();

    const duplicate = join(root, "ide-copy.db");
    await copyFile(idePath, duplicate);
    const { stdout } = await stats(
      "--approve-agent",
      "antigravity",
      "--logs",
      `antigravity=${duplicate}`,
      "--logs",
      `antigravity=${cliPath}`,
      "--logs",
      `antigravity=${dir}`,
    );
    expect(JSON.parse(stdout)).toMatchObject({
      providers: ["antigravity-cli", "antigravity-ide"],
      coverage: { avgPromptWords: { "antigravity-cli": 1, "antigravity-ide": 1 } },
      sessions: 2,
      conversations: 2,
      activeDays: 1,
      hours: 1 / 60,
      avgPromptWords: 3,
      phrases: { please: 1, thanks: 1, continue: 0, why: 0 },
    });
    expect(stdout).not.toContain(canary);
  });

  it("discovers standalone IDE history without silently expanding old approvals", async () => {
    const directory = join(root, ".gemini", "antigravity", "conversations");
    await mkdir(directory, { recursive: true });
    const conversations = [
      [1, nativeId],
      [22, "c39b3f86-a4d2-4851-8a82-dc2137a616d2"],
    ] as const;
    for (const [source, id] of conversations) {
      const { database, add } = fixture(join(directory, `${id}.db`), { source, id });
      add(0, 14, start);
      add(1, 90, start + 15);
      add(2, 15, start + 60);
      database.close();
    }

    const args = ["--logs", `antigravity=${directory}`];
    const pending = await stats(...args);
    expect(JSON.parse(pending.stdout).providers).toEqual([]);
    expect(pending.stderr).toContain("awaiting permission");

    const consent = join(root, "agent-wrapped", "consent");
    await mkdir(consent, { recursive: true });
    await writeFile(join(consent, "antigravity"), "allow\n");
    const automatic = await stats("--agent", "antigravity");
    expect(JSON.parse(automatic.stdout).providers).toEqual([]);
    expect(automatic.stderr).toContain("Antigravity IDE (experimental)");
    expect(automatic.stderr).not.toContain("tool coverage is incomplete");

    const { stdout, stderr } = await stats(
      "--agent",
      "antigravity",
      "--approve-agent",
      "antigravity",
    );
    expect(JSON.parse(stdout)).toMatchObject({
      providers: ["antigravity-standalone-ide"],
      conversations: 2,
      hours: 1 / 60,
      avgPromptWords: 3,
      coverage: {
        avgPromptWords: { "antigravity-standalone-ide": 1 },
        readsBeforeEdit: { "antigravity-standalone-ide": 0 },
      },
    });
    expect(stderr.trim().split("\n")).toHaveLength(1);
    expect(stderr).toContain("tool coverage is incomplete");
    expect(stdout + stderr).not.toMatch(new RegExp(`${nativeId}|${canary}`));
    const remembered = await stats("--agent", "antigravity");
    expect(remembered.stdout).toEqual(stdout);
    const explicit = await stats(...args);
    expect(explicit.stdout).toEqual(stdout);
    const revoked = await stats("--agent", "antigravity", "--deny-agent", "antigravity");
    expect(JSON.parse(revoked.stdout).providers).toEqual([]);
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
