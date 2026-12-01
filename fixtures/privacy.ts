import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const timestamp = "2026-01-03T02:15:00Z";

interface PrivateHistory {
  nativeId: string;
  text: string;
  filePath: string;
  token: string;
}

function varint(value: number) {
  const bytes = [];
  while (value >= 128) {
    bytes.push((value % 128) + 128);
    value = Math.floor(value / 128);
  }
  return Buffer.from([...bytes, value]);
}

function protobufMessage(field: number, bytes: Buffer) {
  return Buffer.concat([varint(field * 8 + 2), varint(bytes.length), bytes]);
}

function withDatabase(path: string, token: string, write: (db: DatabaseSync) => void) {
  const db = new DatabaseSync(path);
  try {
    db.exec("CREATE TABLE account (key TEXT PRIMARY KEY, value TEXT)");
    db.prepare("INSERT INTO account VALUES ('token', ?)").run(token);
    write(db);
  } finally {
    db.close();
  }
}

function cursor(path: string, { nativeId, text, filePath, token }: PrivateHistory) {
  withDatabase(path, token, (db) => {
    db.exec("CREATE TABLE cursorDiskKV (key TEXT PRIMARY KEY, value TEXT)");
    const insert = db.prepare("INSERT INTO cursorDiskKV VALUES (?, ?)");
    insert.run("account:token", token);
    insert.run(
      `composerData:${nativeId}`,
      JSON.stringify({
        composerId: nativeId,
        conversation: [{ bubbleId: "1", type: 1, text, createdAt: timestamp }],
        workspacePath: filePath,
      }),
    );
  });
}

function antigravity(path: string, { nativeId, text, filePath, token }: PrivateHistory) {
  withDatabase(path, token, (db) => {
    db.exec(`
      CREATE TABLE trajectory_meta (cascade_id TEXT, trajectory_type INTEGER, source INTEGER);
      CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, step_format INTEGER, status INTEGER, metadata BLOB, step_payload BLOB);
    `);
    db.prepare("INSERT INTO trajectory_meta VALUES (?, 4, 17)").run(nativeId);
    const seconds = Date.parse(timestamp) / 1000;
    const metadata = protobufMessage(1, Buffer.concat([Buffer.from([8]), varint(seconds)]));
    const prompt = protobufMessage(19, protobufMessage(2, Buffer.from(`${text} ${filePath}`)));
    db.prepare("INSERT INTO steps VALUES (0, 14, 0, 3, ?, ?)").run(metadata, prompt);
  });
}

export async function writePrivacyFixtures(root: string) {
  const args = [];
  const canaries = [];
  for (const [agent, extension] of [
    ["codex", "jsonl"],
    ["claude", "jsonl"],
    ["cursor", "vscdb"],
    ["antigravity", "db"],
  ]) {
    const repo = `private-${agent}-canary-repo`;
    const filePath = `/private/work/${repo}/notes.ts`;
    const url = `https://${agent}-canary.example.invalid/private`;
    const email = `${agent}-canary@example.invalid`;
    const token = `sk-test-${agent}-canary-5tM6z0g4Xq9n`;
    const prompt = `Please inspect the confidential ${agent} canary.`;
    const nativeId =
      agent === "antigravity"
        ? "95547c28-711d-484d-82aa-827dbc1c25e0"
        : `${agent}-private-native-id`;
    const text = `${prompt} ${url} ${email}`;
    const path = join(root, `${repo}.${extension}`);
    canaries.push(repo, filePath, url, email, token, nativeId, prompt);
    args.push("--approve-agent", agent, "--logs", `${agent}=${path}`);

    if (agent === "cursor" || agent === "antigravity") {
      const create = agent === "cursor" ? cursor : antigravity;
      create(path, { nativeId, text, filePath, token });
    } else {
      const records =
        agent === "codex"
          ? [
              { type: "session_meta", payload: { id: nativeId, cwd: filePath, token } },
              {
                type: "response_item",
                timestamp,
                payload: { type: "message", role: "user", content: [{ type: "input_text", text }] },
              },
            ]
          : [
              {
                type: "user",
                timestamp,
                sessionId: nativeId,
                uuid: `${nativeId}-message`,
                cwd: filePath,
                token,
                message: { role: "user", content: text },
              },
            ];
      await writeFile(path, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`);
    }
  }
  return { args, canaries };
}
