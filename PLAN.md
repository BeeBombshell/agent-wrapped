# PLAN.md: Agent Wrapped (your year with your coding agent)

> Project name: **Agent Wrapped**. CLI command: `agent-wrapped`. Package/repo slug: `agent-wrapped`.
> Read **DESIGN.md** first. It is the source of truth for the card's look, copy, palettes, shapes and export rules.

## 0. Goal

A local-first command that reads a person's coding-agent history, assigns them one **archetype** (a mascot character), and produces **one shareable die-cut card** (PNG, transparent outside the shape) for posting on X and elsewhere.

**Non-goals (v1):** leaderboards, team or manager views, any upload of session data, a story-style multi-card flow (that is Phase 6, optional).

## 1. Principles for the agent doing the work

1. **Local only.** No network calls with user data. The only output that leaves the machine is the PNG the user chooses to share.
2. **Never put user content on a card.** Only counts, times and allowlisted phrases (see DESIGN.md section 9).
3. **Small, verifiable steps.** Each phase ends with tests that pass and a demo command. Do not start the next phase until the current phase's acceptance criteria pass.
4. **Match the design exactly.** Mascot geometry, shapes, colors and spacing come from DESIGN.md. Do not restyle. Ask before changing the design.
5. **Don't guess at log formats.** Inspect real (or synthetic) logs first (Phase 0), then write parsers.
6. If something in this plan conflicts with what you find in the repo, stop and write down the conflict in `NOTES.md` before proceeding.

## 2. Assumed stack (adapt to the existing repo)

- TypeScript + Node CLI (`agent-wrapped`), React for the card renderer, plain SVG for mascots.
- Vitest for unit tests, Playwright for visual and export tests.
- Card renders in a local HTML page served from the CLI, or a standalone static HTML file.
- If the repo already uses a different stack, keep its conventions and keep the module boundaries below.

### Module layout

```
/src
  /ingest        # find + parse session logs -> normalized events
  /metrics       # events -> Metrics (pure functions)
  /archetypes    # scoring, selection, copy tables, config
  /design        # tokens, shapes, fonts, Mascot component, Card component
  /export        # DOM -> PNG (3x, transparent), clipboard, download
  /cli           # `agent-wrapped` command, flags, local server
/fixtures        # synthetic session logs, one per archetype + edge cases
/docs            # DESIGN.md, PLAN.md, NOTES.md
```

## 3. Data contracts

```ts
// Normalized event (output of /ingest). No raw user text beyond what metrics need in memory.
type Event = {
  sessionId: string;
  ts: number;                      // epoch ms
  kind: 'prompt' | 'tool' | 'edit' | 'test' | 'commit' | 'approve' | 'reject' | 'revert' | 'read' | 'search';
  meta?: { words?: number; linesAdded?: number; linesRemoved?: number; files?: number };
};

// Output of /metrics, the only thing the rest of the app sees.
type Metrics = {
  year: number;
  sessions: number;
  hours: number;
  longestSessionMin: number;
  peakHour: number;                // 0-23, local time
  afterMidnightCommits: number;
  activeDays: number;
  longestStreakDays: number;
  weekendsWorked: number;
  avgPromptWords: number;
  acceptRate: number;              // 0-1
  rejectRate: number;
  revertRate: number;
  avgDiffLines: number;
  filesPerChange: number;
  testRuns: number;
  plannedFirstRate: number;        // sessions that started in plan mode / with a plan step
  longestAutoRunMin: number;
  interruptionsPerRun: number;
  subagentsSpawned: number;
  readsBeforeEdit: number;         // average
  netLines: number;                // added - removed
  topicSwitchesPerRun: number;
  phrases: Record<'please' | 'thanks' | 'sorry' | 'continue' | 'areYouSure' | 'why', number>;  // allowlist only
};

type CardModel = {
  archetype: ArchetypeId;
  handle?: string;
  stats: Array<{ label: string; value: string }>;   // exactly 4
  ingredients: string;
  year: number;
};
```

## 4. Phases

