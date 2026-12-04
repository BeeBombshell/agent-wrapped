# Project Notes (`NOTES.md`)

Engineering notes for Agent Wrapped, including historical observations, schema discoveries, and verification gaps. See the [architecture guide](../architecture.md) for the current data flow and the [CLI source table](../README.md#local-history-sources) for discovery paths.

---

## 1. Coding-Agent Session Log Locations & Observed Schemas

Observed on macOS during Phase 0 discovery (key structures only; zero user text retained):

### Claude Code
- **macOS:** `~/.claude/projects/<encoded-workspace-path>/<session-id>.jsonl`
- **Linux / Windows (expected):** `~/.claude/projects/.../*.jsonl` (under `$HOME` / `%USERPROFILE%`)
- **Observed JSONL line keys:**
  - `system`: `parentUuid`, `isSidechain`, `userType`, `cwd`, `sessionId`, `version`, `gitBranch`, `type`, `subtype`, `content`, `level`, `timestamp`, `uuid`, `isMeta`
  - *(Note: full parser in Phase 1 should inspect `user`, `assistant`, and `tool_use` / `tool_result` record shapes across sample logs before finalizing event mapping.)*

### OpenAI Codex CLI
- **macOS:** `~/.codex/sessions/<YYYY>/<MM>/<DD>/<session-file>.jsonl`
- **Linux / Windows (expected):** `~/.codex/sessions/.../*.jsonl` (under `$CODEX_HOME` or `$HOME/.codex` / `%USERPROFILE%\.codex`)
- **Observed JSONL record `type` values & keys:**
  - `session_meta`: `timestamp`, `ordinal`, `type`, `payload` (`session_id`, `id`, `cwd`, `originator`, `cli_version`, `source`, `model_provider`, `context_window`)
  - `event_msg`: `timestamp`, `ordinal`, `type`, `payload` (`type`, `thread_id`, `thread_settings` including `approval_policy`, `collaboration_mode`)
  - `response_item`: `timestamp`, `ordinal`, `type`, `payload` (`type`, `id`, `role`, `tools`), `metadata`
  - `turn_context`: `timestamp`, `ordinal`, `type`, `payload` (`turn_id`, `root_turn_id`, `approval_policy`, `collaboration_mode`, `effort`, `sandbox_policy`)
  - `token_usage_record` & `world_state`: token accounting and environment snapshots

### Additional directories observed during Phase 0
- `~/.cursor`
- `~/.local/share/opencode` and `~/.config/opencode`
- `~/.gemini`
- `~/.t3`

---

## 2. Original plan and design reconciliation

Per `PLAN.md` §1.6, conflicts or gaps discovered before implementation are recorded here:

- **Reference Artboards Located:** All 13 Design canvas PNG artboards (`Archetype · <Name>.png`) are present in `public/cards/`. All 13 are `680 × 1240` (2×) RGBA PNGs with opaque white corner pixels. Phase 3 Playwright comparisons capture the live 1× card at 2× device resolution against a white backdrop. Phase 5 separately verifies 3× (`1020 × 1860`) transparent alpha=0 corners.

1. **Doc paths (`/` vs `/docs`):**
   - `PLAN.md` §2 lists `/docs` for `DESIGN.md`, `PLAN.md`, `NOTES.md`.
   - Both `PLAN.md` and `DESIGN.md` were placed at the repository root. We keep them at the root so existing links remain intact, place `decisions.md` at the root as requested, and keep `NOTES.md` in `docs/NOTES.md`.
2. **Ingestion-to-metrics contract gap (`EventMeta` vs `Metrics`):**
   - `PLAN.md` §3 defines `EventMeta` with only `{ words, linesAdded, linesRemoved, files }`, which cannot transport extracted allowlisted phrase hits (`please`, `thanks`, `sorry`, `continue`, `areYouSure`, `why`), plan-mode markers (`plannedFirstRate`), subagent spawns (`subagentsSpawned`), or topic switches (`topicSwitchesPerRun`) from `/ingest` to `/metrics`.
   - The first Phase 1 slice adds `phraseHits` and `planMode` to `EventMeta`. Subagent and topic-switch signals are pending.
3. **Metrics fields needed by `DESIGN.md` §7 cards vs `PLAN.md` §3 `Metrics` contract:**
   - Several card stats shown in `DESIGN.md` §7.1–7.2 do not yet have dedicated fields in `PLAN.md` §3 `Metrics`:
     - `FASTEST FIX` (Speedrunner) — needs shortest fix duration or fallback stat.
     - `TESTS BEFORE COMMIT` (Surgeon) — needs ratio of commits preceded by a test run.
     - `DAYS OFF` (Streaker) — derivable from `activeDays` vs calendar days in target year.
     - `POLITE PROMPTS` (Diplomat) — needs count/share of prompts containing polite phrases.
     - `STACK TRACES SOLVED` (Detective) — needs fail→edit→pass sequence count or fallback.
     - `FILES DELETED`, `DUPLICATES MERGED`, `RENAMES` (Refactorer) — often unavailable in raw agent JSONL logs without git/tool inspection; needs fallback stats or heuristic derivation.
     - `"MAKE IT POP"` & `VIBES CHECKED` (Vibe Coder) and `"FIRST I NEED TO"`, `SIDE QUESTS`, `TABS OPEN` (Yak Shaver) — `"MAKE IT POP"` / `"FIRST I NEED TO"` are not yet in `ALLOWLISTED_PHRASES`, and `TABS OPEN` cannot be reliably read from agent logs alone.
     - `FIRST PROMPT` date (Hatchling) — needs `firstPromptTs` in `Metrics` or a fallback stat.
   - Resolution path: keep `PLAN.md` §3 `Metrics` fields exact for Phase 1 compatibility, then decide in Phase 1/2 whether to extend `Metrics` with optional derived fields or map via `DESIGN.md` / `PLAN.md` Phase 4 fallback stats.
4. **Wordmark clearance formula vs `DESIGN.md` §7.3 per-archetype margins:**
   - Using `DESIGN.md` §2 (`W = 308`, required half-width `>= 112px`), `wordmarkOffset()` computes:
     - **Surgeon** (Capsule, `R = 154px`): `49px` (at `48px` half-width is `111.71px`, vs `34px` in `DESIGN.md` §7.3).
     - **Streaker** (Egg, elliptical inner bottom `154px × 184px`): `58px` (circular approximation gave `49px` / `104.6px` half-width, vs `42px` in §7.3).
     - **Detective** (Mirror leaf) & **Refactorer** (Three-corner): `60px` (vs `34px` in §7.3).
     - **Hatchling** (Chick, `R = 84px`): `48px` (vs `8px` in §7.3).
     - **Vibe Coder** (Blob, elliptical inner bottom): uses the elliptical clearance formula against `innerX`/`innerY` (`60px` vs `44px` in §7.3).
     - **Architect** (Leaf, `190px` outer BR): `61px`.
   - Verify actual visual placement on rendered cards against `public/cards/*.png` in Phase 3 before deciding whether to keep formula-derived offsets or adjust per-archetype margins.
5. **Leaf & Blob corner radii (`DESIGN.md` §6):**
   - `DESIGN.md` §6 lists `Leaf` as `190 26 190 26 (clamped to 170 if needed)`. Inspection of `public/cards/Archetype · Architect.png` matches the nominal `190px` Leaf corner (`190 + 26 = 216 <= 340`, so no CSS clamping is needed), and `src/design/shapes.ts` now uses `[190, 26, 190, 26]`. `Blob` (`220 120 200 140 / 160 220 180 200`) also exceeds `170px` on individual corners while `220 + 120 = 340` fits the card width.

---

## 3. Dependency Log

Per `PLAN.md` §5 ("No new dependency without a one-line reason in `NOTES.md`"):

- `react`, `react-dom`: UI card and gallery renderer required by `PLAN.md` §2.
- `typescript`, `@types/node`, `@types/react`, `@types/react-dom`: TypeScript compiler and type definitions for CLI, core logic, and React UI.
- `vite`, `@vitejs/plugin-react`: Fast local dev server and static bundle builder for the card UI and `/gallery`.
- `vitest`: Unit, property, and fixture test runner specified in `PLAN.md` §2.
- `tsx`: Runs TypeScript CLI and fixture generator scripts directly during development.
- `@biomejs/biome`: Single-tool linter and formatter replacing separate ESLint + Prettier configs.
- `@fontsource/bowlby-one`, `@fontsource/jetbrains-mono`: Source packages providing local `.woff2` files (`Bowlby One` 400, `JetBrains Mono` 500 & 800) copied into `src/design/fonts/` for offline rendering and base64 PNG embedding.

- `@playwright/test`: Runs the gallery in Chromium and captures the four approved cards for visual comparison.
- `pngjs`, `pixelmatch`: Decode the gallery and Design canvas PNGs, compare their pixels, and emit a diff image on failure.

---

## 4. Original open questions (`PLAN.md` §7)

1. Which additional coding agents should be supported after the initial Codex CLI and Claude Code parsers?
2. Availability and trademark check on **"Agent Wrapped"** before public release.
3. Final sign-off on card wordmark (**"WRAPPED"**) once naming is cleared.
4. Resolved in the current source build. The terminal asks for an optional handle after source selection.
5. Rarity or "holo" variants (`DESIGN.md` §12) in v1 or post-launch?

## 5. Original Phase 1 Ingestion and Metric Definitions

- **Inputs.** Discover present Codex CLI `sessions` and Claude Code `projects` trees under their configured home directories. Archived rollouts and dedicated Claude subagent and tool-result directories are outside the default scan. Explicit `--logs` inputs override discovery. The reader streams one file at a time, skips malformed JSONL (including a truncated final line), and uses a bounded recent-ID cache for duplicate Codex ordinals or Claude UUIDs within a file. It scans canonical paths once. The first slice assumes records are written in approximate chronological order within a provider session.
- **Normalized activity.** Codex uses user `response_item` messages, recognized tool calls and `task_complete` markers. Claude uses user text and assistant text/tool-use blocks, excluding tool results, sidechains and metadata. Native session IDs are hashed, and normalized prompt metadata holds word counts and case-insensitive whole-phrase allowlist hits. Words are whitespace-separated. Records without a usable timestamp or activity are skipped.
- **Sessions and duration.** For each provider session, a gap of at least 30 minutes between recognized events starts a new activity window. Duration is elapsed time from the first to last event in each window. A one-event window has zero duration, and windows are calculated using only events in the selected local year. `hours` sums window durations, including any overlap between different provider sessions.
- **Activity calendar.** The host timezone (or `TZ`) determines an event's calendar year, date and hour. An active day has at least one recognized event. A streak counts consecutive local calendar dates. `weekendsWorked` counts active Saturdays and Sundays. Peak hour counts events and chooses the earlier hour in a tie. The 00:00–04:59 local window supplies `afterMidnightCommits`.
- **Plan and tool metrics.** A window starts in plan mode when its first prompt is flagged as plan mode, or when its first tool call is a recognized plan action. Reads are counted before each edit, then reset. The average includes edits without preceding reads. Test and midnight commit counts use recognized tool calls and simple command prefixes. They estimate activity attempts and do not verify command outcomes.
- **Remaining Phase 1 work.** Approval, rejection, revert, diff, net line, files-per-change, subagent, topic switch and autonomous-run fields still carry the empty-metrics defaults. Extend the parsers and test these fields before closing Phase 1. Cross-file replay and out-of-order session segments need broader deduplication and ordering coverage. Verify more provider versions and platforms before release.

The built CLI processed 100,000 synthetic Codex prompt records from one session in 0.75 seconds on the development Mac (about 94 MiB peak RSS). The JSON contained the expected counts and omitted the planted prompt canary. This measures the first slice on one input shape.

## 6. Phase 1B Compatibility and Implementation

- The Phase 1 CLI accepts untyped JSONL paths, opens detected history without first-run consent, and emits a JSON object without provider metadata. Phase 1B makes typed sources and consent explicit and adds coverage to the default JSON. A legacy JSON projection supports byte-level comparisons for Codex and Claude fixtures. The corrected union of session intervals can intentionally change old totals when sessions overlap.
- The existing collector also assumes approximate per-session ordering and sums overlapping activity windows. Phase 1B orders and deduplicates input before collection and computes the union across all agents.
- Phase 1 has no card scoring engine yet. Phase 1B exposes metric availability for Phase 2 to consume.
- Node’s built-in `node:sqlite` provides dependency-free SQLite reads and a disk-backed queue for larger streams. Node 22.13 enables it without a flag. The module loads for a SQLite snapshot or when ordered events exceed the in-memory queue.

- **Cursor desktop.** Verified macOS discovery at `~/Library/Application Support/Cursor/User/globalStorage/state.vscdb`. The adapter checks file metadata around a copy of the database and any committed WAL, opens the snapshot read-only inside a private temporary directory, and walks only `composerData:*` and linked `bubbleId:*` entries in `cursorDiskKV`. It accepts ISO message timestamps with a timezone and reports missing or incomplete rows. Cursor plan state is currently unavailable. The parser mapping was checked against the observed storage schema and verified with controlled synthetic conversations and an approved live-install smoke test. Windows and Linux discovery still need verification.
- **Coverage.** A window is a 30-minute-gap segment of one provider conversation with at least one dated event in the target year. Coverage compares observed windows against all dated windows plus missed inputs for the affected signal. A wholly undated conversation, unreadable source, or malformed JSONL record with unknown date contributes an additional coverage unit when it cannot be assigned to an existing window. The overall threshold is 70% across providers. Undated activity also appears in diagnostics. Session and calendar totals describe dated activity. Duration and peak-hour counts use windows with complete timing, prompt and tool metrics use windows that cover those respective signals, and the plan-first denominator includes only windows with an explicit initial mode or a recognized first planning tool. The CLI emits null approval, rejection, and revert rates in default JSON and preserves numeric zeros in legacy JSON.
- **Antigravity CLI import.** The IDE 2.8.0 lists a generic workbench chat export whose compatibility with agent trajectories is unverified. The CLI's `conversations` command has no export subcommand, and `--output-format stream-json` emits durations without absolute timestamps. The original importer read explicit CLI conversation databases through the same private snapshot reader as Cursor. The CLI now also discovers the standard Antigravity CLI directory. It queries only `trajectory_meta` and `steps`, uses the cascade ID for identity and the recorded step creation timestamp for activity, and reads the payload only for user prompt counts. Tool names come from step metadata. Denied attempts count as generic activity. Tool activity whose classification is unknown lowers tool coverage. Command classification and plan state are unverified. Desktop and IDE history remain outside the verified scope.
- **Antigravity release gate.** Four controlled macOS CLI sessions on 1.5.15 and 1.5.20 each submitted a known prompt against a temporary file. Each version recorded one five-step denied-edit session and one eight-step successful-edit session. All 26 expected steps matched by count, kind, and order, with 26 recorded timestamps inside the corresponding capture windows. The successful runs produced one read-before-edit and changed the file as requested. The denied runs left the file unchanged. Empty, locked, incomplete, and changed databases are covered by synthetic tests. This gate was run with an explicit typed path and saved consent. Current source selection also offers auto-discovered CLI history.
- **Verification.** Golden JSON files were captured from the pre-refactor CLI. The combined fixture exercises duplicate copies, provider-scoped IDs, a shared active day, interval union, and privacy canaries. The built CLI verified all 100,000 events in a synthetic Codex stream in 2.58 seconds on the development Mac (about 87 MiB peak RSS).

## 7. Phase 2 Archetype Scoring

- Scoring uses fixed local reference ranges. Each archetype drops unavailable signals and renormalizes the weights of its remaining signals. The fixed priority order resolves close scores. Fewer than ten sessions select Hatchling. The result exposes the contributing metric names separately from the shareable card model.
- Diff size, changed-file count, and net lines use completed Codex file-change records when available. Older logs can supply measurable `apply_patch` proposals. Diff coverage excludes windows with unmeasurable edits, including deletions whose patch omits the removed contents. Subagent counts measure recognized Codex spawn requests. These counts describe logged requests.
- A tool run spans the first through last tool event between prompts in a window with timing, tool, and prompt coverage. A subsequent prompt counts as an interruption. Topic switches count later prompts that begin with an explicit English detour phrase. Only the presence of a known marker is retained.
- Cards substitute covered aggregate stats for unavailable design placeholders. Patch counts, topic markers, and tool run aggregates retain only counts, timestamps, or boolean flags. Existing `--legacy-json` output retains its original fields and counting rules.

## 8. Phase 3 Card Renderer

- The checked-in PNG artboards guided the reconstruction of the approved mascot geometry, spacing, copy, and dashed rules. The renderer allows the approved three lines of ingredients and places the Architect pill across the curve as shown on the canvas.
- The renderer applies the greater of the canvas wordmark padding and the shape clearance formula with a 9 px allowance for the Bowlby One text bounds. All 13 pass the browser clearance and 4.5:1 contrast checks.
- `/gallery` previews the same card components at 1× and at 3× in a horizontally scrolling row. `pnpm test:visual` saves desktop and mobile gallery previews and the four rendered cards under `test-results/`. It saves pixel diff images when a comparison reaches the 1% threshold.

## 9. Phase 4 Local Card Preview

- The default CLI command uses the same source selection, consent, and metrics as `stats --json`. It prints a per-run URL and serves the built UI and its local fonts on loopback. The current preview bootstraps a placeholder or completed card and can fetch the completed data on loopback. It receives the formatted card model, summary, and source coverage label. The approved card artboards and gallery remain the visual reference. The browser suite saves desktop and narrow preview screenshots under `test-results/`.
- Counts use fixed English notation with compact units when necessary. The copy tables prefer covered nonzero stats and retain a meaningful midnight peak. A covered zero can fill a row when there are too few alternatives. Missing coverage uses a dash. The optional CLI handle is capped at 20 Unicode code points.
- The preview labels sources that contributed activity and sources excluded at consent. Review the JSON report for per-metric coverage and input loss.

## 10. Phase 5 PNG Export

- The local preview captures the card with its existing CSS and embeds its three WOFF2 files as base64. The browser draws the isolated card into a 1020 × 1860 canvas. Transparent is the default from the design spec, and the backdrop version uses the preview's warm neutral background. Both versions use the documented PNG filename. No new dependencies.
- The Playwright export checks decode both formats for all 13 cards, verify the size budget and transparency along each curve, and sample the grid and checker border. The suite also checks clipboard export and share alt text. Updated desktop and narrow preview screenshots show the new controls in `test-results/`.
- Native Safari and post-processing on X still need live verification. Playwright WebKit covers the export flow at the engine level.
- macOS compares the four gallery screenshots directly with the approved canvas artboards. Linux Chromium renders the bundled fonts differently, so the gallery compares against reviewed Linux screenshots using the same 1% limit. The export comparisons use a live reference from the same browser and OS.

## 11. Phase 6 Card Screen and Reveal

- The preview shows a checker outline while metrics compute and labels the sources that contributed or were excluded. The manual theme preference is stored locally alongside consent settings.
- The card screen has desktop and mobile screenshot baselines in light and dark for the Chromium runs on macOS and Linux. They cover the new layout, accent colors, and export controls. Browser tests also check that the reveal can be skipped and replayed without layout shifts, reduced motion suppresses animation, and theme and motion leave the exported PNG bytes identical.

## 12. Phase 7 Privacy and QA

- The export pipeline keeps only the PNG chunks needed to decode the canvas pixels, including transparency. It strips metadata before handing the image to the download or clipboard action.
- The preview tests inspect exported PNG chunk types for all 13 archetypes. A combined fixture verifies that Codex, Claude, Cursor, and Antigravity contributed and checks the page, preview responses, and both download variants for planted prompt, path, URL, email, repo name, native ID, and token strings. The SQLite fixtures also carry account tokens in unrelated tables. The test injects a PNG text chunk to exercise the metadata removal and verifies that the browser makes no requests outside the preview’s loopback origin.

## 13. Phase 1C: Antigravity IDE surfaces

**Gate results (observed 2026-11-30, macOS, T3 Code / AGY IDE current release):**

- **DB location:** `~/.t3/userdata/providers/antigravity/<fingerprint>/antigravity-acp/conversations/*.db`
  - One UUID-named `.db` per conversation thread; fingerprint directory name varies per install.
  - `conversation_summaries.db` in the same `antigravity-acp/` root stores titles + previews but no step data.
- **Schema:** Identical to the CLI schema (`trajectory_meta` + `steps`, same column names). `source=17`, `trajectory_type=4` — same values as CLI. Surface is determined by the discovery path, not by any field in the DB.
- **New step type:** `step_type=101` (not observed in CLI). Has a valid `createdAt` Timestamp in `metadata.field1`; `metadata.field3=5` suggests subagent/delegation. No tool name or prompt text is extracted. Retained as `kind: 'activity'`.
- **Timestamp coverage:** 100% across 3 IDE conversation DBs (34/34, 44/44, 108/108 qualifying steps).
- **Gate verdict:** ✅ Schema and timestamp coverage pass. Controlled count comparisons remain open.

**Implementation notes:**
- `surface?: 'cli' | 'ide'` added to `NormalizedEvent`. Undefined means CLI for legacy events.
- `ideConversationDirs()` enumerates fingerprint subdirs under `~/.t3/userdata/providers/antigravity/`.
- `discover()` returns the IDE conversation directories; `read(paths, ctx)` determines surface from path (contains `antigravity-acp/conversations` → `'ide'`, otherwise → `'cli'`).
- `IDE_ACTIVITY = 101` included in the step filter as generic `'activity'`.
- No breaking change to CLI explicit import behavior.

The default report uses separate `antigravity-cli` and `antigravity-ide` provider keys. The current CLI saves consent independently for the CLI, T3 Code, and standalone IDE provider keys. When an explicitly imported copy overlaps the same conversation discovered in T3 Code, shared step identities are deduplicated. T3 prompt counts use the submitted request inside the known wrapper and exclude injected instructions, runtime metadata, and assistant citations.

The experimental standalone import uses `antigravity-standalone-ide`. A standalone macOS audit found 218 root databases in `~/.gemini/antigravity/conversations`. All 35,041 steps carried a structurally valid creation timestamp. The metadata reports source 1 in 209 databases and source 22 in nine. The experimental importer accepts those source IDs and reports `antigravity-standalone-ide` separately. It uses recognized prompt, response, and tool records for timing and flags incomplete tool coverage when other step types are present. A local run included all 218 conversations. Controlled comparisons against expected prompt, tool, and edit counts across two standalone IDE versions remain open.

The command line offers the standard CLI and standalone directories in the source menu alongside T3 Code's discovered directories. Saved choices use separate provider keys for the three surfaces. An older Antigravity approval still applies to T3 Code discovery and explicit imports. It does not automatically include the newly discovered CLI and standalone IDE directories.

## 14. OpenCode and GitHub Copilot CLI

- **OpenCode.** Discovery checks the OpenCode data directory under `XDG_DATA_HOME` or `~/.local/share`. `OPENCODE_DB` overrides the filename or supplies an absolute path. The adapter reads a private SQLite snapshot. It supports legacy `message` and `part` tables and current `session_message` with optional `session_part`. When an ID exists in both layouts, the current row wins and other legacy rows still contribute. Recognized user text uses the shared prompt matcher. Assistant and tool timestamps contribute to elapsed activity.
- **GitHub Copilot.** Discovery scans the `session-state` directory under `COPILOT_HOME` when set. Otherwise, the source build checks `~/.copilot` and `$XDG_STATE_HOME/.copilot` when configured. The reader handles timestamped user messages, assistant activity, and tool execution from session event logs. Tool starts are classified once per call ID when present, and completion events contribute timing. VS Code Agent Host histories can contribute through the same store. The shared log format has fixture coverage. Live VS Code Agent Host verification is pending.
- **Checks.** The [adapter tests](../tests/local-providers.test.ts) cover discovery, duplicate imports, mixed OpenCode layouts, unreadable inputs, and canaries in session IDs and content. See the [source table](../README.md#local-history-sources) for explicit imports and the [tester guide](TESTER-GUIDE.md#test-opencode-or-github-copilot-cli) for testing those adapters.
