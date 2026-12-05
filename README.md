# Agent Wrapped

**Your year with your coding agent, wrapped as a shareable die-cut sticker card.**

Agent Wrapped turns your year with coding agents into one of **13 archetype cards**. The CLI computes privacy-safe metrics from approved local session logs and serves your card at a local browser URL where you can download a 3× PNG. The development gallery previews all 13 designs with sample data.

> [Architecture](architecture.md) · [PLAN.md](PLAN.md) · [DESIGN.md](DESIGN.md) · [decisions.md](decisions.md) · [docs/NOTES.md](docs/NOTES.md)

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
docs/           # Source notes, prompt metric definitions, and tester guide
site/           # Public site, static gallery, and tester feedback endpoint
tests/          # Vitest unit and privacy tests, Playwright gallery checks
```

---

## Quickstart

**Requirements:** Node.js `>= 22.13.0` (and `pnpm >= 10` for local development).

```bash
# Run directly with npx
npx @beebombshell/agent-wrapped
```

OpenCode and GitHub Copilot CLI support starts in version `0.2.0`. The commands below run the CLI from a local checkout.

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

# Render a fixture in UTC with an isolated consent directory
XDG_CONFIG_HOME="$(mktemp -d)" TZ=UTC pnpm cli --year 2026 \
  --approve-agent codex --logs codex=fixtures/generated/night-owl

# Report on approved histories using local discovery
pnpm --silent cli stats --json
pnpm cli --help
```

---

## CLI

Run `npx @beebombshell/agent-wrapped` and open the printed URL. From a checkout, run `pnpm build` and then `pnpm cli`. Press Ctrl+C to stop the local preview server. The same source and year flags work for the card and the JSON stats report.

Set the name shown on your card with `--handle @yourname`. The current source build also asks for a handle in an interactive terminal. Press Enter to skip or pass `--no-handle` to bypass the prompt.

Use **Download PNG** for a transparent 1020 × 1860 sticker, **Copy image** to paste it into another app, or open **More options** for **Download with backdrop** and **Image alt text**. PNGs are named `agent-wrapped-<year>-<archetype>.png`.

The layout button beside the card switches between the vertical card and a horizontal one, with the mascot and name on the left and the stats on the right. Downloads, copies, and shares use the layout on screen. The horizontal PNG is 1860 × 1020 and its filename ends in `-horizontal.png`.

**Share on X** copies your sticker when the browser allows it and opens a draft with your archetype, year, and up to two stats from your card. Paste the sticker into the composer, or use **Download PNG** to attach it as a file. **Explore all archetypes** opens the public gallery.

When Agent Wrapped finds local history sources that need permission, it lists the detected sources before opening their logs. Enter source numbers such as `1,3`, or choose `all` or `none`. Agent Wrapped combines the selected sources into one report and remembers the choices under `${XDG_CONFIG_HOME:-~/.config}/agent-wrapped/consent`. Run with `--choose-sources` to review or change your selections.

Non-interactive runs use saved choices and list pending sources on stderr. Use `--approve-agent` to grant and remember access for an agent, or `--deny-agent` to revoke access across that agent’s sources. Explicit paths still require consent. Antigravity CLI, T3 Code, and standalone IDE can be selected separately in the interactive menu.

```bash
# Report Cursor only using the normal macOS discovery path
pnpm --silent cli stats --json --agent cursor

# Inspect the winning card, runner-up, and evidence for each scored archetype
pnpm --silent cli stats --json --archetypes

# Read only the specified history
pnpm --silent cli stats --json --logs codex=/path/to/sessions --logs cursor=/path/to/state.vscdb

# Discover Antigravity histories and review which ones to count
pnpm --silent cli stats --json --agent antigravity --choose-sources

# Import Antigravity CLI history on macOS
pnpm --silent cli stats --json --agent antigravity --approve-agent antigravity \
  --logs antigravity="$HOME/.gemini/antigravity-cli/conversations"

# Try the experimental standalone Antigravity IDE import
pnpm --silent cli stats --json --agent antigravity --approve-agent antigravity \
  --logs antigravity="$HOME/.gemini/antigravity/conversations"

# Import OpenCode and Copilot CLI histories together
pnpm --silent cli stats --json --approve-agent opencode --approve-agent copilot \
  --logs opencode="/path/to/opencode.db" \
  --logs copilot="/path/to/session-state/SESSION_ID/events.jsonl"
```