Time estimates are for one focused agent plus review; adjust as needed.

### Phase 0: Discovery and scaffolding (0.5 to 1 day)

**Tasks**
- Locate where the agent stores session logs on macOS, Linux and Windows. Document paths and the schema in `NOTES.md`.
- Decide the stack (see section 2); scaffold the repo, lint, test and CI.
- Create the **synthetic fixture generator**: a script that writes realistic fake session logs with controllable traits (night sessions, short prompts, many rejects, long autonomous runs). No real user logs go into the repo.
- Add the fonts (Bowlby One, JetBrains Mono) as local files.

**Done when**
- `pnpm test` runs green on an empty suite; `NOTES.md` lists log locations, schema, and open questions.
- Fixture generator creates 13 labeled fixtures (one per archetype, including Hatchling).

### Phase 1: Ingestion and metrics (1 to 2 days)

**Tasks**
- `/ingest`: stream-parse logs (handle large files, malformed lines, partial sessions, timezone changes). Output normalized `Event`s. Drop raw text immediately after extracting counts (`words`, allowlisted phrase counts).
- `/metrics`: pure functions computing every field in `Metrics`. Define clearly: session boundary (30 min idle gap), "streak" (consecutive local calendar days with at least 1 session), "autonomous run" (continuous tool activity without a human prompt), "plan first" etc. Write definitions in code comments and `NOTES.md`.
- `agent-wrapped stats --json` prints `Metrics`.

**Done when**
- Unit tests cover each metric with hand-checked fixtures, including edge cases: empty history, one session, DST changes, year boundary, duplicate events.
- Runtime under 5 seconds for 100k events; memory flat (streaming).
- A grep test proves no raw prompt text appears in the `Metrics` JSON.

### Phase 2: Archetype engine (1 to 2 days)

**Tasks**
- `/archetypes/config.ts`: for each archetype, a set of weighted sub-scores over `Metrics`, each normalized to 0-1 by fixed reference ranges (no comparison with other users; everything is local). Example: Night Owl = 0.5 * share of activity between 00:00 and 05:00 + 0.3 * `afterMidnightCommits` (capped) + 0.2 * peak-hour proximity to 2 AM.
- Selection: highest score wins. If the top two are within 0.05, break the tie with a fixed priority list defined in config. If `sessions < 10`, return **Hatchling**.
- Copy tables: per archetype, the 4 stat definitions (which metric, label, format function) and the ingredients line, from DESIGN.md section 7. Format values to fit label and value length limits.
- Output a `CardModel`. Include an `explain` field (which metrics drove the choice) for the debug view only; never rendered on the card.

**Done when**
- Each of the 13 fixtures resolves to its intended archetype.
- Property test: scores are in [0,1]; selection is deterministic; same input gives same output.
- Distribution sanity check on 200 randomized fixtures: no archetype exceeds 25% of results (tune weights if one dominates).

### Phase 3: Design system and mascots (2 to 3 days)

**Tasks**
- `/design/tokens`: colors, radii, spacing, fonts exactly as DESIGN.md.
- `/design/shapes`: the shape table as data (`radius` per corner) with an `inner(radius)` helper (`max(r - 16, 12)`). Include a `wordmarkOffset(shape)` helper implementing the clearance formula.
- `<Mascot />`: base body + the expression kit props. Build the 4 approved mascots first by porting geometry from the canvas artboards (Owl, Speed, Skeptic, Architect), then the 9 new ones, following DESIGN.md section 7.2.
- `<Card model archetypeConfig />`: composes the shape, checker border, grid panel, tagline (arc or pill), mascot, meta row, name, stats, ingredients, wordmark. Name font size per archetype; add a text-fit guard that shrinks the name by at most 15% before truncating.
- A dev gallery page `/gallery` showing all 13 cards side by side at 1x and 3x.

**Done when**
- The 4 approved cards match the canvas artboards in Playwright screenshot comparison (tolerance under 1% pixel diff).
- All 13 cards render with no clipped text and the wordmark centered and clear of the border curves (automated check against the clearance formula).
- Contrast check: every ink-on-panel pair is at least 4.5:1.

