# How Agent Wrapped counts words and phrases

Agent Wrapped scans recognized user prompts locally with a fixed list of English words and phrases. Each adapter turns the text into a word count, counts for the six allowlisted phrases, and a flag for a recognized topic-change prefix. The metrics and card layers receive those values through normalized events.

```text
Approved local history → provider adapter → shared prompt matcher
  → normalized events → streaming metrics → stats JSON or preview card
```

## Where prompt text comes from

The CLI discovers history or takes explicit `--logs` paths and checks saved source consent before the adapters read it. Each adapter identifies user input in its own log format and sends the extracted text to the same [`prompt()` function](../src/ingest/records.ts).

| Adapter | Text passed to the matcher |
| --- | --- |
| Codex | User-role `input_text` blocks or recognized completed `UserMessage` items from JSONL. The response-item parser filters known injected context wrappers and checks authorship metadata. |
| Claude Code | User-role strings or text blocks from JSONL. The adapter skips tool-result records, sidechains, metadata, compact summaries, and API error records. |
| Cursor | Text in SQLite conversation bubbles with `type === 1`. |
| Antigravity | UTF-8 text from the user-input step payload in a supported conversation database. For T3 Code, the parser extracts the request from its known wrapper. |
| OpenCode | User message text or eligible `text` parts from SQLite. Part records marked synthetic or ignored are skipped. |
| GitHub Copilot CLI | `data.content` from recognized `user.message` events in the local CLI log. |

Assistant messages and tool activity have separate record-handling paths. Text pasted by a user, including quotes, code, and logs, is scanned as part of that user's prompt.

## What the matcher counts

The [allowlist](../src/metrics/types.ts) contains `please`, `thanks`, `sorry`, `continue`, `are you sure` (JSON key `areYouSure`), and `why`. The matcher joins text blocks with a space, trims the result, and skips empty text. It then applies a case-insensitive, global regular expression with JavaScript `\b` boundaries around each entry. It counts every match, so one prompt can increment the same counter several times. The words in `are you sure` can be separated by any run of whitespace.

| Prompt text | Result |
| --- | --- |
| `PLEASE, please!` | Two `please` hits |
| `Are` followed by a tab and `you sure?` | One `areYouSure` hit |
| `Why-not?` | One `why` hit because the hyphen creates a boundary |
| `continue_work, continue-work` | One `continue` hit from `continue-work`. The underscore is a word character under `\b`. |
| `surplease, Why2, thank you` | No hits. The first two lack the required boundary and `thank you` is outside the allowlist. |

This is literal matching. `why` counts in a statement or a quote, and a question mark is optional. The same rule applies to negations, so `don't continue` still increments `continue`. JavaScript's word boundaries are used even for multilingual text. The separate prompt length metric counts whitespace-separated pieces, so punctuation attached to a word stays with it and a sentence with no spaces counts as one piece.

## Topic changes use a separate rule

After joining and trimming the text, `prompt()` checks whether it starts with `first i need to`, `switching gears`, `separate question`, `unrelated question`, `new topic`, `otra pregunta`, `cambiando de tema`, or `nuevo tema`. This check is case-insensitive and expects single spaces inside the marker. For example, `New topic: thanks` yields a `thanks` hit and sets `topicShift: true`. The accumulator counts that flag only on the second or later prompt in the same session window. The flag contributes to `topicSwitchesPerRun`, which divides observed topic switches by session windows with prompt coverage. It is separate from the six `phrases` counters.

## How counts reach the output

1. **Normalize.** An [event](../src/ingest/types.ts) carries the provider, timestamp, event kind, and a per-run hashed session ID. The text-derived metadata consists of `words`, nonzero `phraseHits`, and an optional `topicShift` flag. The prompt string is local to ingestion and is absent from the event.
2. **Aggregate.** The [streaming accumulator](../src/metrics/index.ts) groups events by provider and session ID, starts a new window after a gap of 30 minutes or more, and sums occurrences for the selected local calendar year. For `avgPromptWords`, it divides the total words by the number of counted prompts. The default report omits windows with known prompt gaps from these totals. It reports prompt coverage by provider and marks the metrics unavailable when overall coverage falls below 70%. Read `phrases` together with `coverage.phrases` and `unavailable` when interpreting a zero or low count.
3. **Score and format.** Diplomat uses the share of observed prompts containing courtesy or gratitude. Skeptic uses the share containing a verification cue. Each prompt contributes at most once per category. Spanish cues include `por favor`, `gracias`, `lo siento`, `por qué`, and `estás seguro/segura`. The literal English word counters still count every occurrence. Yak Shaver uses topic switches within a session.
4. **Return or render.** `agent-wrapped stats --json` prints the aggregate counters and coverage. The preview receives a [card model](../src/archetypes/types.ts), a [summary built from fixed templates](../src/archetypes/summary.ts), and a source coverage label. A card can show fixed labels such as `"PLEASE" SAID` with a count. A displayed handle comes from the optional terminal prompt or `--handle`.

## Privacy and tests

Text matching runs inside the local Node CLI. It uses regular expressions, with no model call or external service. The adapters read the original history to extract the signals, and the metrics layer receives counts and flags. The original logs remain on disk in the source applications.

The [ingestion tests](../tests/phase-one.test.ts) check repeated and case-insensitive matches, exclusion of injected context, and absence of planted text in normalized events and metrics. The [mixed-provider tests](../tests/phase-one-b.test.ts) check combined counts and coverage. The [OpenCode and Copilot tests](../tests/local-providers.test.ts) verify prompt counts and check that planted prompt text and native IDs stay out of normalized events and CLI output. The [preview privacy test](../tests/browser/preview.spec.mjs) checks rendered HTML, preview responses, and PNG exports for planted strings and asserts that the browser makes zero requests outside the loopback preview origin.
