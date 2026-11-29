# Agent Wrapped

**Your year with your coding agent, wrapped as a shareable die-cut sticker card.**

Agent Wrapped is a local-first CLI (currently implementing Phase 1) designed to scan your local coding-agent session logs, compute privacy-safe behavioral metrics in memory, match you to one of **13 coding-agent archetypes**, and render a die-cut sticker card exported as a transparent **3× PNG (`1020 × 1860`)** ready to share.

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
  ingest/       # Discover and stream local JSONL logs as normalized events
  metrics/      # Aggregate normalized events into privacy-safe metrics
  archetypes/   # Weighted scoring, tie-breaking, copy tables -> CardModel
  design/       # Design tokens, 13 card shapes, local fonts, <Mascot />, <Card />
  export/       # Base64 font embedding + 3x transparent PNG capture & alt text
  cli/          # `agent-wrapped` CLI entrypoint, flags, local preview server
  app/          # React preview & /gallery web shell
fixtures/       # Synthetic session logs (13 archetypes + edge cases + privacy canaries)
docs/           # NOTES.md (log schemas, reconciliation notes, dependency log)
tests/          # Vitest unit, property, and privacy tests
```

---

## Quickstart

**Requirements:** Node.js `>= 22.12.0`, `pnpm` `>= 10`.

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

# Start local UI preview (Vite)
pnpm dev

# Generate 13 deterministic synthetic logs
pnpm fixtures:generate

# Read a fixture in UTC to match its intended local activity hours
TZ=UTC pnpm cli stats --json --year 2026 --logs fixtures/generated/night-owl

# Discover local Codex CLI and Claude Code logs
pnpm cli stats --json
pnpm cli --help
```

---

## Phase 1 CLI

`stats --json` scans live session logs under `~/.codex/sessions` and `~/.claude/projects` by default. It respects `CODEX_HOME` and `CLAUDE_CONFIG_DIR`. Use `--logs` one or more times to read only the specified JSONL files or directories. After a build, the same command is available as `node dist/cli/index.js stats --json`.

The current metrics cover session durations, active days and streaks, local activity hours, prompt lengths and allowlisted phrases, plan-first behavior, recognized test and commit calls, and reads before edits. Approval, revert, change-size, subagent, topic-switch and autonomous-run metrics still report zero while Phase 1 continues. See [docs/NOTES.md](docs/NOTES.md) for counting rules and current parser coverage.

## Execution Roadmap

| Phase | Focus | Key Deliverable | Status |
|---|---|---|---|
| **0. Discovery & Scaffolding** | Stack, CI, local fonts, log schemas, fixture generator | Green scaffold, log discovery notes, and 13 reproducible synthetic fixtures | Complete |
| **1. Ingestion & Metrics** | Streaming JSONL parsers + pure metric functions | `agent-wrapped stats --json` with initial session, prompt, and tool metrics | In Progress |
| **2. Archetype Engine** | Normalized `[0,1]` scoring across 13 archetypes | Deterministic `CardModel` + 200-fixture balance check | Planned |
| **3. Design System & Mascots** | Tokens, 13 shapes, SVG expression kit & mascots, `/gallery` | Pixel-verified cards, >= 4.5:1 contrast, wordmark clearance | Planned |
| **4. Data-to-Card Integration** | Formatting, zero/edge fallbacks, CLI -> local browser flow | `agent-wrapped` renders real local history card | Planned |
| **5. Export & Share** | 3× transparent PNG + backdrop export, base64 fonts | Cross-browser Playwright alpha=0 corner test (< 600 KB) | Planned |
| **6. Reveal & Story (Optional)** | Reduced-motion-safe animation & story screens | Post-v1 enhancement | Optional |
| **7. Privacy QA & Launch** | Canary leak audit, PNG metadata strip, zero-network check | Release-ready CLI & screenshots | Planned |

---

## Privacy Guarantee (Design Contract)

- `/ingest` retains only word counts and fixed allowlist counts from prompt text (`please`, `thanks`, `sorry`, `continue`, `areYouSure`, `why`).
- Optional `@handle` on the card will be user-entered only (never auto-populated from git/email config, max 20 chars).
- Phase 7 will enforce automated canary-string audits across rendered DOM and exported PNG metadata, plus Playwright zero-network-request assertions.
