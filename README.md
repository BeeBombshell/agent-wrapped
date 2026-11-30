# Agent Wrapped

**Your year with your coding agent, wrapped as a shareable die-cut sticker card.**

Agent Wrapped turns your year with coding agents into one of **13 archetype cards**. The CLI computes privacy-safe metrics from approved local session logs and serves your card at a local browser URL where you can download a 3× PNG. The development gallery previews all 13 designs with sample data.

> Source specifications: [PLAN.md](PLAN.md) · [DESIGN.md](DESIGN.md) · [decisions.md](decisions.md) · [docs/NOTES.md](docs/NOTES.md)

---

## Core Principles

1. **100% Local-First:** Zero network calls with session data. Everything runs locally on your machine; only the PNG you choose to share ever leaves.
2. **No User Content on Cards:** Repo names, file paths, branch names, code snippets, and raw prompt text are never placed on a card. Only counts, durations, and fixed allowlisted phrases appear.
3. **Die-cut Sticker:** Each archetype has a distinct silhouette. The white-backed PNGs in `public/cards/` are design references. The default share PNG has alpha 0 outside the silhouette, including at the corners.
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

# Check the artboards in Chromium and PNG export in Chromium, Firefox, and WebKit
pnpm exec playwright install chromium firefox webkit
pnpm test:visual

# Generate 13 deterministic synthetic logs
pnpm fixtures:generate

# Render a fixture in UTC to match its intended local activity hours
TZ=UTC pnpm cli --year 2026 --logs codex=fixtures/generated/night-owl

# Discover local Codex CLI, Claude Code, and Cursor desktop history
pnpm cli stats --json
pnpm cli --help
```

---

## CLI

After `pnpm build`, run `pnpm cli` and open the printed URL to view your card. Add `--handle @yourname` to include a handle. Press Ctrl+C to stop the local preview server. The same source and year flags work for the card and the JSON stats report.

Use **Download PNG** for a transparent 1020 × 1860 sticker, **Copy image** to paste it into another app, or **Download with backdrop** for a solid background. Open **Image alt text** for a description you can paste when sharing. PNGs are named `agent-wrapped-<year>-<archetype>.png`.

The CLI discovers local Codex CLI and Claude Code JSONL, plus Cursor desktop chat and agent history on macOS. It asks per agent before reading history and remembers your choices under `${XDG_CONFIG_HOME:-~/.config}/agent-wrapped/consent`. With non-interactive input, it reads previously approved sources and skips sources awaiting a decision. `--approve-agent` grants access explicitly and `--deny-agent` revokes it.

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
| **4. Data-to-Card Integration** | Formatting, zero/edge fallbacks, CLI -> local browser flow | `agent-wrapped` renders a card from approved local history | Complete |
| **5. Export & Share** | 3× transparent PNG, backdrop PNG, clipboard and alt text | Cross-browser Playwright alpha=0 corner test (< 600 KB) | Implemented, Safari and X checks pending |
| **6. Card Screen & Reveal** | Responsive layout, remembered themes, reduced-motion support | Local card screen with a skippable reveal | Implemented, device performance check pending |
| **6B. Story Viewer** | Swipeable recap | Post-v1 enhancement | Optional |
| **7. Privacy QA & Launch** | Canary leak audit, PNG metadata strip, zero external requests | Release-ready CLI & screenshots | In progress |

---

## Privacy Guarantee (Design Contract)

- `/ingest` retains only word counts and fixed allowlist counts from prompt text (`please`, `thanks`, `sorry`, `continue`, `areYouSure`, `why`).
- The optional `@handle` comes from `--handle` and is capped at 20 characters.
- The preview sends requests only to the CLI’s loopback server on your machine. Agent Wrapped strips metadata from the PNG before download or clipboard export.
- The browser tests check synthetic histories from all four adapters for leaks in the preview and downloads, and check that the preview and download flow makes no external requests.
