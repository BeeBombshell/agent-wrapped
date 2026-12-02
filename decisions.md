# Architectural & Execution Decisions (`decisions.md`)

This file records architectural, tooling, and product decisions for Agent Wrapped. See [architecture.md](architecture.md) for the current implementation.

---

## ADR-001: Core Stack & Developer Tooling
- **Status:** Accepted
- **Context:** `PLAN.md` §2 assumes TypeScript + Node CLI (`agent-wrapped`), React for card rendering, plain SVG for mascots, Vitest for unit tests, and Playwright for visual/export checks. The repo started with only `PLAN.md` and `DESIGN.md`.
- **Decision:**
  - Use **Node >= 22.13.0 + pnpm (`packageManager: pnpm@10.33.0`) + TypeScript** (ESM `"type": "module"`). Node 22.13 enables the built-in SQLite API by default.
  - Use **React 19 + Vite 8** for the local card preview and `/gallery` app.
  - Use **Vitest** for unit/contract/property tests and **Biome** for linting + formatting.
  - Compile the CLI (`src/cli` + core pure modules) with `tsc -p tsconfig.build.json` (`NodeNext`) and build the frontend app with `vite build`.
- **Alternatives Considered:**
  - ESLint + Prettier: rejected to avoid multi-config churn; Biome handles both in one fast binary.
  - Next.js / full-stack framework: rejected as unnecessary overhead for a local-first CLI serving a static card page.
- **Consequences:** Relative imports inside `src/` use `.js` extensions so both `NodeNext` (`tsc`) and `Bundler` (`vite`/`vitest`) resolve identically.

---

## ADR-002: Repository & Module Layout
- **Status:** Accepted
- **Context:** `PLAN.md` §2 defines six strict module boundaries (`/ingest`, `/metrics`, `/archetypes`, `/design`, `/export`, `/cli`) plus `/fixtures` and `/docs`. `PLAN.md` and `DESIGN.md` were already present at the repository root.
- **Decision:**
  - Keep `PLAN.md`, `DESIGN.md`, `README.md`, and `decisions.md` at the repository root so top-level documentation is immediately discoverable and existing links do not break.
  - Store engineering discovery notes in `docs/NOTES.md`.
  - Keep the 13 Design canvas reference PNGs (`680 × 1240` 2× RGBA with white corner backdrops) in `public/cards/` (whitelisted in `.gitignore` so they can be committed) for Phase 3 visual comparison tests.
  - Add `src/app/` for the React mount shell (`App.tsx`, `main.tsx`) while keeping reusable tokens, shapes, mascots, and `<Card />` in `src/design/`.
- **Consequences:** Strict separation is preserved: `/ingest` is the only module touching raw logs, `/metrics` produces the privacy-safe `Metrics` object, and `/design` stays purely presentational.

---

## ADR-003: Local Font Assets for Deterministic Offline Export
- **Status:** Accepted
- **Context:** `DESIGN.md` §3 & §10 require `Bowlby One` and `JetBrains Mono` (500, 800) to be embedded as base64 `@font-face` rules before PNG capture so exports never depend on network requests.
- **Decision:** Install `@fontsource/bowlby-one` and `@fontsource/jetbrains-mono` and copy the exact Latin `.woff2` subsets (`bowlby-one-latin-400-normal.woff2`, `jetbrains-mono-latin-500-normal.woff2`, `jetbrains-mono-latin-800-normal.woff2`, ~21 KB each) into `src/design/fonts/` with local font-face rules in `src/design/fonts.css`.
- **Consequences:** Fonts load offline in local preview, test runners, and Phase 5 base64 SVG/PNG export while keeping total embedded font payload around 63 KB (well inside the 600 KB PNG budget).

---

## ADR-004: Initial Log Ingestion Scope
- **Status:** Accepted for the first Phase 1 slice
- **Context:** Phase 0 inspection confirmed local session logs on this macOS machine for Claude Code (`~/.claude/projects/*/*.jsonl`) and OpenAI Codex CLI (`~/.codex/sessions/YYYY/MM/DD/*.jsonl`), alongside directories for Cursor, OpenCode, Gemini, and T3 Code.
- **Decision:** Use separate record parsers for **Claude Code** and **Codex CLI** behind a shared streaming JSONL reader. Both have locally observed record schemas and synthetic coverage. Add a registry when more providers require one.
- **Consequences:** Keeps Phase 1 focused and testable with real schema structures while making future adapters additive.

---

