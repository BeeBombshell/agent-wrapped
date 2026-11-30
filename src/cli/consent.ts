import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import { type Agent, describeAgent, type LogSource } from "../ingest/index.js";

function consentDirectory(): string {
  return join(
    process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
    "agent-wrapped",
    "consent",
  );
}

async function getConsent(directory: string, agent: Agent): Promise<boolean | undefined> {
  try {
    const decision = await readFile(join(directory, agent), "utf8");
    if (decision === "allow\n") return true;
    if (decision === "deny\n") return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

async function saveConsent(directory: string, agent: Agent, approved: boolean): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = await mkdtemp(join(directory, ".write-"));
  try {
    const path = join(temporary, agent);
    await writeFile(path, approved ? "allow\n" : "deny\n", { mode: 0o600 });
    await rename(path, join(directory, agent));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function approveSources(
  sources: readonly LogSource[],
  grants: readonly Agent[],
  revocations: readonly Agent[],
): Promise<Agent[]> {
  const directory = consentDirectory();
  for (const agent of grants) await saveConsent(directory, agent, true);
  for (const agent of revocations) await saveConsent(directory, agent, false);

  const approved: Agent[] = [];
  const pending: Agent[] = [];
  for (const agent of new Set(sources.map((source) => source.agent))) {
    const consent = await getConsent(directory, agent);
    if (consent === true) approved.push(agent);
    if (consent === undefined) pending.push(agent);
  }
  if (!pending.length) return approved;

  console.error("Detected sources awaiting permission:");
  for (const agent of pending) console.error(`  ${agent} (${describeAgent(agent)})`);
  if (!process.stdin.isTTY || !process.stderr.isTTY) {
    console.error("Run interactively or use --approve-agent <name> to grant access.");
    return approved;
  }

  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    for (const agent of pending) {
      const response = await terminal.question(`Read ${agent} history locally? [y/N] `);
      const consent = /^y(?:es)?$/i.test(response.trim());
      await saveConsent(directory, agent, consent);
      if (consent) approved.push(agent);
    }
  } finally {
    terminal.close();
  }
  return approved;
}
