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
  detective: {
    commands: ["rg needle", "cat sample.ts", "cat test.ts", "apply_patch", "pnpm test"],
    patchLines: [22, 22],
  },
  refactorer: {
    commands: ["apply_patch", "apply_patch", "apply_patch", "pnpm test"],
    patchLines: [1, 16],
  },
  "vibe-coder": {
    prompt:
      "Imagine opening this on a lazy Sunday with coffee in hand. Make the whole screen feel warm, playful and a little surprising. I want the details to feel like someone cared, but keep the page light and make the main action easy to find.",
    minutes: 3,
  },
  "yak-shaver": {
    commands: ["pnpm test", "rg config", "cat manifest.json", "git status"],
    detours: [
      "First I need to fix these unrelated checks.",
      "Switching gears, clean up the configuration.",
      "Separate question, can you check the manifest?",
    ],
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
  patchLines?: [added: number, removed: number];
  detours?: string[];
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
    const prompt = (second: number, text: string) =>
      record(second, "response_item", {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text }],
      });
    prompt(0, profile.prompt ?? "Inspect and update the synthetic-canary-prompt fixture.");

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
    for (const [index, command] of (profile.commands ?? ["git status"]).entries()) {
      const detour = profile.detours?.[index];
      if (detour) prompt(second, detour);
      if (command === "apply_patch") {
        const [added, removed] = profile.patchLines ?? [1, 1];
        record(second, "response_item", {
          type: "custom_tool_call",
          name: "apply_patch",
          call_id: `call-${ordinal}`,
          input: [
            "*** Begin Patch",
            "*** Update File: sample.ts",
            "@@",
            ...Array.from({ length: removed }, (_, index) => `-before ${index}`),
            ...Array.from({ length: added }, (_, index) => `+after ${index}`),
            "*** End Patch",
          ].join("\n"),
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
