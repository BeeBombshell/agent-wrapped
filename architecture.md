# Agent Wrapped architecture

Agent Wrapped runs as a local Node.js CLI. It reads approved coding-agent history, aggregates it for one calendar year, and either prints a JSON report or serves a React card preview on loopback. The public website has its own build and feedback endpoint. The CLI's history processing and PNG export run independently of those services.

```text
Local history → discovery and consent → provider adapters
              → ordered, normalized events → streaming metrics
                                              ├─ stats --json
                                              └─ archetype and card copy
                                                 → loopback React preview → PNG
```

## Source selection and ingestion

- [src/cli/index.ts](src/cli/index.ts) parses the shared source and year flags. `--agent` filters candidates. Repeatable `--logs agent=path` options replace discovery for that run. Discovery checks for candidate sources, then [consent.ts](src/cli/consent.ts) resolves saved choices or prompts before ingestion starts. Consent is stored under `${XDG_CONFIG_HOME:-~/.config}/agent-wrapped/consent`. Antigravity has separate choices for its CLI, T3 Code, and standalone IDE surfaces. Interactive previews can ask for an optional handle after source selection. The handle is used for that card and stays out of saved settings.
- [src/ingest/index.ts](src/ingest/index.ts) dispatches approved paths through the [adapter interface](src/ingest/adapter.ts). An adapter discovers paths, reads records, and describes its source. Codex and Claude share a JSONL reader. Cursor, Antigravity, and OpenCode use the SQLite snapshot helper. Copilot reads local CLI event logs. The [source table](README.md#local-history-sources) lists input paths and supported surfaces.
- [sqlite.ts](src/ingest/sqlite.ts) copies the database and any WAL to a private temporary directory, checks for concurrent changes, and opens the copy read-only. The reader cleans up its temporary files when it finishes. The SQLite operations leave the live database and its sidecars untouched.
- The adapters emit [normalized events](src/ingest/types.ts) with a provider, timestamp, event kind, per-run salted conversation hash, and optional counts and flags. The shared [prompt matcher](src/ingest/records.ts) extracts counts and flags while ingestion has access to the prompt. [order.ts](src/ingest/order.ts) sorts normalized events and deduplicates records with a stable key. Larger inputs spill normalized records to a temporary SQLite queue. Adapters can flag incomplete timing, prompt, or tool data on an event or in the ingestion report.

## Metrics and archetypes

[The metrics accumulator](src/metrics/index.ts) counts provider-scoped conversations and splits each into activity windows after at least 30 minutes of idle time. It filters dated events to the selected local calendar year, deduplicates calendar days across providers, and merges overlapping timed windows when computing hours. Each metric carries per-provider coverage. Windows with known gaps are excluded from the affected aggregates, and missed inputs can lower coverage even without a dated window. The default JSON includes `providers`, `coverage`, and `unavailable`. The `--legacy-json` projection retains the original field set and counting rules.

[The archetype selector](src/archetypes/index.ts) scores 13 archetypes using fixed reference ranges and weighted signals. It drops unavailable signals, rescales the remaining weights, and resolves close scores with a fixed priority order. Fewer than ten activity windows select Hatchling. Fixed copy tables produce a four-stat [card model](src/archetypes/types.ts) with an optional explicit handle. The [prompt metrics guide](docs/PROMPT-METRICS.md) traces prompt signals through this path.

## Preview, export, and sharing

[The preview server](src/cli/preview.ts) binds to an ephemeral port on `127.0.0.1` and serves a random per-run URL. It loads the bundled CSS, JavaScript, and fonts from `dist/app`. The page bootstraps with a loading state or a finished card, and can fetch the finished card data on the same origin. The preview payload contains the card model, a formatted summary, and source coverage copy. The server checks the host header, escapes embedded JSON, sets a restrictive content security policy, and saves the optional theme choice under the local Agent Wrapped config directory.

[The React app](src/app/App.tsx) renders the preview with reusable [card components and tokens](src/design/). Its development gallery renders all 13 designs with sample data. [The browser capture code](src/export/capture.ts) isolates the card, embeds local fonts, renders it through SVG and canvas at 1020 × 1860, or 1860 × 1020 for the horizontal layout, and [strips PNG metadata](src/export/png.ts) before download or clipboard use. The default PNG has transparency outside the silhouette. The backdrop variant fills that area with a solid color.

[The preview actions](src/app/CardExport.tsx) provide PNG downloads, clipboard copy, and selectable alt text. **Share on X** copies the image when supported and opens a draft whose URL carries the archetype, year, up to two displayed stats, and the public site link. The user pastes or attaches the PNG and posts it from X. **Explore all archetypes** opens the public gallery.

## Build and verification

- `pnpm cli` runs the TypeScript CLI from source. `pnpm build` compiles the CLI to `dist/cli` and bundles the UI into `dist/app`. [package.json](package.json) defines the npm entry point and package contents.
- `pnpm fixtures:generate` creates [synthetic archetype histories](fixtures/README.md). [Vitest tests](tests/) cover ingestion, coverage, and scoring. [Playwright tests](tests/browser/) cover the artboards, preview, sharing, and export, including privacy canaries and off-origin request checks.
- [The public site](site/README.md) builds static pages and sample card images into `site/dist`. Its optional feedback endpoint writes user-submitted form answers to Neon Postgres on Vercel or D1 on Cloudflare Pages. A configured Discord webhook sends a notification after a successful save.

See the [implementation plan](PLAN.md), [design specification](DESIGN.md), [decision record](decisions.md), and [engineering notes](docs/NOTES.md) for design intent, historical context, and open verification work.
