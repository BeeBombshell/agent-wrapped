import type { NormalizedEvent } from "../ingest/types.js";
import { ALLOWLISTED_PHRASES, type Metrics } from "./types.js";

export { ALLOWLISTED_PHRASES, type Metrics, type PhraseKey } from "./types.js";

export function createEmptyMetrics(year = new Date().getFullYear()): Metrics {
  return {
    year,
    sessions: 0,
    hours: 0,
    longestSessionMin: 0,
    peakHour: 0,
    afterMidnightCommits: 0,
    activeDays: 0,
    longestStreakDays: 0,
    weekendsWorked: 0,
    avgPromptWords: 0,
    acceptRate: 0,
    rejectRate: 0,
    revertRate: 0,
    avgDiffLines: 0,
    filesPerChange: 0,
    testRuns: 0,
    plannedFirstRate: 0,
    longestAutoRunMin: 0,
    interruptionsPerRun: 0,
    subagentsSpawned: 0,
    readsBeforeEdit: 0,
    netLines: 0,
    topicSwitchesPerRun: 0,
    phrases: {
      please: 0,
      thanks: 0,
      sorry: 0,
      continue: 0,
      areYouSure: 0,
      why: 0,
    },
  };
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const IDLE_LIMIT = 30 * MINUTE;

interface ActiveSession {
  first: number;
  last: number;
  firstPromptSeen: boolean;
  firstToolSeen: boolean;
  planned: boolean;
  reads: number;
}

function createMetricsAccumulator(year: number) {
  const metrics = createEmptyMetrics(year);
  const sessions = new Map<string, ActiveSession>();
  const days = new Set<number>();
  const hours = Array.from({ length: 24 }, () => 0);
  let promptCount = 0;
  let promptWords = 0;
  let plannedSessions = 0;
  let duration = 0;
  let longestSession = 0;
  let edits = 0;
  let readsBeforeEdit = 0;

  function closeSession(session: ActiveSession): void {
    const elapsed = session.last - session.first;
    duration += elapsed;
    longestSession = Math.max(longestSession, elapsed);
    if (session.planned) plannedSessions += 1;
  }

  function add(event: NormalizedEvent): void {
    if (!Number.isFinite(event.ts)) return;
    const local = new Date(event.ts);
    if (local.getFullYear() !== year) return;

    // Count local calendar days using UTC date ordinals, so DST cannot break a streak.
    const day = Date.UTC(year, local.getMonth(), local.getDate()) / DAY;
    days.add(day);
    const hour = local.getHours();
    hours[hour] = (hours[hour] ?? 0) + 1;

    // Within one provider session, a gap of 30 minutes starts a new activity window.
    let session = sessions.get(event.sessionId);
    if (!session || event.ts - session.last >= IDLE_LIMIT) {
      if (session) closeSession(session);
      session = {
        first: event.ts,
        last: event.ts,
        firstPromptSeen: false,
        firstToolSeen: false,
        planned: false,
        reads: 0,
      };
      sessions.set(event.sessionId, session);
      metrics.sessions += 1;
    }
    session.first = Math.min(session.first, event.ts);
    session.last = Math.max(session.last, event.ts);

    if (event.kind === "prompt") {
      if (!session.firstPromptSeen && !session.firstToolSeen && event.meta?.planMode) {
        session.planned = true;
      }
      session.firstPromptSeen = true;
      promptCount += 1;
      promptWords += event.meta?.words ?? 0;
      for (const key of ALLOWLISTED_PHRASES) {
        metrics.phrases[key] += event.meta?.phraseHits?.[key] ?? 0;
      }
      return;
    }
    if (event.kind === "activity") return;

    if (!session.firstToolSeen && event.meta?.planMode) session.planned = true;
    session.firstToolSeen = true;
    if (event.kind === "test") metrics.testRuns += 1;
    if (event.kind === "commit" && hour < 5) metrics.afterMidnightCommits += 1;
    if (event.kind === "read") session.reads += 1;
    if (event.kind === "edit") {
      edits += 1;
      readsBeforeEdit += session.reads;
      session.reads = 0;
    }
  }

  function finish(): Metrics {
    for (const session of sessions.values()) closeSession(session);

    let streak = 0;
    let previousDay = Number.NEGATIVE_INFINITY;
    for (const day of [...days].sort((a, b) => a - b)) {
      streak = day === previousDay + 1 ? streak + 1 : 1;
      metrics.longestStreakDays = Math.max(metrics.longestStreakDays, streak);
      const weekday = new Date(day * DAY).getUTCDay();
      if (weekday === 0 || weekday === 6) metrics.weekendsWorked += 1;
      previousDay = day;
    }

    metrics.activeDays = days.size;
    metrics.hours = duration / (60 * MINUTE);
    metrics.longestSessionMin = longestSession / MINUTE;
    metrics.peakHour = hours.indexOf(Math.max(...hours));
    metrics.avgPromptWords = promptCount ? promptWords / promptCount : 0;
    metrics.plannedFirstRate = metrics.sessions ? plannedSessions / metrics.sessions : 0;
    metrics.readsBeforeEdit = edits ? readsBeforeEdit / edits : 0;
    return metrics;
  }

  return { add, finish };
}

export function computeMetrics(
  events: readonly NormalizedEvent[],
  year = new Date().getFullYear(),
): Metrics {
  const accumulator = createMetricsAccumulator(year);
  for (const event of events) accumulator.add(event);
  return accumulator.finish();
}

export async function computeStreamingMetrics(
  events: AsyncIterable<NormalizedEvent>,
  year = new Date().getFullYear(),
): Promise<Metrics> {
  const accumulator = createMetricsAccumulator(year);
  for await (const event of events) accumulator.add(event);
  return accumulator.finish();
}