### Phase 4: Data to card integration (1 day)

**Tasks**
- Wire `Metrics` to `CardModel` to `<Card />`. Format numbers (thousands separators, `H`/`M` durations, `X` suffix) consistently.
- Handle weird data: very long handle (truncate to 20), zero values (use alternative stat from a fallback list so a card never shows "0 of everything" except where it is the joke, such as BLIND MERGES: 0), localized number formats off by default.
- `agent-wrapped` renders the user's real card in a local page.

**Done when**
- Running on each fixture produces the right card with 4 stats and no overflow.
- Snapshot tests for formatting helpers.

### Phase 5: Export and share (1 to 2 days)

**Tasks**
- `/export`: embed fonts as base64, wait for `document.fonts.ready`, capture the card node only at 3x (1020 × 1860) with a transparent background. Add "Download PNG", "Copy image", and "Download with backdrop" buttons.
- Alpha test: corners and the pixels just outside the curves are alpha 0 for every shape.
- Filename: `agent-wrapped-<year>-<archetype-slug>.png`. Alt text per DESIGN.md section 11.
- Optional share intent: open X's compose URL with a short prefilled text (no data), the user attaches the image themselves.
- Test how X renders the transparent PNG versus the backdrop version, and pick the default.

**Done when**
- Export works in Chromium, Firefox and Safari; PNGs open correctly with transparency; file size under 600 KB.
- Playwright test decodes the PNG and asserts alpha at the corners and a sample of outside pixels equals 0, and that the grid appears only inside the panel.

### Phase 6 (optional): Reveal and story viewer (2 to 3 days)

- A short reveal animation: checker border draws in, mascot pops, stats count up (respect `prefers-reduced-motion`).
- Optional story mode: 5 to 8 swipeable screens (hours, rhythm, funny moments) ending on the share card. Only start after Phases 0 to 5 are shipped and validated.

### Phase 7: Privacy, QA and launch (1 to 2 days)

**Tasks**
- **Privacy audit:** automated test scans every rendered card and every exported PNG's embedded metadata for anything that looks like a path, URL, email, repo name or prompt text from the fixtures' deliberately planted "canary" strings. Strip PNG metadata.
- Verify zero network requests during `agent-wrapped` (Playwright network assertion).
- Visual regression suite covering all 13 cards.
- Dogfood with about 10 real users: ask "does it feel flattering and funny, or surveilling?" and "is it accurate?" Tune archetype weights and copy from the feedback.
- README with install, command, privacy statement and screenshots.

**Done when**
- All checks green in CI; canary strings never appear; at least 8 of 10 dogfooders say the archetype "felt right" or "was funny".

## 5. Test and quality gates (every phase)

- Lint, typecheck and unit tests pass before moving on.
- No new dependency without a one-line reason in `NOTES.md`.
- Commit per task with clear messages; keep PRs small and phase-scoped.
- Visual changes require updated screenshots plus a note on what changed and why.

## 6. Naming

**Decision: Agent Wrapped.** It says what it is at a glance: your year with your coding agent, wrapped up as a card.
Other names considered: Agent Rewind, Agent Recap, My Agent Year, Agent Replay, Devlings, Agentdex, Promptlings.
Caveat: "Wrapped" is closely tied to Spotify. Check trademark, domain, npm and social-handle availability before any public launch (not checked yet). If you ever need to rename, search and replace `agent-wrapped` and `Agent Wrapped` once, and update the card wordmark.
Tagline idea: *Your year with your coding agent, wrapped.*

## 7. Open questions for the human

1. Which agent's logs ship first (and are there other agents to support later)?
2. Run the availability and trademark check on "Agent Wrapped" before launch.
3. Final check on the card wordmark ("WRAPPED") once the name is cleared.
4. Handle on the card: ask the user at export time, or leave it blank by default?
5. Rarity or "holo" variants in v1, or after launch?
