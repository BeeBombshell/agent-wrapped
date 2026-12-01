import type { CaptureGap, IngestReport, NormalizedEvent, Provider } from "../ingest/types.js";
import { ALLOWLISTED_PHRASES, type MetricKey, type Metrics, type MetricValues } from "./types.js";

export { ALLOWLISTED_PHRASES, type MetricKey, type Metrics, type PhraseKey } from "./types.js";

type Signal =
  | "activity"
  | "timing"
  | "prompts"
  | "tools"
  | "plan"
  | "autonomy"
  | "codexTools"
  | "diff"
  | "pending";

const SIGNALS = {
  sessions: "timing",
  conversations: "timing",
  hours: "timing",
  longestSessionMin: "timing",
  peakHour: "timing",
  afterMidnightCommits: "tools",
  activeDays: "activity",
  longestStreakDays: "activity",
  weekendsWorked: "activity",
  avgPromptWords: "prompts",
  acceptRate: "pending",
  rejectRate: "pending",
  revertRate: "pending",
  avgDiffLines: "diff",
  filesPerChange: "diff",
  testRuns: "tools",
  plannedFirstRate: "plan",
  longestAutoRunMin: "autonomy",
  interruptionsPerRun: "autonomy",
  subagentsSpawned: "codexTools",
  readsBeforeEdit: "tools",
  netLines: "diff",
  topicSwitchesPerRun: "prompts",
  phrases: "prompts",
} satisfies Record<MetricKey, Signal>;
const METRIC_KEYS = Object.keys(SIGNALS) as MetricKey[];
const COVERAGE_THRESHOLD = 0.7;

export function createEmptyMetrics(year = new Date().getFullYear()): Metrics {
  return {
    year,
    sessions: 0,
    conversations: 0,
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
    providers: [],
    coverage: Object.fromEntries(METRIC_KEYS.map((key) => [key, {}])) as Metrics["coverage"],
    unavailable: [...METRIC_KEYS],
  };
}

const MINUTE = 60_000;
const DAY = 86_400_000;
const IDLE_LIMIT = 30 * MINUTE;

interface ActiveSession {
  provider: Provider;
  first: number;
  last: number;
  firstPromptSeen: boolean;
  firstToolSeen: boolean;
  plan?: boolean;
  reads: number;
  edits: number;
  readsBeforeEdit: number;
  tests: number;
  midnightCommits: number;
  prompts: number;
  words: number;
  phrases: Partial<Metrics["phrases"]>;
  linesAdded: number;
  linesRemoved: number;
  editedFiles: number;
  measuredEdits: number;
  subagentsSpawned: number;
  topicSwitches: number;
  toolRun?: { first: number; last: number };
  longestToolRun: number;
  toolRuns: number;
  interruptions: number;
  gaps: Set<CaptureGap>;
}

function intervalDuration(intervals: [number, number][]): number {
  intervals.sort(([a], [b]) => a - b);
  let end = Number.NEGATIVE_INFINITY;
  let duration = 0;
  for (const [first, last] of intervals) {
    duration += Math.max(0, last - Math.max(first, end));
    end = Math.max(end, last);
  }
  return duration;
}

