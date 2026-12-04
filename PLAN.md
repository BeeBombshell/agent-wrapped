# PLAN.md: Agent Wrapped (your year with your coding agent)

> Project name: **Agent Wrapped**. CLI command: `agent-wrapped`. Package/repo slug: `agent-wrapped`.
> This plan records the original phases and remaining verification gates. See [architecture.md](architecture.md) for the current data flow and [DESIGN.md](DESIGN.md) for the visual specification.

## 0. Goal

A local-first command that reads a person's coding-agent history, assigns them one **archetype** (a mascot character), and produces **one shareable die-cut card** (PNG, transparent outside the shape) for posting on X and elsewhere.

**Non-goals (v1):** leaderboards, team or manager views, any upload of session data, a story-style multi-card flow (that is Phase 6B, optional).

## 1. Principles for the agent doing the work

1. **Local only.** Process approved logs locally. The user controls sharing the exported PNG or opening an X draft with a short summary and displayed stats.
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
  /ingest        # adapter registry and local history readers → normalized events
  /metrics       # events -> Metrics (pure functions)
  /archetypes    # scoring, selection, copy tables, config
  /design        # tokens, shapes, fonts, Mascot component, Card component
  /export        # DOM → PNG (3x, transparent), metadata stripping, alt text
  /cli           # `agent-wrapped` command, flags, local server
/fixtures        # synthetic session logs, one per archetype + edge cases
/docs            # engineering notes, metric definitions, tester guide
/site            # public website, sample gallery, and feedback endpoint
```

## 3. Data contracts

These are the initial design contracts. The shipped [event](src/ingest/types.ts), [metrics](src/metrics/types.ts), and [card](src/archetypes/types.ts) types define the current fields.

```ts
// Normalized event (output of /ingest). No raw user text beyond what metrics need in memory.
type Event = {
  provider: 'codex' | 'claude' | 'cursor' | 'antigravity';
  surface: 'cli' | 'ide';
  sessionId: string;                // salted hash of the native id; never the native id itself
  ts: number;                      // epoch ms
  kind: 'prompt' | 'tool' | 'edit' | 'test' | 'commit' | 'approve' | 'reject' | 'revert' | 'read' | 'search';
  meta?: { words?: number; linesAdded?: number; linesRemoved?: number; files?: number };
};

