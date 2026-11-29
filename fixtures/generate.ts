import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { ARCHETYPE_IDS, type ArchetypeId } from "../src/archetypes/types.js";

const profiles = {
  "night-owl": { hour: 2, commands: ["git commit -m synthetic"] },
  speedrunner: { prompt: "Fix it", minutes: 1, commands: ["git status"] },
  skeptic: { prompt: "Are you sure? Why? Please check again.", rejects: 4 },
  architect: {
    plan: true,
    prompt: "Please outline the design, tradeoffs, and rollout before changes.",
  },
  surgeon: { commands: ["apply_patch", "pnpm test", "git commit -m synthetic"] },
  delegator: { spawns: 3, minutes: 24 },
  streaker: { sessions: 24, spacingDays: 1 },
  diplomat: { prompt: "Please check this. Thanks! Sorry, please continue." },
  detective: { commands: ["rg needle", "cat sample.ts", "cat test.ts", "apply_patch"] },
  refactorer: { commands: ["apply_patch", "apply_patch", "apply_patch", "pnpm test"] },
  "vibe-coder": { prompt: "Make it pop! Please continue.", minutes: 3 },
  "yak-shaver": {
    prompt: "First I need to fix these unrelated checks.",
    commands: ["pnpm test", "rg config", "cat manifest.json", "git status"],
  },
  hatchling: { sessions: 1, commands: [] },
} satisfies Record<ArchetypeId, Profile>;

interface Profile {
  sessions?: number;
  spacingDays?: number;
  hour?: number;
  prompt?: string;
  plan?: boolean;
  rejects?: number;
  spawns?: number;
  minutes?: number;
  commands?: string[];
}

const { values } = parseArgs({
  options: { out: { type: "string", default: "fixtures/generated" } },
});
const root = values.out;
await mkdir(root, { recursive: true });

for (const archetype of ARCHETYPE_IDS) {
  const profile: Profile = profiles[archetype];
  const directory = join(root, archetype);
  await mkdir(directory, { recursive: true });

  const lines: string[] = [];
  let ordinal = 0;
  for (let day = 0; day < (profile.sessions ?? 12); day += 1) {
    // Use UTC timestamps so generation is identical on every machine.
    const start = Date.UTC(2026, 0, 2 + day * (profile.spacingDays ?? 2), profile.hour ?? 14);
    const sessionId =
      "00000000-0000-4000-8000-" +
      String(ARCHETYPE_IDS.indexOf(archetype) * 100 + day).padStart(12, "0");
    const record = (seconds: number, type: string, payload: object) => {
      const timestamp = new Date(start + seconds * 1000).toISOString();
      lines.push(JSON.stringify({ timestamp, ordinal: ordinal++, type, payload }));
    };
    record(0, "session_meta", { id: sessionId, source: "cli" });
    record(0, "event_msg", {
      type: "task_started",
      turn_id: sessionId,
      collaboration_mode_kind: profile.plan ? "plan" : "default",
    });
    record(0, "response_item", {
      type: "message",
      role: "user",
      content: [
        { type: "input_text", text: profile.prompt ?? "Please inspect synthetic-canary-prompt." },
      ],
    });

    const call = (second: number, name: string, args: object, output = "completed") => {
      const callId = `call-${ordinal}`;
      record(second, "response_item", {
        type: "function_call",
        name,
        call_id: callId,
        arguments: JSON.stringify(args),
      });
      record(second + 1, "response_item", {
        type: "function_call_output",
        call_id: callId,
        output,
      });
    };
    let second = 2;
    for (const command of profile.commands ?? ["git status"]) {
      if (command === "apply_patch") {
        record(second, "response_item", {
          type: "custom_tool_call",
          name: "apply_patch",
          call_id: `call-${ordinal}`,
          input: "*** Begin Patch\n*** Update File: sample.ts\n@@\n-before\n+after\n*** End Patch",
        });
      } else {
        call(second, "exec_command", { cmd: command });
      }
      second += 2;
    }
    for (let i = 0; i < (profile.rejects ?? 0); i += 1) {
      call(second, "exec_command", { cmd: "pnpm test" }, "exec command rejected by user");
      second += 2;
    }
    for (let i = 0; i < (profile.spawns ?? 0); i += 1) {
      call(second, "spawn_agent", { message: "Inspect the synthetic project." });
      second += 2;
    }
    const end = (profile.minutes ?? 8) * 60;
    if (profile.spawns) call(end - 2, "wait_agent", { ids: [] });
    record(end, "event_msg", { type: "task_complete", turn_id: sessionId });
  }
  await writeFile(join(directory, "sessions.jsonl"), `${lines.join("\n")}\n`);
}

console.log(`Generated ${ARCHETYPE_IDS.length} synthetic fixtures in ${root}`);
