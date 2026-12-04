import type { CaptureGap, IngestReport, NormalizedEvent, Provider } from "../ingest/types.js";
import {
  ALLOWLISTED_PHRASES,
  type MetricKey,
  type Metrics,
  type MetricValues,
  PER_EDIT_NET_REMOVAL_LIMIT,
} from "./types.js";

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
  lateDayRate: "timing",
  gratitudePromptRate: "prompts",
  courtesyPromptRate: "prompts",
  verificationPromptRate: "prompts",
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
  shortProductiveSessionRate: "autonomy",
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
    shortProductiveSessionRate: 0,
    hours: 0,
    longestSessionMin: 0,
    peakHour: 0,
    lateDayRate: 0,
    gratitudePromptRate: 0,
    courtesyPromptRate: 0,
    verificationPromptRate: 0,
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
  late: boolean;
  gratitude: number;
  courtesy: number;
  verification: number;
  midnightCommits: number;
  commits: number;
  prompts: number;
  words: number;
  phrases: Partial<Metrics["phrases"]>;
  linesAdded: number;
  linesRemoved: number;
  editedFiles: number;
  measuredEdits: number;
  netRemovingEdits: number;
  boundedNetRemoval: number;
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
  const providerDiffs = new Map<
    Provider,
    {
      windows: number;
      edits: number;
      netRemovingEdits: number;
      boundedNetRemoval: number;
      added: number;
      removed: number;
      files: number;
    }
  >();
  const days = new Set<number>();
  const lateDays = new Set<number>();
  const sessionsByDay = new Map<number, number>();
  const evidence: NonNullable<NonNullable<Metrics["scoringSamples"]>["sessionEvidence"]> = {};
  function observe(id: keyof typeof evidence, observable: boolean, supports: boolean) {
    if (!observable) return;
    const sample = evidence[id] ?? { observed: 0, supporting: 0 };
    evidence[id] = sample;
    sample.observed++;
    if (supports) sample.supporting++;
  }
  const hours = Array.from({ length: 24 }, () => 0);
  const intervals: [number, number][] = [];
  let promptCount = 0;
  let promptWords = 0;
  let plannedSessions = 0;
  let edits = 0;
  let readsBeforeEdit = 0;
  let toolRuns = 0;
  let topicSwitches = 0;
  let shortProductiveSessions = 0;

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
    if (provider === "codex") {
      counts.codexTools += 1;
      metrics.subagentsSpawned += session.subagentsSpawned;
    }
    const diff = providerDiffs.get(provider);
    if (!diff || (provider === "claude" && session.edits === 0)) return;
    if (session.measuredEdits !== session.edits) return;

    counts.diff += 1;
    diff.edits += session.measuredEdits;
    diff.netRemovingEdits += session.netRemovingEdits;
    diff.boundedNetRemoval += session.boundedNetRemoval;
    diff.added += session.linesAdded;
    diff.removed += session.linesRemoved;
    diff.files += session.editedFiles;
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
    if (!legacy && (provider === "codex" || (provider === "claude" && session.edits > 0))) {
      const diff = providerDiffs.get(provider) ?? {
        windows: 0,
        edits: 0,
        netRemovingEdits: 0,
        boundedNetRemoval: 0,
        added: 0,
        removed: 0,
        files: 0,
      };
      diff.windows += 1;
      providerDiffs.set(provider, diff);
    }
    const quick =
      !gaps.size &&
      elapsed > 0 &&
      elapsed <= 5 * MINUTE &&
      session.words > 0 &&
      session.words <= 12 * session.prompts &&
      (session.edits > 0 || session.tests > 0 || session.commits > 0);
    if (quick) {
      shortProductiveSessions += 1;
    }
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
    if (!legacy) {
      collectScoringSignals(session, counts);
      const prompts = !gaps.has("prompts") && session.prompts > 0;
      const tools = !gaps.has("tools");
      const measured =
        tools && session.measuredEdits > 0 && session.measuredEdits === session.edits;
      observe("night-owl", !gaps.has("timing"), session.late);
      observe("speedrunner", !gaps.size, quick);
      observe("architect", observesPlan, plan === true);
      observe("detective", tools && session.edits > 0, session.readsBeforeEdit > 0);
      observe(
        "surgeon",
        measured,
        session.linesAdded + session.linesRemoved < 36 * session.measuredEdits,
      );
      observe("refactorer", measured, session.boundedNetRemoval > 0);
      observe(
        "delegator",
        !gaps.size,
        session.longestToolRun >= 8 * MINUTE || session.subagentsSpawned > 0,
      );
      observe("diplomat", prompts, session.courtesy > 0);
      observe("skeptic", prompts, session.verification > 0);
      observe("vibe-coder", prompts, session.words > 15 * session.prompts);
      observe("yak-shaver", prompts, session.topicSwitches > 0);
      const start = new Date(first);
      const day = Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()) / DAY;
      sessionsByDay.set(day, (sessionsByDay.get(day) ?? 0) + 1);
      if (prompts) {
        metrics.gratitudePromptRate += session.gratitude;
        metrics.courtesyPromptRate += session.courtesy;
        metrics.verificationPromptRate += session.verification;
      }
    }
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
        late: false,
        gratitude: 0,
        courtesy: 0,
        verification: 0,
        midnightCommits: 0,
        commits: 0,
        prompts: 0,
        words: 0,
        phrases: {},
        linesAdded: 0,
        linesRemoved: 0,
        editedFiles: 0,
        measuredEdits: 0,
        netRemovingEdits: 0,
        boundedNetRemoval: 0,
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
    if (hour < 5 && !event.captureGaps?.includes("timing")) {
      session.late = true;
      lateDays.add(Date.UTC(year, local.getMonth(), local.getDate()) / DAY);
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
      const hits = event.meta?.phraseHits;
      if (event.meta?.gratitude || hits?.thanks) session.gratitude++;
      if (event.meta?.courtesy || hits?.please || hits?.thanks || hits?.sorry) session.courtesy++;
      if (event.meta?.verification || hits?.why || hits?.areYouSure) session.verification++;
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
    if (event.kind === "commit") {
      session.commits += 1;
      if (hour < 5) session.midnightCommits += 1;
    }
    if (event.kind === "read") session.reads += 1;
    if (event.kind === "edit") {
      const { linesAdded, linesRemoved, files } = event.meta ?? {};
      if (linesAdded !== undefined && linesRemoved !== undefined && files !== undefined) {
        session.measuredEdits += 1;
        const netRemoval = linesRemoved - linesAdded;
        if (netRemoval > 0) session.netRemovingEdits += 1;
        session.boundedNetRemoval += Math.max(
          -PER_EDIT_NET_REMOVAL_LIMIT,
          Math.min(PER_EDIT_NET_REMOVAL_LIMIT, netRemoval),
        );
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
    const coveredDiffs = [...providerDiffs].filter(
      ([provider, diff]) =>
        (providerCounts.get(provider)?.diff ?? 0) / (diff.windows + missingFor(provider, "diff")) >=
        COVERAGE_THRESHOLD,
    );
    const measuredEdits = coveredDiffs.reduce((total, [, diff]) => total + diff.edits, 0);
    metrics.unavailable = METRIC_KEYS.filter((key) => {
      const signal = SIGNALS[key];
      let denominator = 0;
      for (const provider of assessedProviders) {
        const counts = providerCounts.get(provider);
        const total =
          (signal === "diff"
            ? (providerDiffs.get(provider)?.windows ?? 0)
            : (counts?.activity ?? 0)) + missingFor(provider, signal);
        // Other providers cannot supply these counters. Keep their reported
        // coverage visible without counting them as missing Codex sessions.
        if (provider === "codex" || (signal !== "codexTools" && signal !== "diff")) {
          denominator += total;
        }
        if (total || counts?.activity)
          metrics.coverage[key][provider] = total ? (counts?.[signal] ?? 0) / total : 0;
      }
      if (signal === "diff") return measuredEdits === 0;
      return !denominator || observed(signal) / denominator < COVERAGE_THRESHOLD;
    });
    metrics.activeDays = days.size;
    metrics.lateDayRate = lateDays.size / Math.max(1, days.size);
    metrics.gratitudePromptRate /= Math.max(1, promptCount);
    metrics.courtesyPromptRate /= Math.max(1, promptCount);
    metrics.verificationPromptRate /= Math.max(1, promptCount);
    let streakSessions = 0;
    for (const [day, count] of sessionsByDay) {
      if (days.has(day - 1) || days.has(day + 1)) streakSessions += count;
    }
    evidence.streaker = { observed: metrics.sessions, supporting: streakSessions };
    metrics.hours = (legacy ? metrics.hours : intervalDuration(intervals)) / (60 * MINUTE);
    metrics.longestSessionMin /= MINUTE;
    metrics.peakHour = hours.indexOf(Math.max(...hours));
    metrics.avgPromptWords = promptCount ? promptWords / promptCount : 0;
    const planDenominator = legacy ? metrics.sessions : observed("plan");
    metrics.plannedFirstRate = planDenominator ? plannedSessions / planDenominator : 0;
    metrics.readsBeforeEdit = edits ? readsBeforeEdit / edits : 0;
    for (const [, diff] of coveredDiffs) {
      metrics.avgDiffLines += diff.added + diff.removed;
      metrics.netLines += diff.added - diff.removed;
      metrics.filesPerChange += diff.files;
    }
    metrics.avgDiffLines /= Math.max(1, measuredEdits);
    metrics.filesPerChange /= Math.max(1, measuredEdits);
    metrics.interruptionsPerRun /= Math.max(1, toolRuns);
    metrics.topicSwitchesPerRun = topicSwitches / Math.max(1, observed("prompts"));
    metrics.shortProductiveSessionRate =
      shortProductiveSessions / Math.max(1, observed("autonomy"));
    if (!legacy && providerCounts.size) {
      metrics.scoringSamples = {
        measuredEdits,
        netRemovingEdits: coveredDiffs.reduce(
          (total, [, diff]) => total + diff.netRemovingEdits,
          0,
        ),
        sessionEvidence: evidence,
        codexToolSessions: observed("codexTools"),
        boundedNetRemoval: coveredDiffs.reduce(
          (total, [, diff]) => total + diff.boundedNetRemoval,
          0,
        ),
        shortProductiveSessions,
      };
    }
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
  const {
    providers,
    coverage,
    unavailable,
    conversations,
    scoringSamples,
    shortProductiveSessionRate,
    lateDayRate,
    courtesyPromptRate,
    gratitudePromptRate,
    verificationPromptRate,
    ...legacy
  } = accumulator.finish();
  return legacy;
}