// Output of /metrics, the only thing the rest of the app sees.
type Metrics = {
  year: number;
  providers: string[];             // agents that contributed data
  coverage: Record<string, Record<string, number>>;  // metric -> provider -> 0..1 share of sessions where it was observable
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

**Suggested order:** 0, 1, 1B, then 2 and 3 (they can run in parallel), 4, 5, then 6 (card screen and reveal) and **1C (IDE surfaces)** in either order, then 7. The story viewer (6B) stays optional.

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

### Phase 1B: Multi-agent adapters (3 to 5 days; Cursor first, Antigravity as a gated spike)

One combined report across all of a person's agents, with `--agent <name>` (repeatable) to filter to one or more. Default is all agents that were detected **and** that the person approved (see consent below).

**Tasks**
- **Adapter registry.** Each adapter implements `discover()`, `read()` (streams `Event`s with `provider` set) and `diagnose()`. Adapters own per-provider dedupe and ordering of their sessions before aggregation. Move Codex and Claude behind this boundary first, with golden-output tests proving `stats --json` is unchanged.
- **CLI.** Keep repeatable `--logs`, but make it typed (`--logs cursor=/path/to/state.vscdb`) because formats differ; add repeatable `--agent`.
- **Consent.** On first run, list the detected sources and ask per agent before reading anything. Remember choices locally. Never read an agent the person did not approve.
- **Cursor adapter (ship first).** Read-only SQLite on desktop `state.vscdb`.
  - Do not open the live database for writing or leave lock or `-shm` side effects. Open read-only, or copy the db and its `-wal` into a private temp dir (mode 0700), read, then delete it.
  - **Allowlist the keys and tables** you read (conversation and message records only). Never read auth, account or token entries that live in the same database.
  - Validate against a few controlled conversations (roles, timestamps, edits, tool calls) before trusting counts. Skip events without a trustworthy timestamp; do not guess timestamps. Report partial coverage.
  - Start with macOS paths; verify Windows and Linux discovery before claiming support. Note which Cursor surfaces are covered (desktop chat and agent only, not other surfaces) in `diagnose()`.
- **Antigravity adapter (spike with a release gate).** First look for a local export. If none has enough detail, run controlled sessions to check whether the local databases expose conversation identity, timestamps and activity reproducibly. Ship an opt-in adapter only when the gate below passes. If only a stable export passes, ship **export import** first.
  - **Apply the gate per surface** (for example Antigravity CLI and Antigravity IDE are separate surfaces). Each surface ships only when it passes on its own; a pass for one does not cover the other. Release notes and `diagnose()` must say exactly which surfaces are included.
  - **Gate (all must hold):** results reproduce across at least 2 app versions; at least 90% of counted events have trustworthy timestamps; counts match a hand-checked controlled session within 5%; schema changes fail soft with a diagnostic.
- **Combined metrics.** Compute everything from normalized events across providers. Two agents used on the same day count as **one active day**; streaks use the union of days. **Hours** are the union of session intervals, not the sum, so overlapping use is not double counted. Session boundaries (30-minute idle gap) are applied per provider, not across providers.
- **Coverage.** Track coverage by provider and metric. Compute a metric (for example plan-first rate) only over sessions where the behavior is observable. When coverage is below a threshold (default 70%), mark the metric `unavailable` and use a fallback stat on the card.
- **Failure isolation.** A locked database or changed schema in one adapter must not break the others: skip it and surface a short diagnostic line (no paths, no IDs).
- **Privacy.** Keep prompts, paths, native IDs and tool payloads out of JSON and cards. Hash native IDs with a per-run salt.

**Surface coverage UX**
- Add `surface: 'cli' | 'ide'` to `Event` (and to coverage tracking) next to `provider`.
- If an unsupported surface is detected (for example IDE history exists but only the CLI adapter is validated), say so in the local report: "Detected Antigravity IDE history; not included yet." Do not silently under-count. Never show the card as complete coverage when a detected surface is excluded.
- Antigravity IDE follow-up (after the CLI release): check whether Export Chat includes tool calls and edits; if not, run controlled sessions across 2 IDE versions against the same gate. Do the same surface check for Cursor (desktop chat and agent versus any CLI).

**First milestone**
- `agent-wrapped stats --json --agent cursor` returns verified session, active-day and prompt metrics from a local Cursor install.
- A mixed Codex + Claude + Cursor fixture verifies deduplication, shared calendar totals, union-of-intervals hours and privacy (planted canary strings, including a fake token in an unrelated table, never appear in output).

**Done when**
- Codex and Claude output is byte-compatible with the pre-refactor golden files.
- Each adapter has fixtures for: empty history, locked DB, changed schema, missing timestamps.
- Antigravity does not ship in the default build until the gate passes.

### Phase 1C: IDE surfaces

Antigravity through T3 Code and the experimental standalone Antigravity IDE importer are implemented. Each is offered separately in source selection. Controlled count comparisons and additional platform checks remain open.

**Tasks**
- **Antigravity IDE, step 1: Export Chat.** Check whether the IDE's Export Chat output includes agent activity (tool calls and edits) and trustworthy timestamps. If yes, build an export-import adapter first (more stable than reading databases).
- **Antigravity IDE, step 2: local databases.** If Export Chat is not enough, run controlled sessions across at least 2 IDE versions and compare conversation identity, timestamps, activity counts and edit counts with the hand-checked results.
- **Cursor surfaces.** Confirm which Cursor surfaces the current adapter covers (desktop chat and agent versus any CLI) and add any that pass.
- **Offer the experimental standalone import in source selection.** A plain CLI run or `--agent antigravity` finds the standard directory and offers it separately from Antigravity CLI and T3 Code. Inclusion requires a choice for that source or an explicit approval in the run. Explicit `--logs` runs stay scoped to the supplied paths.
- **Verify first-run behavior before release.** Test discovery, saved choices, denial, and a changed schema with an isolated home. Confirm that an unreadable or unsupported standalone database produces a diagnostic while other Antigravity history still contributes. Verify additional platform paths before advertising discovery on those platforms.
- Record version-by-version notes in `NOTES.md`.

**Ship-or-wait rule**
- Passes the Phase 1B gate (reproducible across 2 versions, at least 90% trustworthy timestamps, counts within 5%, schema changes fail soft): include it in the next release.
- Passes only as an export import: ship export import only, labeled as such.
- Fails: keep the "detected, not included yet" message and revisit when the app changes.

**Done when**
- Each added surface has controlled-session fixtures and passes the gate on its own.
- The mixed fixture (CLI + IDE for the same agent) shows correct deduplication, shared calendar totals and union-of-intervals hours.
- Privacy canaries (including auth-style tokens) never appear in output.

### OpenCode and GitHub Copilot CLI

The local adapters use the existing discovery, consent, and coverage flow. OpenCode reads supported SQLite layouts through the snapshot reader. GitHub Copilot CLI reads local session event logs. See the [source table](README.md#local-history-sources) for paths and import commands. Verify provider-version and platform coverage before expanding support claims.

### Phase 2: Archetype engine (1 to 2 days)

**Tasks**
- `/archetypes/config.ts`: for each archetype, a set of weighted sub-scores over `Metrics`, each normalized to 0-1 by fixed reference ranges (no comparison with other users; everything is local). Example: Night Owl = 0.5 * share of activity between 00:00 and 05:00 + 0.3 * `afterMidnightCommits` (capped) + 0.2 * peak-hour proximity to 2 AM.
- **Coverage-aware scoring.** If a metric is `unavailable` (see Phase 1B), drop its sub-score and renormalize that archetype's remaining weights. Do not let missing data count as zero. Show a fallback stat from DESIGN.md when a card stat is unavailable.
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

### Phase 6: Card screen and reveal animation (2 to 3 days)

Reference: **DESIGN.md section 13** and the canvas boards *Card screen (light and dark)* and *Accent per archetype*.

**Tasks**
- **Card screen UI.** Replace the plain page with the minimal layout: eyebrow, headline, one line of copy, actions, privacy note, grid background and glow (DESIGN.md 13.1 and 13.2). Responsive: desktop split layout and mobile stack.
- **Themes.** Light and true-black dark, following the system setting with a remembered manual toggle (13.3). The card stays identical in both.
- **Accent system.** Implement the per-archetype accent tokens (light and dark columns in 13.4) and the glow rule. The accent applies to the eyebrow, the headline word, the logo mark and links. Add a contrast test for every archetype in both themes.
- **Copy line.** Generate the one-line summary from two or three real stats per archetype using fixed templates (no user text). Keep it affectionate, never ranking.
- **Actions.** Primary `Download PNG`, secondary `Copy image`, `More options` (backdrop download, alt text). Replace inline status text with a toast.
- **Reveal animation.** Implement the sequence in DESIGN.md 13.5 with CSS (`opacity`, `transform`, `clip-path` only). Play once on first view, skippable by click or tap, replay button, actions usable at any time, and `prefers-reduced-motion` shows the final state.
- **Export unaffected.** The PNG must not include the grid, glow, shadow, tilt or float; only the card.
- Partial-coverage line under the copy (13.6).

**Done when**
- All 13 archetypes render the screen in light and dark with the right accent; contrast checks pass (3:1 for the headline word, 4.5:1 for small text).
- Reveal runs at 60fps on a mid-range laptop and phone, with no layout shift, and can be skipped.
- With reduced motion on, nothing animates.
- The exported PNG is byte-identical regardless of theme, tilt or reveal state, and alpha at the corners is still 0.
- Playwright screenshots (light and dark, desktop and mobile) are added to the visual regression suite.

### Phase 6B (optional): Story viewer (2 to 3 days)

- Optional story mode: 5 to 8 swipeable screens (hours, rhythm, funny moments) ending on the card screen. Start only after Phases 0 to 6 are shipped and validated.

### Phase 7: Privacy, QA and launch (1 to 2 days)

**Tasks**
- **Privacy audit:** include canary strings for prompts, paths, native IDs and auth-style tokens planted in each agent's fixture data (including tables the adapters must never read). Automated test scans every rendered card and every exported PNG's embedded metadata for anything that looks like a path, URL, email, repo name or prompt text from the fixtures' deliberately planted "canary" strings. Strip PNG metadata.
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
4. Resolved. Ask for an optional handle when opening an interactive card preview.
5. Rarity or "holo" variants in v1, or after launch?
6. Should the card show how many agents were included (for example a small "ACROSS 3 AGENTS" line), and should multi-agent users get their own archetype (for example a "Juggler")?

## 8. npm release plan

The first release candidate started at `3f62d68` with the original four-adapter canaries and browser privacy checks. [package.json](package.json) allowlists the compiled CLI, preview assets, and third-party notices. Apply the gates below to the exact candidate for each subsequent release.

### Remaining work for 0.2.1 and the public launch

The last audit confirmed that npm serves `0.2.0` and that the deployed tester guide still pins `0.1.1`. The working tree already fixes Copilot discovery when an empty session directory sits beside a valid one. It also adds the optional handle prompt and updates the site’s provider list.

1. **Close the name and support decisions.** Record the naming review for Agent Wrapped and the card wordmark. Verify Copilot CLI, VS Code Agent Host, and OpenCode using controlled sessions, with app versions and platforms recorded. Scope the claims in the README, landing page, and tester guide to the verified surfaces. Keep standalone Antigravity IDE labeled experimental.
2. **Add the site address to the share image.** Put `wrapped.beebombshell.com` in small, readable type inside the card silhouette, near the wordmark. Carry it through transparent PNGs, backdrop PNGs, and clipboard exports. The [X draft](src/app/CardExport.tsx) already links to the site. That link gives viewers a destination they can click, and the printed domain gives people a way to find the project when the image is reposted by itself. The landing page provides the npm install command. Check all 13 shapes for clearance and contrast, check readability at mobile feed size after X processes a synthetic image, and refresh affected baselines and site assets.
3. **Cut and test the 0.2.1 candidate.** Bump the package version and set the tester guide pin in [site.config.mjs](site/site.config.mjs). Run CI and the clean-tarball smoke tests below on the final commit, including Copilot discovery, the handle prompt, browser export, and privacy checks. Record the commit, tarball checksum, supported platforms, and results. Check native Safari if the release copy claims Safari support.
4. **Run the tester round on that tarball.** Use the updated tester guide and verify feedback storage in a staging deployment. Record at least 10 testers across the advertised sources and a mix of platforms, with at least 8 saying the card felt right or was funny. Fix blockers and rerun the affected checks on the final candidate.
5. **Publish and deploy.** Publish the verified tarball as `0.2.1` and smoke-test that exact version from npm. Deploy the updated site with `SITE_URL=https://wrapped.beebombshell.com`. Confirm the live tester pin, canonical URL, absolute social image URLs, and a test feedback submission saved in production. Remove the test submission, then use the site URL in the launch post.

#### Candidate verification

- The card footer, exported images, and site samples now carry the public domain. Browser checks cover all 13 shapes, confirm the address renders into the PNG, and check card clearance, contrast, export privacy, and clipboard and backdrop paths. A mobile-sized rendering was reviewed locally. The X-processed image check is pending.
- Lint, typecheck, all 35 unit tests, and all 70 browser tests passed in the Linux Node 22.13.0 environment. The 53 Chromium and WebKit tests also passed on macOS. Native Safari verification is pending.
- The clean-built `0.2.1` tarball has SHA-256 `91a5d9e64052b192ca5eec55a42341aa27c7f6676a032cb6c1d5fd2ff5f6ebac`. Clean installs passed on Node 22.13.0 and 24.4.1. The installed CLI also served its preview with external networking disabled.
- OpenCode 1.2.15 on macOS produced a controlled local session with one conversation and a four-word prompt. The installed candidate reported both counts correctly. Copilot discovery passed with synthetic CLI event logs and an empty sibling directory. Live Copilot CLI and VS Code Agent Host verification are pending.
- The production-configured site builds with the `0.2.1` tester pin and absolute social image URLs. A full form submission persisted in local D1 and redirected to the thank-you page. Hosted feedback storage, name clearance, and the tester tally remain open before publication and deployment.

### 1. Clear the name and choose the supported surfaces

- Check `Agent Wrapped` and the `WRAPPED` card wordmark for trademark and brand-confusion risk in the intended launch markets, including Spotify's use. Record the decision and check npm name, domain, and social-handle availability. If the name needs to change, update the package, bin, card wordmark, export filename, and docs before generating release screenshots. Consider the local consent and theme paths when renaming.
- Confirm the README’s source, platform, and metric claims against the candidate’s adapter tests and engineering notes. Carry forward coverage handling for incomplete inputs.
- Keep the standalone Antigravity IDE import labeled experimental until its gate passes across two app versions, with at least 90% trustworthy timestamps, counts within 5% of hand-checked sessions, and a diagnostic for unsupported schemas. Verify OpenCode and Copilot CLI against controlled sessions and record the versions and tested platforms.

### 2. Build and smoke-test the npm tarball

- Confirm the first published version and license. Allowlist the compiled CLI, its runtime imports and the built preview assets, including fonts. Include the applicable license and bundled-font notices. Check the CLI shebang and npm bin entry. Start packaging from a clean build so old output cannot land in the tarball.
- Run `npm pack --dry-run --json`, inspect the file list for the expected runtime assets and unwanted source, tests, fixtures, or local data, then create the candidate tarball with `npm pack`. Install it in a clean temp project outside the repo. On the declared minimum Node version and a supported current version, run `--help`, `stats --json`, and the default preview using synthetic history. Confirm the installed CLI loads its own JS, CSS, and fonts, downloads a PNG, and stops cleanly. Test the documented platforms, including SQLite-backed paths wherever support is claimed.

### 3. Close privacy and visual QA

- Run the existing privacy check against the installed candidate. Confirm all approved fixture sources contribute, then scan JSON stats, diagnostics, preview HTML and data, and exported PNGs for the planted strings. Confirm transparent and backdrop downloads and clipboard images decode with the expected PNG chunk allowlist. Require zero off-origin browser requests and WebSockets during preview and export, with the CLI's own loopback origin serving the local UI. Exercise the CLI with external egress blocked so a browser-only assertion also has a CLI-side check.
- Run lint, typecheck, unit tests and Playwright in CI. Compare the gallery against the checked-in platform baselines and review any differences. Run the gallery and export checks for all 13 archetypes and the light/dark desktop/mobile preview checks. Spot-check native Safari and a synthetic PNG after X processing before claiming those behaviors in the docs.

### 4. Dogfood the candidate and finish the README

- Recruit at least 10 people to install from the tarball and run it on their own local history. Cover each advertised source and a mix of agents and operating systems. Ask whether the card felt right or funny, whether it felt intrusive, and whether numbers seemed accurate. Collect ratings and sanitized feedback. Require at least 8 of the first 10 to say the result felt right or was funny, fix release-blocking findings, and rerun affected checks after any scoring or copy changes.
- Interactive previews ask for an optional handle. Enter skips it, `--handle` supplies it, and `--no-handle` bypasses the prompt. Defer story mode, rarity variants, and a multi-agent archetype until after the first release.
- Put the npm install and first-run commands ahead of contributor setup. Document consent, supported surfaces and platform limits, local network behavior, the handle flag, and how to export. Add preview and card screenshots generated from synthetic data using the final wordmark. Verify the screenshots render on npm if they are hosted outside the tarball.

### 5. Hand off the verified release

- From the final release commit, rerun CI and the clean-install smoke test on the exact tarball intended for publication. Record the commit, package version, tarball checksum, name decision, supported surfaces, platform results, and dogfood tally. Confirm publish access and the registry and dist-tag for the chosen package name.
- Hand the verified tarball and publish command to the maintainer. After publication, install the exact version from npm in a clean directory and repeat `--help`, `stats --json`, and preview/export smoke checks.
