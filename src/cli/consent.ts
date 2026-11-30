import { mkdir, mkdtemp, readFile, rename, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline/promises";
import type { Agent, LogSource, Provider } from "../ingest/index.js";
import { SOURCE_LABELS, sourceProvider } from "./sources.js";

const ANTIGRAVITY_PROVIDERS = [
  "antigravity-cli",
  "antigravity-ide",
  "antigravity-standalone-ide",
] as const;

function consentDirectory(): string {
  return join(
    process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
    "agent-wrapped",
    "consent",
  );
}

async function getConsent(directory: string, key: Agent | Provider): Promise<boolean | undefined> {
  try {
    const decision = await readFile(join(directory, key), "utf8");
    if (decision === "allow\n") return true;
    if (decision === "deny\n") return false;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}

async function saveConsent(
  directory: string,
  key: Agent | Provider,
  approved: boolean,
): Promise<void> {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const temporary = await mkdtemp(join(directory, ".write-"));
  try {
    const path = join(temporary, key);
    await writeFile(path, approved ? "allow\n" : "deny\n", { mode: 0o600 });
    await rename(path, join(directory, key));
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}

export async function approveSources(
  sources: readonly LogSource[],
  grants: readonly Agent[],
  revocations: readonly Agent[],
  options: { explicit: boolean; choose: boolean },
): Promise<LogSource[]> {
  const directory = consentDirectory();
  const providers = new Map(sources.map((source) => [sourceProvider(source), source.agent]));
  for (const agent of grants) {
    await saveConsent(directory, agent, true);
    if (agent === "antigravity") {
      for (const [provider, sourceAgent] of providers) {
        if (sourceAgent === agent) await saveConsent(directory, provider, true);
      }
    }
  }
  for (const agent of revocations) {
    await saveConsent(directory, agent, false);
    if (agent === "antigravity") {
      for (const provider of ANTIGRAVITY_PROVIDERS) await saveConsent(directory, provider, false);
    }
  }

  const choices = await Promise.all(
    [...providers].map(async ([provider, agent]) => {
      let consent = await getConsent(directory, provider);
      if (consent === undefined && agent === "antigravity") {
        const previous = await getConsent(directory, agent);
        // An existing approval covered specific imports and T3 discovery. Newly
        // discovered histories need a choice before they join automatic reports.
        if (previous === false || options.explicit || provider === "antigravity-ide")
          consent = previous;
      }
      return { provider, consent };
    }),
  );
  const pending = choices.filter(({ consent }) => consent === undefined);
  let included = new Set(
    choices.filter(({ consent }) => consent === true).map(({ provider }) => provider),
  );
  if (choices.length && (pending.length || options.choose)) {
    if (process.stdin.isTTY && process.stderr.isTTY) {
      included = await chooseSources(choices);
      for (const { provider } of choices)
        await saveConsent(directory, provider, included.has(provider));
    } else {
      console.error("Detected sources awaiting permission:");
      for (const { provider } of pending)
        console.error(`  ${SOURCE_LABELS[provider]} (${provider})`);
      console.error("Run interactively or use --approve-agent <name> to grant access.");
    }
  }
  return sources.filter((source) => included.has(sourceProvider(source)));
}

async function chooseSources(
  choices: readonly { provider: Provider; consent: boolean | undefined }[],
): Promise<Set<Provider>> {
  console.error("Detected local history sources:");
  for (const [index, { provider, consent }] of choices.entries()) {
    const saved = consent === undefined ? "" : consent ? " [included]" : " [excluded]";
    console.error(`  ${index + 1}. ${SOURCE_LABELS[provider]}${saved}`);
  }
  const terminal = createInterface({ input: process.stdin, output: process.stderr });
  try {
    while (true) {
      const answer = (
        await terminal.question(
          "Include sources by number (e.g. 1,3), all, or none. Enter keeps saved choices: ",
        )
      )
        .trim()
        .toLowerCase();
      if (!answer)
        return new Set(choices.filter(({ consent }) => consent).map(({ provider }) => provider));
      if (answer === "all") return new Set(choices.map(({ provider }) => provider));
      if (answer === "none") return new Set();
      const numbers = answer.split(/[ ,]+/);
      if (numbers.every((value) => /^[1-9]\d*$/.test(value) && Number(value) <= choices.length)) {
        const selected = new Set(numbers.map(Number));
        return new Set(
          choices.filter((_, index) => selected.has(index + 1)).map(({ provider }) => provider),
        );
      }
      console.error("Enter the numbers shown above, all, or none.");
    }
  } finally {
    terminal.close();
  }
}