Both `--agent` and `--logs` are repeatable. The CLI writes JSON to stdout and sends prompts and diagnostics to stderr. The examples use `pnpm --silent` to suppress pnpm’s script banner. The default JSON uses `antigravity-cli`, `antigravity-ide`, and `antigravity-standalone-ide` for the three Antigravity surfaces. `providers` lists sources with dated activity in the selected year. The `--agent antigravity` filter selects all three for consideration. `coverage` can also list a provider whose approved input was unreadable or had no usable timestamps.

`conversations` counts distinct source conversations with dated activity in the selected year. `sessions` counts activity windows within those conversations, split by at least 30 minutes of idle time. `hours` measures elapsed time from the first to last recognized event in windows with complete timing, counting overlapping windows once. Active days are shared across providers.

Each metric has per-provider coverage. Skipped records and unreadable inputs can lower coverage even when they yield no activity window. The report lists metrics without coverage data or below 70% overall coverage in `unavailable`. Approval, rejection, and revert rates currently appear as `null`. For scripts that depend on the Phase 1 fields and counting rules, `--legacy-json` retains the original schema and numeric rate fields.

Diff statistics combine adequately covered Codex and Claude Code histories. Claude Code line counts come from confirmed single-occurrence `Edit` calls. A short productive session lasts at most five minutes, averages at most 12 words per prompt, and includes a recognized edit, test, or commit. The archetype report shows available weight, missing metrics, and positive signals for each candidate.

Night Owl uses the share of active local calendar days with activity between midnight and 5 a.m., with evidence required on at least two days. Exact score ties favor the larger share of observable sessions showing the behavior, then the larger number of supporting sessions. When both are equal, the report includes the runner-up as `closeMatch` and uses the archetype ID for a reproducible result.

### Local history sources

The table applies to version `0.2.2`. If you run the CLI from a checkout with `pnpm cli`, run `pnpm build` first to enable the card preview. The published tester guide pins its own release.

| History source | Default discovery | Explicit `--logs` input |
| --- | --- | --- |
| Codex CLI (`codex`) | `${CODEX_HOME:-~/.codex}/sessions/` | Session JSONL file or directory |
| Claude Code (`claude`) | `${CLAUDE_CONFIG_DIR:-~/.claude}/projects/` | Project JSONL file or directory |
| Cursor desktop (`cursor`) | `~/Library/Application Support/Cursor/User/globalStorage/state.vscdb` on macOS | `state.vscdb` with the supported desktop chat schema |
| Antigravity (`antigravity`) | CLI and IDE paths below | Conversation database or directory |
| OpenCode (`opencode`) | `${XDG_DATA_HOME:-~/.local/share}/opencode/opencode.db`, overridable with `OPENCODE_DB` | SQLite file with `message` and `part`, or `session_message` and optional `session_part` |
| GitHub Copilot CLI (`copilot`) | `COPILOT_HOME/session-state` when set. Otherwise `~/.copilot/session-state`, plus `$XDG_STATE_HOME/.copilot/session-state` when configured | `events.jsonl`, a session directory, or the `session-state` directory |

An absolute `OPENCODE_DB` selects that file. A relative value is resolved inside the OpenCode data directory. `OPENCODE_DB=:memory:` skips discovery. VS Code Agent Host import is experimental and requires sessions written to the compatible local event store. `opencode` and `copilot` are also the provider IDs in the default JSON and the corresponding coverage entries when applicable.

#### Antigravity history support

