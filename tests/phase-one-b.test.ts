import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { discoverSources, ingestSessionLogs } from "../src/ingest/index.js";
import { computeMetrics } from "../src/metrics/index.js";

const exec = promisify(execFile);
const sharedId = "shared-private-native-id";
const pathCanary = "PRIVATE_PATH_CANARY";
const tokenCanary = "PRIVATE_AUTH_TOKEN_CANARY";
const fixture = (agent: "codex" | "claude") => resolve("fixtures", "phase-1b", `${agent}.jsonl`);
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-wrapped-phase-1b-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function stats(...args: string[]) {
  return exec(
    process.execPath,
    ["--import", "tsx", "src/cli/index.ts", "stats", "--json", "--year", "2026", ...args],
    { env: { ...process.env, XDG_CONFIG_HOME: root, TZ: "UTC" } },
  );
}

function cursorFixture(path: string, options: { partial?: boolean; wal?: boolean } = {}) {
  const database = new DatabaseSync(path);
  if (options.wal) database.exec("PRAGMA journal_mode = WAL; PRAGMA wal_autocheckpoint = 0");
  database.exec(`
    CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value BLOB);
    CREATE TABLE account (key TEXT PRIMARY KEY, value TEXT);
  `);
  database.prepare("INSERT INTO account VALUES ('token', ?)").run(tokenCanary);
  const insert = database.prepare("INSERT INTO cursorDiskKV VALUES (?, ?)");
  insert.run("account:token", tokenCanary);
  const bubbles = [
    {
      bubbleId: "1",
      type: 1,
      text: "Why PRIVATE_PROMPT_CANARY?",
      createdAt: "2026-01-03T02:15:00Z",
    },
    {
      bubbleId: "2",
      type: 2,
      toolFormerData: { name: "read_file" },
      createdAt: "2026-01-03T02:20:00Z",
    },
    {
      bubbleId: "10",
      type: 2,
      toolFormerData: { name: "edit_file" },
      createdAt: "2026-01-03T02:20:00Z",
    },
    {
      bubbleId: "4",
      type: 2,
      createdAt: "2026-01-03T02:35:00Z",
      toolFormerData: {
        name: "run_terminal_cmd",
        params: JSON.stringify({ command: "pnpm test PRIVATE_TOOL_CANARY" }),
      },
    },
    ...(options.partial ? [{ bubbleId: "5", type: 1, text: "Please PRIVATE_UNDATED_PROMPT" }] : []),
  ];
  insert.run(
    `composerData:${sharedId}`,
    JSON.stringify({
      composerId: sharedId,
      createdAt: Date.parse("2026-01-03T02:00:00Z"),
      fullConversationHeadersOnly: bubbles.map(({ bubbleId, type }) => ({ bubbleId, type })),
      conversation: [bubbles[0]],
    }),
  );
  for (const bubble of bubbles.reverse()) {
    insert.run(`bubbleId:${sharedId}:${bubble.bubbleId}`, Buffer.from(JSON.stringify(bubble)));
  }
  insert.run("bubbleId:unrelated:1", JSON.stringify({ bubbleId: "1", type: 1, text: tokenCanary }));
  return database;
}

