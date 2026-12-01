# Agent Wrapped

**Your year with your coding agent, wrapped as a shareable die-cut sticker card.**

Agent Wrapped turns your year with coding agents into one of **13 archetype cards**. The CLI computes privacy-safe metrics from approved local session logs and serves your card at a local browser URL where you can download a 3× PNG. The development gallery previews all 13 designs with sample data.

> Source specifications: [PLAN.md](PLAN.md) · [DESIGN.md](DESIGN.md) · [decisions.md](decisions.md) · [docs/NOTES.md](docs/NOTES.md)

---

## Core Principles

1. **100% Local-First:** Session history stays on your machine. You choose whether to share your sticker and its stats.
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

**Requirements:** Node.js `>= 22.13.0` (and `pnpm >= 10` for local development).

```bash
# Run directly with npx
npx @beebombshell/agent-wrapped
```

For local development:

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

# Discover local Codex CLI, Claude Code, Cursor desktop, and T3 Code Antigravity history
pnpm cli stats --json
pnpm cli --help
```

---

## CLI

After `pnpm build`, run `pnpm cli` and open the printed URL to view your card. Add `--handle @yourname` to include a handle. Press Ctrl+C to stop the local preview server. The same source and year flags work for the card and the JSON stats report.

Use **Download PNG** for a transparent 1020 × 1860 sticker, **Copy image** to paste it into another app, or **Download with backdrop** for a solid background. Open **Image alt text** for a description you can paste when sharing. PNGs are named `agent-wrapped-<year>-<archetype>.png`.

**Share on X** copies your sticker and opens a draft with your archetype, year, and up to two stats from your card. Paste the sticker into the composer, or use **Download PNG** to attach it as a file. **Explore all archetypes** opens the public gallery.

When Agent Wrapped finds local history sources that need permission, it lists the detected sources before opening their logs. Enter source numbers such as `1,3`, or choose `all` or `none`. Agent Wrapped combines the selected sources into one report and remembers the choices under `${XDG_CONFIG_HOME:-~/.config}/agent-wrapped/consent`. Run with `--choose-sources` to review or change your selections.

Non-interactive runs use saved choices and list pending sources on stderr. Use `--approve-agent` to grant access to the agent's sources in the run, or `--deny-agent` to revoke access across that agent's sources. Antigravity CLI, T3 Code, and standalone IDE can be selected separately in the interactive menu.

```bash
# Report Cursor only using the normal macOS discovery path
pnpm cli stats --json --agent cursor

# Read only the specified history
pnpm cli stats --json --logs codex=/path/to/sessions --logs cursor=/path/to/state.vscdb

# Discover Antigravity histories and review which ones to count
pnpm cli stats --json --agent antigravity --choose-sources

# Import Antigravity CLI history on macOS
pnpm cli stats --json --agent antigravity --approve-agent antigravity \
  --logs antigravity="$HOME/.gemini/antigravity-cli/conversations"

# Try the experimental standalone Antigravity IDE import
pnpm cli stats --json --agent antigravity --approve-agent antigravity \
  --logs antigravity="$HOME/.gemini/antigravity/conversations"
```

Both `--agent` and `--logs` are repeatable. JSON stays on stdout. Prompts and diagnostics go to stderr. The default JSON lists Antigravity CLI, Antigravity through T3 Code, and the experimental standalone IDE as `antigravity-cli`, `antigravity-ide`, and `antigravity-standalone-ide` in `providers` and `coverage`. The `--agent antigravity` filter selects all three for consideration. `coverage` can also list a provider whose approved input was unreadable or had no usable timestamps.

`conversations` counts distinct source conversations with dated activity in the selected year. `sessions` counts activity windows within those conversations, split by at least 30 minutes of idle time. `hours` measures elapsed time from the first to last recognized event in windows with complete timing, counting overlapping windows once. Active days are shared across providers.

Each metric has per-provider coverage. Skipped records and unreadable inputs can lower coverage even when they yield no activity window. The report lists metrics below 70% overall coverage in `unavailable`. Approval, rejection, and revert rates currently appear as `null`. For scripts that depend on the Phase 1 fields and counting rules, `--legacy-json` retains the original schema and numeric rate fields.

### Antigravity history support

| History source | How to include it | Verified scope |
| --- | --- | --- |
| Antigravity CLI | Select the detected source at `~/.gemini/antigravity-cli/conversations`, or pass its directory or a single `.db` with `--logs`. | macOS CLI 1.5.15 and 1.5.20. Dated prompts, responses, and file tools. |
| Antigravity via T3 Code | Select the detected T3 Code source. | T3 Code conversation databases under `~/.t3/userdata/providers/antigravity/`. |
| Standalone Antigravity IDE (experimental) | Select the detected source at `~/.gemini/antigravity/conversations`, or pass that directory or a `.db` directly inside it with `--logs`. | Tested on local macOS history with the expected SQLite schema and source IDs `1` or `22`. Windows, Linux, and other storage layouts are unverified. |

The experimental standalone import measures recognized activity and flags incomplete prompt or tool coverage. See the [Phase 1C plan](PLAN.md#phase-1c-ide-surfaces-deferred-start-after-phase-4-or-5-2-to-4-days) for what remains before standalone IDE support is verified for release.

Codex discovery respects `CODEX_HOME` and Claude discovery respects `CLAUDE_CONFIG_DIR`. `pnpm cli` runs the current source. Run `pnpm build` after changes to refresh the compiled CLI, then use `node dist/cli/index.js` in place of `pnpm cli`. See [docs/NOTES.md](docs/NOTES.md) for source and metric coverage.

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

---

## License

MIT — see [LICENSE](LICENSE). Bundled font licenses are listed in [THIRD-PARTY-LICENSES](THIRD-PARTY-LICENSES).