## ADR-005: Wordmark Clearance, Shape Radii & Contract Gaps
- **Status:** Open / Tracked
- **Context:** Comparing `PLAN.md`, `DESIGN.md`, and the 13 `public/cards/*.png` references uncovered three alignment points before Phase 1–3 completion:
  1. **Ingestion-to-metrics gap:** `EventMeta` in `PLAN.md` §3 (`words`, `linesAdded`, `linesRemoved`, `files`) cannot carry extracted allowlist phrase counts, plan-mode steps, subagent spawns, or topic switches needed by `Metrics` (`phrases`, `plannedFirstRate`, `subagentsSpawned`, `topicSwitchesPerRun`).
  2. **Metrics-to-card-copy gap:** Several playful stats in `DESIGN.md` §7 (e.g., `FASTEST FIX`, `TESTS BEFORE COMMIT`, `FIRST PROMPT`, `"MAKE IT POP"`, `"FIRST I NEED TO"`, `TABS OPEN`) do not map 1:1 to fields in `PLAN.md` §3 `Metrics`.
  3. **Clearance & corner radii:** Under the `DESIGN.md` §2 clearance rule (`>= 112px` half-width), `wordmarkOffset()` yields `49px` for Surgeon (vs `34px` in §7.3), `60px` for Detective/Refactorer (vs `34px`), `48px` for Hatchling (vs `8px`), and `58px` for Streaker once elliptical radii (`154px × 184px` inner) are accounted for (vs `42px`). Meanwhile `Architect` in `public/cards/Archetype · Architect.png` matches the nominal `190px` Leaf corner radius rather than `170px`.
- **Decision:** Documented all gaps in `docs/NOTES.md`. Updated `src/design/shapes.ts` so `availableHalfWidth` and `wordmarkOffset` support elliptical radii accurately and `Architect` uses `[190, 26, 190, 26]`. Phase 1 will extend `EventMeta` with privacy-safe numeric/boolean metadata, and Phase 3 will visually verify final wordmark offsets against `public/cards/`.

---

## ADR-006: Phased Execution Plan
- **Status:** Accepted
- **Context:** `PLAN.md` defines 7 phases with strict quality gates per phase.
- **Decision:** Execute sequentially with hard phase gates:
  - **Phase 0 (Scaffold & Discovery — Complete):** Repo scaffold, tooling (`pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`), local fonts, `README.md`, `decisions.md`, `docs/NOTES.md`, and synthetic fixture generator.
  - **Phase 1 (Ingest & Metrics):** Streaming JSONL parsers (zero raw text retained), pure metric computations + definitions, `agent-wrapped stats --json`, 100k-event perf benchmark (<5s), grep privacy test.
  - **Phase 2 (Archetype Engine):** Weighted normalized `[0,1]` scoring for all 13 archetypes, `< 10` sessions Hatchling rule, tie-breaker priority, copy/stat formatters, 200-fixture distribution balance test (<=25% cap).
  - **Phase 3 (Design System & Mascots):** Tokens, all 13 card shapes, `<Mascot />` SVG expression kit + 13 bespoke mascots (starting with the 4 approved ones), `<Card />`, `/gallery` view, Playwright visual + contrast (>=4.5:1) + clearance checks.
  - **Phase 4 (Integration & CLI UI):** Wire `ingest -> metrics -> archetypes -> Card`, handle edge cases/zero fallbacks/20-char handles, launch local UI from `agent-wrapped`.
  - **Phase 5 (Export & Share):** Base64 font embedding, 3× (1020×1860) transparent PNG export + solid-backdrop option, cross-browser Playwright alpha-0 corner verification (<600 KB).
  - **Phase 6 (Optional Reveal & Story):** Reduced-motion-safe reveal animation and optional multi-screen story flow (only after Phases 0–5 ship).
  - **Phase 7 (Privacy QA & Launch):** Canary-string audit on rendered DOM and stripped PNG metadata, zero-network Playwright assertion, user dogfooding, README screenshots.

## ADR-007: Synthetic fixtures and reference artboards

- Generate 13 labeled Codex-shaped JSONL fixtures with fixed UTC timestamps and fabricated data. Keep the generator and profile settings in source control and regenerate the output locally.
- Keep the supplied white-backed PNGs as the Phase 3 design references. Phase 5 will capture the sticker only for the default 3× share PNG, with alpha 0 at every pixel outside the silhouette.

## ADR-008: Initial Streaming Stats