describe("Phase 1B", () => {
  it.each(["codex", "claude"] as const)("matches the pre-refactor %s JSON bytes", async (agent) => {
    const { stdout, stderr } = await stats(
      "--legacy-json",
      "--agent",
      agent,
      "--approve-agent",
      agent,
      "--logs",
      `${agent}=${fixture(agent)}`,
    );
    expect(stderr).toBe("");
    expect(stdout).toBe(await readFile(join("tests", "golden", `${agent}.json`), "utf8"));
  });

  it("combines agents and deduplicates replays across files and Cursor snapshots", async () => {
    const cursor = join(root, `${pathCanary}.vscdb`);
    const duplicateCursor = join(root, "replay.vscdb");
    const duplicateCodex = join(root, "replay.jsonl");
    cursorFixture(cursor).close();
    await copyFile(cursor, duplicateCursor);
    const codexRows = (await readFile(fixture("codex"), "utf8")).trimEnd().split("\n");
    await writeFile(
      duplicateCodex,
      [codexRows[0], codexRows[1], ...codexRows.slice(2).reverse()].join("\n"),
    );
    const options = [
      "--logs",
      `codex=${duplicateCodex}`,
      "--logs",
      `codex=${fixture("codex")}`,
      "--logs",
      `claude=${fixture("claude")}`,
      "--logs",
      `cursor=${cursor}`,
      "--logs",
      `cursor=${duplicateCursor}`,
    ];
    const { stdout, stderr } = await stats(
      "--archetypes",
      "--approve-agent",
      "codex",
      "--approve-agent",
      "claude",
      "--approve-agent",
      "cursor",
      ...options,
    );
    const metrics = JSON.parse(stdout);
    expect(metrics).toMatchObject({
      providers: ["claude", "codex", "cursor"],
      sessions: 3,
      activeDays: 1,
      longestStreakDays: 1,
      hours: 35 / 60,
      longestSessionMin: 20,
      plannedFirstRate: 0.5,
      afterMidnightCommits: 1,
      testRuns: 1,
      readsBeforeEdit: 1,
      phrases: { please: 1, thanks: 1, why: 1 },
      archetypes: {
        winner: "hatchling",
        runnerUp: null,
        ranking: expect.arrayContaining([
          expect.objectContaining({
            id: "architect",
            eligible: false,
            score: 0,
            availableWeight: 0.15,
            missingMetrics: ["plannedFirstRate"],
            drivers: ["testRuns"],
          }),
        ]),
      },
      coverage: {
        avgPromptWords: { codex: 1, claude: 1, cursor: 1 },
        plannedFirstRate: { codex: 1, claude: 1, cursor: 0 },
        acceptRate: { codex: 0, claude: 0, cursor: 0 },
      },
    });
    expect(metrics.unavailable).toContain("plannedFirstRate");
    for (const canary of [
      sharedId,
      tokenCanary,
      pathCanary,
      "PRIVATE_TOOL_CANARY",
      "PRIVATE_PROMPT_CANARY",
    ]) {
      expect(stdout + stderr).not.toContain(canary);
    }
    const filtered = await stats("--agent", "cursor", ...options);
    expect(JSON.parse(filtered.stdout)).toMatchObject({
      providers: ["cursor"],
      sessions: 1,
      avgPromptWords: 2,
    });
  });

  it("remembers approvals and denials without opening unapproved sources", async () => {
    const args = [
      "--logs",
      `codex=${fixture("codex")}`,
      "--logs",
      `cursor=${join(root, pathCanary)}`,
    ];
    const first = await stats(...args);
    expect(JSON.parse(first.stdout).providers).toEqual([]);
    expect(first.stderr).toContain("Detected sources awaiting permission");
    expect(first.stderr).not.toContain("could not be read");

    const approved = await stats("--approve-agent", "codex", "--deny-agent", "cursor", ...args);
    expect(JSON.parse(approved.stdout).providers).toEqual(["codex"]);
    expect(approved.stderr).toBe("");

    const remembered = await stats(...args);
    expect(remembered.stdout).toBe(approved.stdout);
    expect(remembered.stderr).toBe("");
    const revoked = await stats("--deny-agent", "codex", ...args);
    expect(JSON.parse(revoked.stdout).providers).toEqual([]);
  });

  it("applies default discovery only to approved and selected agents", async () => {
    const codex = join(root, "codex", "sessions");
    const claude = join(root, "claude", "projects");
    await mkdir(codex, { recursive: true });
    await mkdir(claude, { recursive: true });
    await copyFile(fixture("codex"), join(codex, "fixture.jsonl"));
    await copyFile(fixture("claude"), join(claude, "fixture.jsonl"));
    const args = ["--import", "tsx", "src/cli/index.ts", "stats", "--json", "--year", "2026"];
    const env = {
      ...process.env,
      XDG_CONFIG_HOME: root,
      CODEX_HOME: join(root, "codex"),
      CLAUDE_CONFIG_DIR: join(root, "claude"),
      TZ: "UTC",
    };
    const { stdout, stderr } = await exec(process.execPath, [...args, "--approve-agent", "codex"], {
      env,
    });
    expect(JSON.parse(stdout).providers).toEqual(["codex"]);
    expect(stderr).toContain("claude");
    const filtered = await exec(process.execPath, [...args, "--agent", "codex"], { env });
    expect(JSON.parse(filtered.stdout).providers).toEqual(["codex"]);
    expect(filtered.stderr).toBe("");
  });

  it("reads committed WAL data on a private snapshot and reports missing timestamps", async () => {
    const path = join(root, "history.vscdb");
    const source = cursorFixture(path, { wal: true, partial: true });
    try {
      // Leave only the main database and committed WAL at the import path.
      const importPath = join(root, "import.vscdb");
      await copyFile(path, importPath);
      await copyFile(`${path}-wal`, `${importPath}-wal`);
      const diagnostics: string[] = [];
      const options = {
        sources: [{ agent: "cursor", path: importPath } as const],
        approvedAgents: ["cursor"] as const,
        onDiagnostic: (message: string) => diagnostics.push(message),
      };
      const result = await ingestSessionLogs(options);
      expect(result.events.map(({ kind }) => kind)).toEqual(["prompt", "read", "edit", "test"]);
      expect(diagnostics.join()).toContain("lacked timestamps");
      const metrics = computeMetrics(result.events, 2026);
      expect(metrics.coverage.avgPromptWords.cursor).toBe(0);
      expect(metrics.unavailable).toContain("avgPromptWords");
      expect(metrics.activeDays).toBe(1);
      expect(metrics.testRuns).toBe(1);
      expect(await readdir(root)).not.toContain("import.vscdb-shm");
      expect(JSON.stringify(result)).not.toContain(sharedId);
      const nextRun = await ingestSessionLogs(options);
      expect(nextRun.events[0]?.sessionId).not.toBe(result.events[0]?.sessionId);
    } finally {
      source.close();
    }
  });

  it("counts wholly undated and malformed Cursor conversations against coverage", async () => {
    const path = join(root, "history.vscdb");
    const database = cursorFixture(path);
    const insert = database.prepare("INSERT INTO cursorDiskKV VALUES (?, ?)");
    insert.run("composerData:invalid", "{");
    insert.run(
      "composerData:undated",
      JSON.stringify({
        composerId: "undated",
        conversation: [{ bubbleId: "1", type: 1, text: "Please continue" }],
      }),
    );
    database.close();

    const { stdout, stderr } = await stats("--approve-agent", "cursor", "--logs", `cursor=${path}`);
    expect(stderr).toContain("lacked timestamps");
    expect(JSON.parse(stdout)).toMatchObject({
      sessions: 1,
      conversations: 1,
      avgPromptWords: 2,
      acceptRate: null,
      rejectRate: null,
      revertRate: null,
      coverage: {
        hours: { cursor: 1 / 3 },
        avgPromptWords: { cursor: 1 / 3 },
        testRuns: { cursor: 1 / 2 },
      },
      unavailable: expect.arrayContaining(["hours", "avgPromptWords", "testRuns"]),
    });
  });

  it("isolates a locked database and an unsupported database from other sources", async () => {
    const locked = join(root, `${pathCanary}-locked.vscdb`);
    const changed = join(root, `${pathCanary}-unknown.vscdb`);
    const holding = cursorFixture(locked);
    const schema = new DatabaseSync(changed);
    schema.exec("CREATE TABLE some_other_schema (value TEXT)");
    schema.close();
    try {
      holding.exec(
        "BEGIN EXCLUSIVE; UPDATE cursorDiskKV SET value = 'updated' WHERE key = 'account:token'",
      );
      const { stdout, stderr } = await stats(
        "--approve-agent",
        "cursor",
        "--approve-agent",
        "claude",
        "--logs",
        `cursor=${locked}`,
        "--logs",
        `cursor=${changed}`,
        "--logs",
        `claude=${fixture("claude")}`,
      );
      expect(JSON.parse(stdout).providers).toEqual(["claude"]);
      expect(stderr).toContain("rollback journal");
      expect(stderr).toContain("schema is unsupported");
      expect(stderr).not.toContain(pathCanary);
    } finally {
      holding.close();
    }
  });

  it("accepts an empty Cursor history and auto-discovers Antigravity IDE conversations", async () => {
    const path = join(root, "empty.vscdb");
    const db = new DatabaseSync(path);
    db.exec("CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT)");
    db.close();
    const { stdout, stderr } = await stats("--approve-agent", "cursor", "--logs", `cursor=${path}`);
    expect(JSON.parse(stdout).providers).toEqual([]);
    expect(stderr).not.toContain("cursor:");
    // Antigravity now auto-discovers IDE conversation directories; it returns paths if
    // ~/.t3/.../antigravity-acp/conversations/ exists, or [] on machines without an IDE install.
    const discovered = await discoverSources(["antigravity"]);
    expect(Array.isArray(discovered)).toBe(true);
    // Every discovered source must be for the antigravity agent.
    for (const src of discovered) {
      expect(src.agent).toBe("antigravity");
    }
  });
});