| History source | How to include it | Verification scope |
| --- | --- | --- |
| Antigravity CLI | Select the detected source at `~/.gemini/antigravity-cli/conversations`, or pass its directory or a single `.db` with `--logs`. | macOS CLI 1.5.15 and 1.5.20. Dated prompts, responses, and file tools. |
| Antigravity via T3 Code | Select the detected T3 Code source. | T3 Code conversation databases under `~/.t3/userdata/providers/antigravity/`. |
| Standalone Antigravity IDE (experimental) | Select the detected source at `~/.gemini/antigravity/conversations`, or pass that directory or a `.db` directly inside it with `--logs`. | Tested on local macOS history with the expected SQLite schema and source IDs `1` or `22`. Windows, Linux, and other storage layouts are unverified. |

The experimental standalone import measures recognized activity and flags incomplete prompt or tool coverage. See the [Phase 1C plan](PLAN.md#phase-1c-ide-surfaces) for what remains before standalone IDE support is verified for release.

`pnpm cli` runs the current source. Run `pnpm build` after changes to refresh the compiled CLI, then use `node dist/cli/index.js` in place of `pnpm cli`. See [docs/NOTES.md](docs/NOTES.md) for source and metric coverage.

---

## Execution Roadmap

| Phase | Focus | Key Deliverable | Status |
|---|---|---|---|
| **0. Discovery & Scaffolding** | Stack, CI, local fonts, log schemas, fixture generator | Green scaffold, log discovery notes, and 13 reproducible synthetic fixtures | Complete |
| **1. Ingestion & Metrics** | Streaming JSONL parsers + pure metric functions | `agent-wrapped stats --json` with initial session, prompt, and tool metrics | In Progress |
| **1B. Multi-agent adapters** | Consent, local adapters, and combined metrics | Privacy-safe combined CLI report with per-provider coverage | Complete |
| **1C. IDE surfaces** | Antigravity through T3 Code and the standalone IDE | Separate source choices and coverage | Implemented, controlled count checks pending |
| **OpenCode and Copilot CLI** | Local SQLite and session event logs | Existing consent and coverage for both providers | Available in `0.2.0` |
| **2. Archetype Engine** | Normalized `[0,1]` scoring across 13 archetypes | Deterministic `CardModel` + 200-fixture balance check | Complete |
| **3. Design System & Mascots** | Tokens, 13 shapes, SVG expression kit & mascots, `/gallery` | Pixel-verified cards, >= 4.5:1 contrast, wordmark clearance | Complete |
| **4. Data-to-Card Integration** | Formatting, zero/edge fallbacks, CLI -> local browser flow | `agent-wrapped` renders a card from approved local history | Complete |
| **5. Export & Share** | 3× transparent PNG, backdrop PNG, clipboard and alt text | Cross-browser Playwright alpha=0 corner test (< 600 KB) | Implemented, Safari and X checks pending |
| **6. Card Screen & Reveal** | Responsive layout, remembered themes, reduced-motion support | Local card screen with a skippable reveal | Implemented, device performance check pending |
| **6B. Story Viewer** | Swipeable recap | Post-v1 enhancement | Optional |
| **7. Privacy QA & Launch** | Canary leak audit, PNG metadata strip, zero external requests | Release-ready CLI & screenshots | In progress |

---

## Privacy Guarantee (Design Contract)

- `/ingest` passes word counts, a topic-change flag, and fixed allowlist counts from prompt text (`please`, `thanks`, `sorry`, `continue`, `areYouSure`, `why`).
- The optional `@handle` comes from the user and is capped at 20 characters. The CLI does not look up account names.
- Preview and export use the CLI’s loopback server. Agent Wrapped strips PNG metadata before download or clipboard export. **Share on X** puts the drafted text in an X URL when you open it.
- The browser privacy test combines synthetic Codex, Claude, Cursor, and Antigravity histories. It checks for leaks in the preview and downloads and verifies that preview and export stay on loopback.

---

## License

MIT — see [LICENSE](LICENSE). Bundled font licenses are listed in [THIRD-PARTY-LICENSES](THIRD-PARTY-LICENSES).
