# Synthetic fixtures

Run `pnpm fixtures:generate` to write 13 deterministic, Codex-shaped JSONL fixtures under the ignored `fixtures/generated/` directory. Each archetype gets its own directory and `sessions.jsonl` file. Use `pnpm fixtures:generate --out /path/to/fixtures` to choose a different output directory.

The profiles in `generate.ts` control session timing, prompt text, plan mode, tool calls, rejected commands, and subagent activity. The timestamps are UTC. Each fixture uses fabricated IDs and text, including a prompt privacy canary. The directory names identify the intended archetypes for Phase 2 tests.

Provider format, coverage, and ingestion edge cases are constructed in the [test suite](../tests/). The generated JSONL is for archetype scoring and preview checks.