function createMetricsAccumulator(year: number, legacy = false) {
  const metrics = createEmptyMetrics(year);
  const sessions = new Map<string, ActiveSession>();
  const providerCounts = new Map<Provider, Record<Signal, number>>();
  const days = new Set<number>();
  const hours = Array.from({ length: 24 }, () => 0);
  const intervals: [number, number][] = [];
  let promptCount = 0;
  let promptWords = 0;
  let plannedSessions = 0;
  let edits = 0;
  let readsBeforeEdit = 0;
  let measuredEdits = 0;
  let toolRuns = 0;
  let topicSwitches = 0;

  function endToolRun(session: ActiveSession, interrupted: boolean): void {
    if (!session.toolRun) return;
    const { first, last } = session.toolRun;
    session.longestToolRun = Math.max(session.longestToolRun, last - first);
    session.toolRuns += 1;
    if (interrupted) session.interruptions += 1;
    delete session.toolRun;
  }

  function collectScoringSignals(session: ActiveSession, counts: Record<Signal, number>): void {
    const { provider, gaps } = session;
    if (!gaps.has("prompts")) topicSwitches += session.topicSwitches;
    if (gaps.has("tools")) return;

    if (!gaps.has("timing") && !gaps.has("prompts")) {
      endToolRun(session, false);
      counts.autonomy += 1;
      metrics.longestAutoRunMin = Math.max(
        metrics.longestAutoRunMin,
        session.longestToolRun / MINUTE,
      );
      metrics.interruptionsPerRun += session.interruptions;
      toolRuns += session.toolRuns;
    }
    if (provider !== "codex") return;

    counts.codexTools += 1;
    metrics.subagentsSpawned += session.subagentsSpawned;
    if (session.measuredEdits !== session.edits) return;

    counts.diff += 1;
    measuredEdits += session.measuredEdits;
    metrics.avgDiffLines += session.linesAdded + session.linesRemoved;
    metrics.netLines += session.linesAdded - session.linesRemoved;
    metrics.filesPerChange += session.editedFiles;
  }

  function closeSession(session: ActiveSession): void {
    const { provider, first, last, gaps, plan } = session;
    const counts = providerCounts.get(provider) ?? {
      activity: 0,
      timing: 0,
      prompts: 0,
      tools: 0,
      plan: 0,
      autonomy: 0,
      codexTools: 0,
      diff: 0,
      pending: 0,
    };
    providerCounts.set(provider, counts);
    counts.activity += 1;
    if (!gaps.has("timing")) counts.timing += 1;
    if (!gaps.has("prompts")) counts.prompts += 1;
    if (!gaps.has("tools")) counts.tools += 1;
    const observesPlan = plan !== undefined && !gaps.has("prompts") && !gaps.has("tools");
    if (observesPlan) counts.plan += 1;
    if ((legacy || observesPlan) && plan === true) plannedSessions += 1;

    const elapsed = last - first;
    if (legacy) metrics.hours += elapsed;
    else if (elapsed > 0 && !gaps.has("timing")) intervals.push([first, last]);
    if (legacy || !gaps.has("timing")) {
      metrics.longestSessionMin = Math.max(metrics.longestSessionMin, elapsed);
    }

    if (legacy || !gaps.has("prompts")) {
      promptCount += session.prompts;
      promptWords += session.words;
      for (const key of ALLOWLISTED_PHRASES) metrics.phrases[key] += session.phrases[key] ?? 0;
    }
    if (legacy || !gaps.has("tools")) {
      metrics.testRuns += session.tests;
      metrics.afterMidnightCommits += session.midnightCommits;
      edits += session.edits;
      readsBeforeEdit += session.readsBeforeEdit;
    }
    if (!legacy) collectScoringSignals(session, counts);
  }

  function add(event: NormalizedEvent): void {
    if (!Number.isFinite(event.ts)) return;
    const local = new Date(event.ts);
    if (local.getFullYear() !== year) return;

    // Use UTC ordinals of local calendar dates so DST does not break streaks.
    days.add(Date.UTC(year, local.getMonth(), local.getDate()) / DAY);
    const hour = local.getHours();
    if (legacy || !event.captureGaps?.includes("timing")) hours[hour] = (hours[hour] ?? 0) + 1;

    const provider =
      event.provider === "antigravity"
        ? (`antigravity-${event.surface ?? "cli"}` as const)
        : event.provider;
    const key = `${provider}:${event.sessionId}`;
    let session = sessions.get(key);
    if (!session || event.ts - session.last >= IDLE_LIMIT) {
      if (session) closeSession(session);
      session = {
        provider,
        first: event.ts,
        last: event.ts,
        firstPromptSeen: false,
        firstToolSeen: false,
        reads: 0,
        edits: 0,
        readsBeforeEdit: 0,
        tests: 0,
        midnightCommits: 0,
        prompts: 0,
        words: 0,
        phrases: {},
        linesAdded: 0,
        linesRemoved: 0,
        editedFiles: 0,
        measuredEdits: 0,
        subagentsSpawned: 0,
        topicSwitches: 0,
        longestToolRun: 0,
        toolRuns: 0,
        interruptions: 0,
        gaps: new Set(),
      };
      sessions.set(key, session);
      metrics.sessions += 1;
    }
    session.first = Math.min(session.first, event.ts);
    session.last = Math.max(session.last, event.ts);
    for (const gap of event.captureGaps ?? []) session.gaps.add(gap);

    if (event.kind === "prompt") {
      if (!legacy) {
        if (session.firstPromptSeen && event.meta?.topicShift) session.topicSwitches += 1;
        endToolRun(session, true);
      }
      if (
        !session.firstPromptSeen &&
        !session.firstToolSeen &&
        event.meta?.planMode !== undefined
      ) {
        session.plan = event.meta.planMode;
      }
      session.firstPromptSeen = true;
      session.prompts += 1;
      session.words += event.meta?.words ?? 0;
      for (const key of ALLOWLISTED_PHRASES) {
        const hits = event.meta?.phraseHits?.[key];
        if (hits) session.phrases[key] = (session.phrases[key] ?? 0) + hits;
      }
      return;
    }
    if (event.kind === "activity") return;

    if (!legacy) {
      session.toolRun ??= { first: event.ts, last: event.ts };
      session.toolRun.last = event.ts;
      if (event.meta?.subagentSpawn) session.subagentsSpawned += 1;
    }
    if (!session.firstToolSeen && event.meta?.planMode === true) session.plan = true;
    session.firstToolSeen = true;
    if (event.kind === "test") session.tests += 1;
    if (event.kind === "commit" && hour < 5) session.midnightCommits += 1;
    if (event.kind === "read") session.reads += 1;
    if (event.kind === "edit") {
      const { linesAdded, linesRemoved, files } = event.meta ?? {};
      if (linesAdded !== undefined && linesRemoved !== undefined && files !== undefined) {
        session.measuredEdits += 1;
        session.linesAdded += linesAdded;
        session.linesRemoved += linesRemoved;
        session.editedFiles += files;
      }
      session.edits += 1;
      session.readsBeforeEdit += session.reads;
      session.reads = 0;
    }
  }

  function finish(report?: IngestReport): Metrics {
    metrics.conversations = sessions.size;
    for (const session of sessions.values()) closeSession(session);

    let streak = 0;
    let previousDay = Number.NEGATIVE_INFINITY;
    for (const day of [...days].sort((a, b) => a - b)) {
      streak = day === previousDay + 1 ? streak + 1 : 1;
      previousDay = day;
      metrics.longestStreakDays = Math.max(metrics.longestStreakDays, streak);
      const weekday = new Date(day * DAY).getUTCDay();
      if (weekday === 0 || weekday === 6) metrics.weekendsWorked += 1;
    }

    metrics.providers = [...providerCounts.keys()].sort();
    const observed = (signal: Signal) =>
      [...providerCounts.values()].reduce((total, counts) => total + counts[signal], 0);
    const assessedProviders = new Set([
      ...metrics.providers,
      ...(Object.keys(report?.missing ?? {}) as Provider[]),
    ]);
    const missingFor = (provider: Provider, signal: Signal) => {
      const missing = report?.missing?.[provider];
      if (signal === "pending") return 0;
      if (signal === "prompts" || signal === "tools" || signal === "timing") {
        return missing?.[signal] ?? 0;
      }
      if (signal === "plan") return Math.max(missing?.prompts ?? 0, missing?.tools ?? 0);
      if (signal === "codexTools" || signal === "diff") return missing?.tools ?? 0;
      return Math.max(missing?.timing ?? 0, missing?.prompts ?? 0, missing?.tools ?? 0);
    };
    metrics.unavailable = METRIC_KEYS.filter((key) => {
      const signal = SIGNALS[key];
      let denominator = 0;
      for (const provider of assessedProviders) {
        const counts = providerCounts.get(provider);
        const total = (counts?.activity ?? 0) + missingFor(provider, signal);
        denominator += total;
        if (total) metrics.coverage[key][provider] = (counts?.[signal] ?? 0) / total;
      }
      return !denominator || observed(signal) / denominator < COVERAGE_THRESHOLD;
    });
    metrics.activeDays = days.size;
    metrics.hours = (legacy ? metrics.hours : intervalDuration(intervals)) / (60 * MINUTE);
    metrics.longestSessionMin /= MINUTE;
    metrics.peakHour = hours.indexOf(Math.max(...hours));
    metrics.avgPromptWords = promptCount ? promptWords / promptCount : 0;
    const planDenominator = legacy ? metrics.sessions : observed("plan");
    metrics.plannedFirstRate = planDenominator ? plannedSessions / planDenominator : 0;
    metrics.readsBeforeEdit = edits ? readsBeforeEdit / edits : 0;
    metrics.avgDiffLines /= Math.max(1, measuredEdits);
    metrics.filesPerChange /= Math.max(1, measuredEdits);
    metrics.interruptionsPerRun /= Math.max(1, toolRuns);
    metrics.topicSwitchesPerRun = topicSwitches / Math.max(1, observed("prompts"));
    return metrics;
  }

  return { add, finish };
}

export function computeMetrics(
  events: readonly NormalizedEvent[],
  year = new Date().getFullYear(),
  report?: IngestReport,
): Metrics {
  const accumulator = createMetricsAccumulator(year);
  for (const event of [...events].sort((a, b) => a.ts - b.ts)) accumulator.add(event);
  return accumulator.finish(report);
}

export async function computeStreamingMetrics(
  events: AsyncIterable<NormalizedEvent> & { readonly report?: IngestReport },
  year = new Date().getFullYear(),
): Promise<Metrics> {
  const accumulator = createMetricsAccumulator(year);
  for await (const event of events) accumulator.add(event);
  return accumulator.finish(events.report);
}

export async function computeLegacyMetrics(
  events: AsyncIterable<NormalizedEvent>,
  year: number,
): Promise<MetricValues> {
  const accumulator = createMetricsAccumulator(year, true);
  for await (const event of events) accumulator.add(event);
  const { providers, coverage, unavailable, conversations, ...legacy } = accumulator.finish();
  return legacy;
}
