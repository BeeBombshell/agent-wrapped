# Agent Wrapped

**Your year with your coding agent, wrapped as a shareable die-cut sticker card.**

Agent Wrapped turns your year with coding agents into one of **13 archetype cards**. The CLI computes privacy-safe metrics from local session logs. The archetype engine scores those metrics, and the development gallery previews all 13 card designs with sample data. A local preview from your own history and transparent 3× PNG export are upcoming.

> Source specifications: [PLAN.md](PLAN.md) · [DESIGN.md](DESIGN.md) · [decisions.md](decisions.md) · [docs/NOTES.md](docs/NOTES.md)

---

## Core Principles

1. **100% Local-First:** Zero network calls with session data. Everything runs locally on your machine; only the PNG you choose to share ever leaves.
2. **No User Content on Cards:** Repo names, file paths, branch names, code snippets, and raw prompt text are never placed on a card. Only counts, durations, and fixed allowlisted phrases appear.
3. **Die-cut Sticker:** Each archetype has a distinct silhouette. The white-backed PNGs in `public/cards/` are design references. The default share PNG will have alpha 0 outside the silhouette, including at the corners.
4. **Affectionate, Never Shaming:** No leaderboards, no rankings, and no cost/token-spend shaming.

---

## Project Architecture

```text
src/
  ingest/       # Discover and read approved local history as normalized events
  metrics/      # Aggregate normalized events into privacy-safe metrics
  archetypes/   # Weighted scoring, tie-breaking, copy tables -> CardModel
  design/       # Design tokens, 13 card shapes, local fonts, <Mascot />, <Card />
  export/       # Base64 font embedding + 3x transparent PNG capture & alt text
  cli/          # `agent-wrapped` CLI entrypoint, flags, local preview server
  app/          # React preview & /gallery web shell
fixtures/       # Synthetic session logs (13 archetypes + edge cases + privacy canaries)
docs/           # NOTES.md (log schemas, reconciliation notes, dependency log)
tests/          # Vitest unit and privacy tests, Playwright gallery checks
```

---

## Quickstart

**Requirements:** Node.js `>= 22.13.0`, `pnpm` `>= 10`.

```bash
# Install dependencies
pnpm install

# Run unit tests
pnpm test

# Typecheck & lint
pnpm typecheck
pnpm lint

# Build CLI + UI bundle
pnpm build

# Start Vite and open /gallery for the 1× and 3× card previews
pnpm dev

# Compare the four approved cards with the canvas artboards in Chromium
pnpm exec playwright install chromium
pnpm test:visual

# Generate 13 deterministic synthetic logs
pnpm fixtures:generate

# Read a fixture in UTC to match its intended local activity hours
TZ=UTC pnpm cli stats --json --year 2026 --logs codex=fixtures/generated/night-owl

# Discover local Codex CLI, Claude Code, and Cursor desktop history
pnpm cli stats --json
pnpm cli --help
```

---

## CLI

`pnpm cli stats --json` discovers local Codex CLI and Claude Code JSONL, plus Cursor desktop chat and agent history on macOS. The CLI asks per agent before reading history and remembers your choices under `${XDG_CONFIG_HOME:-~/.config}/agent-wrapped/consent`. With non-interactive input, it reads previously approved sources and skips sources awaiting a decision. `--approve-agent` grants access explicitly and `--deny-agent` revokes it.

```bash
# Report Cursor only using the normal macOS discovery path
pnpm cli stats --json --agent cursor

# Read only the specified history
pnpm cli stats --json --logs codex=/path/to/sessions --logs cursor=/path/to/state.vscdb

# Opt in to Antigravity CLI history on macOS
pnpm cli stats --json --agent antigravity --approve-agent antigravity \
  --logs antigravity="$HOME/.gemini/antigravity-cli/conversations"
```

Both `--agent` and `--logs` are repeatable. JSON stays on stdout and diagnostics go to stderr. The default JSON includes contributing providers, coverage for each metric by provider, and an `unavailable` list. Treat values for those metrics as incomplete. Reported active days are shared across agents, and overlapping activity windows contribute to hours once. Use `--legacy-json` for the Phase 1 JSON schema and counting rules.

Antigravity requires an explicit `--logs` path on each run. Supply a CLI conversations directory or one conversation `.db` file. The import was verified on Antigravity CLI 1.5.15 and 1.5.20 for macOS and covers dated prompts, responses, and file tools. Desktop and IDE histories are outside this import's scope.

Codex discovery respects `CODEX_HOME` and Claude discovery respects `CLAUDE_CONFIG_DIR`. After a build, run the same commands with `node dist/cli/index.js` in place of `pnpm cli`. See [docs/NOTES.md](docs/NOTES.md) for source and metric coverage.

---

## Execution Roadmap

| Phase | Focus | Key Deliverable | Status |
|---|---|---|---|
| **0. Discovery & Scaffolding** | Stack, CI, local fonts, log schemas, fixture generator | Green scaffold, log discovery notes, and 13 reproducible synthetic fixtures | Complete |
| **1. Ingestion & Metrics** | Streaming JSONL parsers + pure metric functions | `agent-wrapped stats --json` with initial session, prompt, and tool metrics | In Progress |
| **1B. Multi-agent adapters** | Consent, Cursor desktop, Antigravity CLI import, combined metrics | Privacy-safe combined CLI report with per-provider coverage | Complete |
| **2. Archetype Engine** | Normalized `[0,1]` scoring across 13 archetypes | Deterministic `CardModel` + 200-fixture balance check | Complete |
| **3. Design System & Mascots** | Tokens, 13 shapes, SVG expression kit & mascots, `/gallery` | Pixel-verified cards, >= 4.5:1 contrast, wordmark clearance | Complete |
| **4. Data-to-Card Integration** | Formatting, zero/edge fallbacks, CLI -> local browser flow | `agent-wrapped` renders real local history card | Planned |
| **5. Export & Share** | 3× transparent PNG + backdrop export, base64 fonts | Cross-browser Playwright alpha=0 corner test (< 600 KB) | Planned |
| **6. Reveal & Story (Optional)** | Reduced-motion-safe animation & story screens | Post-v1 enhancement | Optional |
| **7. Privacy QA & Launch** | Canary leak audit, PNG metadata strip, zero-network check | Release-ready CLI & screenshots | Planned |

---

## Privacy Guarantee (Design Contract)

- `/ingest` retains only word counts and fixed allowlist counts from prompt text (`please`, `thanks`, `sorry`, `continue`, `areYouSure`, `why`).
- Optional `@handle` on the card will be user-entered only (never auto-populated from git/email config, max 20 chars).
- Phase 7 will enforce automated canary-string audits across rendered DOM and exported PNG metadata, plus Playwright zero-network-request assertions.
