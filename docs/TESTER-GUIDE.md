# Agent Wrapped tester guide

Agent Wrapped reads the coding-agent history you approve on your computer and turns your year into a shareable archetype card. Try it with your own history and tell us whether the result feels accurate, recognisable, or funny. The main test takes about 10 minutes. If you get stuck, your feedback is still useful.

## Before you start

- Use a computer with Node.js 22.13 or newer, a terminal, and a web browser. Run `node --version` if you're unsure which version you have.
- Use local history from 2026. Version `0.2.1` covers Codex CLI, Claude Code, Cursor desktop on macOS, Antigravity, OpenCode, and GitHub Copilot. VS Code Agent Host import is experimental and requires a compatible local event store.
- Run the command and open the card on the same computer. The card preview runs locally. The feedback form receives the answers you submit.
- If you received a candidate tarball, replace the npm command in step 1 with this command and use the full path to your copy of the tarball.

  ```sh
  npm exec --yes --package=/path/to/beebombshell-agent-wrapped-0.2.1.tgz -- agent-wrapped --year 2026 --choose-sources
  ```

## Test checklist

1. Run this in an interactive terminal. If npm asks to install the package, accept.

   ```sh
   npx @beebombshell/agent-wrapped@0.2.1 --year 2026 --choose-sources
   ```

2. **Check source selection.** Look for the agents you expect. Enter their numbers, such as `1,3`, to approve them. If you use multiple agents, select two you expect to have activity this year. You can choose `none` if you prefer to try the preview without using your history.
3. **Open your card.** Open the local URL printed in the terminal. Check that the card loads and that the coverage note reflects the histories you selected. If you chose `none`, expect an empty-history card. To personalize your card, add `--handle @yourname` to the command.
4. **Check the result.** Look at the archetype and stats. Note any number that seems off, what you expected, and whether the card felt right, made you laugh, or felt intrusive. Check that the card stays readable in a narrow browser window.
5. **Export and open the PNG.** Click **Download PNG** and open the downloaded file. Check that the card includes `wrapped.beebombshell.com` and that the space outside its outline is transparent. A photo viewer may fill transparent areas with its own background.
6. **Send feedback** using the questions below, then press Ctrl+C in the terminal to close the preview.

### Test OpenCode or GitHub Copilot CLI

Run one of these in an interactive terminal. Use a year with local activity.

```sh
npx @beebombshell/agent-wrapped@0.2.1 --year 2026 --agent opencode --choose-sources
npx @beebombshell/agent-wrapped@0.2.1 --year 2026 --agent copilot --choose-sources
```

If nothing is detected, see the [discovery paths and explicit import examples](../README.md#local-history-sources). To inspect JSON, add `stats --json` before the flags. Check the provider list and coverage alongside the counts. Mention the app or CLI version and whether you used auto-discovery or a supplied path.

### Extra checks if you have time

- **Saved choices.** Stop the preview and rerun the same command. Check whether your previous choices are visible. Change one selection and check that the coverage note updates.
- **IDE details.** For Antigravity or Copilot, include the app version and session type in your feedback. The standalone Antigravity IDE import is experimental.
- **Browser and device.** Try the export in native Safari if you have it. On a slower laptop, note any visible pause or stutter during the reveal or download.
- **Share controls.** Try **Copy image** and the controls under **More options**. Click **Share on X** and check that you can paste the image into the draft or attach the download. Check that **Explore all archetypes** opens the public gallery. Mention which controls worked.

## Feedback form questions

| Field | Answer |
| --- | --- |
| Which operating system and browser did you use? | Short answer, with version if known |
| Which Node.js version did you use? | Short answer, if known |
| Which sources did you try? | Select all that apply. Codex CLI, Claude Code, Cursor desktop, Antigravity CLI, Antigravity via T3 Code, standalone Antigravity IDE, OpenCode, GitHub Copilot CLI, or none |
| How far did you get? | Mark each step as passed, failed, or skipped. Run command, find and select sources, load card, verify included sources, download and open PNG |
| Was it clear which history you were allowing the CLI to read? | Yes, partly, no, or skipped |
| Did the archetype feel right or make you laugh? | Felt right, made me laugh, both, neither, or didn't reach the card |
| Did the stats look plausible? | Yes, partly, no, or couldn't tell |
| Did any part feel intrusive? | Yes, no, or unsure |
| What went wrong or felt confusing? | Optional. Include the step, what you expected, and what happened. For IDE tests, include the app version if known. |
| Can we follow up? | Optional contact handle or email |

Keep your raw session files, prompts, code, tokens, and private preview URL on your machine. If you include an error message, remove any personal paths or project names. Sharing your card is optional.