- Aggregate the CLI's JSONL stream directly. The reader retains a bounded window of native record IDs per file, and the accumulator retains counters, calendar days, and the latest activity window per provider session. Keep the existing array entry point for callers and tests.
- Represent plan mode as an optional flag and allowlist hits as numeric metadata. Include a neutral activity event for recognized turn endings or assistant text so session duration can include an observed completion.
- Use the host's local calendar for the target year, hours and days. Calculate elapsed time from epoch timestamps and streaks from calendar-date ordinals so transitions into or out of DST preserve consecutive days.
- Ship the first CLI slice with session, prompt and recognizable tool-call metrics. Complete result-aware tool classification, change sizes, approvals and autonomous-run metrics before closing Phase 1.

---

## ADR-009: Antigravity IDE Surface Support (Phase 1C)

- **Status:** Merged. The standalone IDE import remains experimental. The observations below describe the original T3 Code work.
- **Context:** The existing `antigravityAdapter` only handled CLI sessions (explicit `--logs antigravity=<path>` import, `source=17`, `trajectory_type=4`). IDE threads created in T3 Code / AGY IDE were silently excluded. PLAN.md Phase 1B requires a per-surface gate before IDE events are counted, and Phase 1C defers implementation until after Phase 4/5.

  **Gate results (observed 2026-11-30 on macOS, agy/T3 Code current release):**
  - **Schema:** IDE conversation DBs at `~/.t3/userdata/providers/antigravity/<fingerprint>/antigravity-acp/conversations/*.db` share the **identical** `trajectory_meta + steps` SQLite schema as CLI databases. `source=17`, `trajectory_type=4` — same values.
  - **Timestamp coverage:** 100% (34/34, 44/44, 108/108) across 3 IDE conversation DBs.
  - **New step type:** `step_type=101` appears in IDE sessions (not seen in CLI). Has a valid `createdAt` timestamp in `field1`; `field3=5` suggests subagent/delegation. Retained as `kind: 'activity'` — contributes to session duration only.
  - **Gate verdict:** ✅ Passes (schema identical, 100% timestamps trustworthy). Counts-within-5% check requires a hand-verified controlled session before the gate is fully closed; documented in NOTES.md.

- **Decision:**
  - Add `surface?: 'cli' | 'ide'` to `NormalizedEvent` (and export `Surface` type). `undefined` means CLI for pre-existing events.
  - Add `IDE_ACTIVITY = 101` constant. Include it in the step filter as generic `'activity'` — no tool name or prompt text is read from these records.
  - Pass `surface` down from the read path into `databaseRecords()` so every emitted event carries the correct surface.
  - Add `ideConversationDirs()` auto-discovery: enumerate `~/.t3/userdata/providers/antigravity/<fingerprint>/antigravity-acp/conversations/` for each fingerprint subdirectory.
  - `discover()` returns the auto-discovered IDE directories; `read()` processes both explicit (CLI) import paths and auto-discovered IDE paths, deduplicating by real file path so the same DB is never read twice.
  - `diagnose()` reports both surfaces with counts.
  - **No breaking change** to CLI behavior: explicit `--logs antigravity=<path>` paths still work and still emit `surface: 'cli'`.

- **Alternatives Considered:**
  - Separate `antigravityIdeAdapter`: rejected — too much duplication; the step format and schema are identical, only the discovery path differs.
  - Export Chat import: not pursued — Export Chat omits tool-call detail, which degrades archetype scoring for Surgeon, Speedrunner, Refactorer, and others.
  - Detecting surface from `source` field: rejected — `source=17` appears on both CLI and IDE DBs. Surface is determined by the discovery path instead (explicit import paths → `'cli'`; auto-discovered IDE dirs → `'ide'`).

- **Consequences:**
  - IDE sessions now contribute to session, hour, active-day, streak, and prompt metrics for Antigravity users who run AGY IDE.
  - The union-of-intervals hours and union-of-calendar-days logic in `/metrics` already handles multi-surface events via the `sessionId` hash (different DB → different `cascade_id` → different hash). No double-counting risk.
  - `surface` is optional on `NormalizedEvent` for backward compatibility with existing fixtures and golden-output tests.
  - The "detected, not included yet" notice from Phase 6 can be removed once this branch merges.
  - **Remaining gate item:** Compare the adapter output with hand-verified counts from controlled IDE sessions.

---

## ADR-010: Local OpenCode and GitHub Copilot CLI history

- **Status** Accepted for the repository build.
- **Decision** Register `opencode` and `copilot` as local providers. Both use shared discovery, consent, prompt matching, event ordering, and metric coverage. OpenCode reuses the private SQLite snapshot reader and gives current message rows precedence where they overlap legacy rows. Copilot streams the local CLI's session-state JSONL.
- **Scope** Explicit paths go through the same approval flow as discovered sources. GitHub Copilot support covers the local CLI event store. See the [source notes](docs/NOTES.md#14-opencode-and-github-copilot-cli) for supported layouts and tests.
