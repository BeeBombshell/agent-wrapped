import { copyFile, mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { IngestError } from "./adapter.js";

export async function fingerprint(path: string): Promise<string | undefined> {
  try {
    const info = await stat(path, { bigint: true });
    if (!info.isFile()) throw new IngestError("the history source is not a database file.");
    return [info.dev, info.ino, info.size, info.mtimeNs, info.ctimeNs].join(":");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return;
    throw error;
  }
}

async function copySnapshot(path: string, copy: string): Promise<void> {
  const wal = `${path}-wal`;
  const journal = `${path}-journal`;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [mainBefore, walBefore, journalBefore] = await Promise.all(
      [path, wal, journal].map(fingerprint),
    );
    if (!mainBefore) throw new IngestError("the history database is missing.");
    if (journalBefore) {
      throw new IngestError("the history database has a rollback journal. Try again later.");
    }
    try {
      await copyFile(path, copy);
      if (walBefore) await copyFile(wal, `${copy}-wal`);
      else await rm(`${copy}-wal`, { force: true });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw error;
    }
    const [mainAfter, walAfter, journalAfter] = await Promise.all(
      [path, wal, journal].map(fingerprint),
    );
    if (mainAfter === mainBefore && walAfter === walBefore && !journalAfter) return;
  }
  throw new IngestError("the history database was changing. Try again later.");
}

/** Open a private snapshot so SQLite never creates sidecars beside live history. */
export async function* readSnapshot<T>(
  path: string,
  read: (database: DatabaseSync) => Iterable<T>,
): AsyncGenerator<T> {
  const directory = await mkdtemp(join(tmpdir(), "agent-wrapped-db-"));
  let database: DatabaseSync | undefined;
  try {
    const copy = join(directory, "history.db");
    await copySnapshot(path, copy);
    const { DatabaseSync } = await import("node:sqlite");
    database = new DatabaseSync(copy, { readOnly: true });
    database.exec("PRAGMA trusted_schema = OFF");
    yield* read(database);
  } finally {
    try {
      database?.close();
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  }
}
