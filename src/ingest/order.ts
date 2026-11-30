import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import type { NormalizedEvent } from "./types.js";

interface Record {
  event: NormalizedEvent;
  id?: string;
  position?: number;
}

const MEMORY_LIMIT = 4096;
const UNKNOWN_POSITION = Number.MAX_SAFE_INTEGER;

export async function* orderEvents(
  records: AsyncIterable<Record>,
): AsyncGenerator<NormalizedEvent> {
  const pending: Record[] = [];
  let directory: string | undefined;
  let database: DatabaseSync | undefined;
  let append: ((record: Record) => void) | undefined;
  try {
    for await (const record of records) {
      if (!append && pending.length < MEMORY_LIMIT) {
        pending.push(record);
        continue;
      }
      if (!append) {
        const { DatabaseSync } = await import("node:sqlite");
        directory = await mkdtemp(join(tmpdir(), "agent-wrapped-events-"));
        database = new DatabaseSync(join(directory, "events.db"));
        database.exec(`
          PRAGMA journal_mode = OFF;
          CREATE TABLE events (ts INTEGER, position INTEGER, id TEXT UNIQUE, event TEXT);
          BEGIN;
        `);
        const insert = database.prepare("INSERT OR IGNORE INTO events VALUES (?, ?, ?, ?)");
        append = ({ event, id, position }) =>
          insert.run(event.ts, position ?? UNKNOWN_POSITION, id ?? null, JSON.stringify(event));
        for (const previous of pending) append(previous);
        pending.length = 0;
      }
      append(record);
    }

    if (database) {
      database.exec("COMMIT");
      for (const row of database
        .prepare("SELECT event FROM events ORDER BY ts, position, rowid")
        .iterate()) {
        yield JSON.parse(String(row.event)) as NormalizedEvent;
      }
    } else {
      const seen = new Set<string>();
      const unique = pending.filter(({ id }) => {
        if (id === undefined) return true;
        if (seen.has(id)) return false;
        seen.add(id);
        return true;
      });
      unique.sort(
        (a, b) =>
          a.event.ts - b.event.ts ||
          (a.position ?? UNKNOWN_POSITION) - (b.position ?? UNKNOWN_POSITION),
      );
      for (const { event } of unique) yield event;
    }
  } finally {
    try {
      database?.close();
    } finally {
      if (directory) await rm(directory, { recursive: true, force: true });
    }
  }
}
