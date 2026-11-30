import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { ingestSessionLogs, streamSessionEvents } from "../src/ingest/index.js";
import {
  computeMetrics,
  computeStreamingMetrics,
  createEmptyMetrics,
} from "../src/metrics/index.js";

const canary = "private-prompt-canary@example.invalid";
const exec = promisify(execFile);
let root: string;

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), "agent-wrapped-test-"));
});

afterEach(async () => {
  await rm(root, { recursive: true, force: true });
});

function codexPrompt(timestamp: string, ordinal: number, text: string) {
  return {
    timestamp,
    ordinal,
    type: "response_item",
    payload: { type: "message", role: "user", content: [{ type: "input_text", text }] },
  };
}

describe("Phase 1 ingestion", () => {
  it("streams Codex records, counts allowlisted phrases and skips duplicate and malformed lines", async () => {
    const log = join(root, "rollout.jsonl");
    const timestamp = "2026-01-03T02:00:00";
    const prompt = codexPrompt(timestamp, 3, `Please PLEASE! Are you sure? Why? ${canary}`);
    const records = [
      { type: "session_meta", payload: { id: canary } },
      {
        type: "event_msg",
        ordinal: 1,
        payload: { type: "task_started", collaboration_mode_kind: "plan" },
      },
      codexPrompt(timestamp, 2, "<environment_context>please</environment_context>"),
      prompt,
      prompt,
      {
        timestamp: "2026-01-03T02:10:00",
        ordinal: 4,
        type: "response_item",
        payload: {
          type: "function_call",
          name: "exec_command",
          arguments: JSON.stringify({ cmd: `git commit -m "${canary}"` }),
        },
      },
      {
        timestamp: "2026-01-03T02:30:00",
        ordinal: 5,
        type: "event_msg",
        payload: { type: "task_complete" },
      },
    ];
    await writeFile(
      log,
      `${records.map((record) => JSON.stringify(record)).join("\r\n")}\r\nnull\r\n{"type":`,
    );

    const options = { logPaths: [root, log], year: 2026 };
    const ingested = await ingestSessionLogs(options);
    expect(ingested.filesScanned).toBe(1);
    expect(ingested.linesSkipped).toBe(2);
    expect(ingested.events.map(({ kind }) => kind)).toEqual(["prompt", "commit", "activity"]);
    expect(JSON.stringify(ingested.events)).not.toContain(canary);
    const metrics = await computeStreamingMetrics(streamSessionEvents(options), 2026);
    expect(metrics).toEqual(computeMetrics(ingested.events, 2026, ingested));
    expect(metrics).toMatchObject({
      sessions: 1,
      hours: 0.5,
      longestSessionMin: 30,
      activeDays: 1,
      peakHour: 2,
      afterMidnightCommits: 1,
      weekendsWorked: 1,
      avgPromptWords: 7,
      plannedFirstRate: 1,
      phrases: { please: 2, why: 1, areYouSure: 1 },
    });
    expect(JSON.stringify(metrics)).not.toContain(canary);
  });

  it("uses native Codex completions once and falls back to older turns", async () => {
    const log = join(root, "modern.jsonl");
    const timestamp = "2026-01-03T02:00:00Z";
    const completed = (ordinal: number, item: object) => ({
      timestamp,
      ordinal,
      type: "event_msg",
      payload: { type: "item_completed", item },
    });
    const call = (ordinal: number, name: string, input: string, call_id: string) => ({
      timestamp,
      ordinal,
      type: "response_item",
      payload: { type: "custom_tool_call", name, input, call_id },
    });
    const start = { type: "event_msg", payload: { type: "task_started" } };
    const records = [
      start,
      {
        ...codexPrompt(timestamp, 2, "Please continue"),
        metadata: { client_authored: false },
      },
      completed(3, {
        type: "UserMessage",
        id: "prompt",
        content: [{ type: "text", text: "Please continue" }],
      }),
      completed(4, {
        type: "UserMessage",
        id: "prompt",
        content: [{ type: "text", text: "Please continue" }],
      }),
      call(5, "functions.exec", "pnpm test", "wrapper"),
      completed(6, {
        type: "CommandExecution",
        status: "failed",
        id: "test",
        command: ["/bin/zsh", "-lc", "cd project && pnpm exec playwright test"],
      }),
      completed(7, {
        type: "CommandExecution",
        status: "completed",
        id: "read",
        command: ["/bin/sh", "-c", "cat <<'EOF'\npnpm test\nEOF"],
      }),
      call(8, "apply_patch", "*** Begin Patch\n*** Add File: path\n+new\n*** End Patch", "patch"),
      completed(9, {
        type: "FileChange",
        status: "completed",
        id: "file",
        call_id: "patch",
        changes: {
          [canary]: {
            type: "update",
            unified_diff: "--- a/path\n+++ b/path\n@@ -1 +1,2 @@\n-old\n+++new\n+line\n",
          },
          added: { type: "add", content: "a\nb\n" },
          deleted: { type: "delete", content: "removed\n" },
        },
      }),
      start,
      codexPrompt(timestamp, 11, "Why now?"),
    ];
    await writeFile(log, records.map((record) => JSON.stringify(record)).join("\n"));
    const result = await ingestSessionLogs({ logPaths: [log], year: 2026 });
    expect(result.events.map(({ kind }) => kind)).toEqual([
      "prompt",
      "test",
      "read",
      "edit",
      "prompt",
    ]);
    expect(computeMetrics(result.events, 2026, result)).toMatchObject({
      sessions: 1,
      conversations: 1,
      testRuns: 1,
      avgDiffLines: 6,
      filesPerChange: 3,
      netLines: 2,
      phrases: { please: 1, continue: 1, why: 1 },
    });
    expect(JSON.stringify(result)).not.toContain(canary);
  });

  it("recognizes Claude text blocks and tool use, and excludes tool results and timestamps outside the year", async () => {
    const log = join(root, "claude.jsonl");
    const records = [
      {
        timestamp: "2025-12-31T23:59:00",
        type: "user",
        message: { role: "user", content: "ignore me" },
      },
      {
        timestamp: "2026-01-01T00:00:00",
        type: "user",
        message: { role: "user", content: [{ type: "text", text: "Thanks, please continue." }] },
      },
      {
        timestamp: "2026-01-01T00:01:00",
        type: "assistant",
        message: {
          role: "assistant",
          content: [
            { type: "tool_use", name: "Read", input: { file_path: canary } },
            { type: "tool_use", name: "Edit", input: { file_path: canary } },
            { type: "tool_use", name: "Bash", input: { command: "pnpm test" } },
          ],
        },
      },
      {
        timestamp: "2026-01-01T00:02:00",
        type: "user",
        message: {
          role: "user",
          content: [{ type: "tool_result", content: "Please ignore this result." }],
        },
      },
      {
        timestamp: "2026-01-01T00:31:00",
        type: "user",
        message: { role: "user", content: "Sorry." },
      },
    ].map((record, index) => ({ ...record, sessionId: "claude-session", uuid: String(index) }));
    await writeFile(log, records.map((record) => JSON.stringify(record)).join("\n"));

    const { events } = await ingestSessionLogs({ logPaths: [log] });
    expect(events.map(({ kind }) => kind)).toEqual([
      "prompt",
      "prompt",
      "read",
      "edit",
      "test",
      "prompt",
    ]);
    expect(JSON.stringify(events)).not.toContain(canary);
    expect(computeMetrics(events, 2026)).toMatchObject({
      sessions: 2,
      activeDays: 1,
      longestSessionMin: 1,
      avgPromptWords: 2,
      readsBeforeEdit: 1,
      testRuns: 1,
      phrases: { please: 1, thanks: 1, continue: 1, sorry: 1 },
    });
  });

  it("keeps consecutive local dates across DST and emits privacy-safe JSON through the CLI", async () => {
    const log = join(root, "codex.jsonl");
    const records = [
      codexPrompt("2026-03-07T23:59:00-05:00", 1, `Please check ${canary}`),
      codexPrompt("2026-03-09T00:00:00-04:00", 2, "Thanks"),
      codexPrompt("2026-03-08T00:00:00-05:00", 3, "Continue"),
    ];
    await writeFile(
      log,
      [records[0], records[2], records[1]].map((record) => JSON.stringify(record)).join("\n"),
    );
    const { stdout, stderr } = await exec(
      process.execPath,
      [
        "--import",
        "tsx",
        "src/cli/index.ts",
        "stats",
        "--json",
        "--year",
        "2026",
        "--approve-agent",
        "codex",
        "--logs",
        `codex=${log}`,
      ],
      { env: { ...process.env, TZ: "America/New_York", XDG_CONFIG_HOME: root } },
    );
    expect(stderr).toBe("");
    expect(stdout).not.toContain(canary);
    expect(JSON.parse(stdout)).toMatchObject({
      sessions: 2,
      activeDays: 3,
      weekendsWorked: 2,
      longestStreakDays: 3,
      longestSessionMin: 1,
      peakHour: 0,
      phrases: { please: 1, thanks: 1, continue: 1 },
    });
  });

  it("returns empty metrics for an empty history", async () => {
    const metrics = await computeStreamingMetrics(streamSessionEvents({ logPaths: [root] }), 2026);
    expect(metrics).toEqual(createEmptyMetrics(2026));
  });
});
