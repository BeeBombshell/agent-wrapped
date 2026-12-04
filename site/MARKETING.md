# MARKETING.md: Agent Wrapped

Mockups live in the Design canvas: **Landing page · Desktop**, **Tweet mockups**, **Card screen**, **Accent per archetype**. Handles and numbers in them are placeholders. The install command is real: `npx @beebombshell/agent-wrapped`.

## 1. Positioning

- **One line:** Your year with your coding agent, wrapped.
- **What it is:** one command, one shareable character card, 13 archetypes.
- **Why people share it:** it is flattering and funny, it says something about how they work, and the card is a good-looking sticker.
- **Why people trust it:** the CLI processes approved history locally and uses counts and fixed copy for the card. The website receives feedback only when someone submits the tester form.
- **Audience:** developers who use coding agents daily, especially on X, Hacker News and developer communities.

## 2. Naming and trademark caution

- "Wrapped" is closely associated with Spotify. Avoid saying "Spotify Wrapped for X" in launch copy, avoid anything that imitates Spotify's look, and check trademark and domain availability before a public launch. (Not a legal opinion; get one if this becomes a real product.)
- Don't use agent vendors' logos or imply endorsement. Use plain text names. The landing page footer says: "An independent project. Not affiliated with any agent or editor vendor."

## 3. Landing page

The public site uses the original canvas structure. The landing page previews a selection of cards and links to all 13 at `/gallery/`. The [CLI README](../README.md#local-history-sources) tracks source support for the repository build.

1. **Hero:** headline, one-sentence promise, copyable command (`npx @beebombshell/agent-wrapped`), supported agents line, three fanned cards.
2. **Archetype showcase** (black section): sample cards and a link to the full gallery.
3. **How to get yours:** run the command, pick histories, then open and export the card. The support list names all six agents and describes the IDE coverage.
4. **Privacy:** "Your code never leaves your machine," with an On the card / Never on it comparison.
5. **Share it:** a tweet-style preview and the `#AgentWrapped` tag.
6. **Final CTA:** "Find your archetype." plus the command again.

The production build includes the responsive layout, GitHub link, favicon, 1200 × 630 social image, and privacy page. The official X link appears when configured.

## 4. X and Reddit launch plan

**Campaign: Guess your archetype.** Show the mascots first. Ask people to guess their card, run Agent Wrapped, and reply with “guessed ___, got ___” and one stat they’re comfortable sharing. A wrong guess makes a good post on its own.

| When | X | Reddit |
|---|---|---|
| Two days before | Post Night Owl, Streaker, Delegator, and Yak Shaver with “Pick your fighter. Your terminal gets the final vote.” | Invite a handful of developers you know to test it. Ask what they expected, what they got, and where they got stuck. |
| Launch day | Pin the launch post with a short terminal-to-card reveal or a real card export. Put the install command and privacy explanation in the first reply. | Keep the first day open for launch replies and fixes. |
| Day 2 | Quote a tester’s “guessed → got” reveal with permission. | Post a short, tailored write-up in the current r/ClaudeCode weekly showcase. Lead with local Claude Code history and the derived stats. |
| Day 4 | Post the Streaker with “DON’T BREAK THE CHAIN. The egg knows how many weekends you worked.” Ask for one stat that surprised people. | Follow up in the original thread with a fix or an answer to a recurring question. |
| Day 7 | Share three funny guess-versus-result pairs with permission, plus the most-requested fix. | Put the update in the original thread so readers can see what changed. |

### X launch post

> Pick your fighter. Your terminal gets the final vote.
>
> Agent Wrapped turns a year with your coding agent into one of 13 sticker cards. Guess yours, run it locally, and reply with “guessed ___, got ___.”
>
> #AgentWrapped https://wrapped.beebombshell.com

First reply: `npx @beebombshell/agent-wrapped` · Pick which local histories to include. Session logs stay on your machine. Export a PNG if you want to show your card.

### Reddit showcase comment

> I built Agent Wrapped, an open-source CLI that gives your Claude Code year a sticker card. It asks which local logs it can read, then turns things like active days and streak length into one of 13 archetypes. The prompts stay on your machine. The Streaker is an egg with a calendar problem.
>
> I’d love feedback on one thing. If you guess your archetype before running it, what did you expect and which stat made the result feel right or wrong?
>
> Run `npx @beebombshell/agent-wrapped` or browse the sample cards at https://wrapped.beebombshell.com/gallery/.

Use the current weekly showcase for a quick project drop. Lead with what you built, disclose that it’s yours, and stick around to answer questions about what gets read and how archetypes are picked. [r/ClaudeCode showcase format](https://www.reddit.com/r/ClaudeCode/comments/1y95wv2/weekly_showcase_thread_what_are_you_building_with/) · [Reddit’s guidance on community promotion rules](https://support.reddithelp.com/hc/en-us/articles/28012014962580-How-do-I-keep-spam-out-of-my-community)

For week one, aim for 20 public guess-and-reveal replies and five actionable tester reports. Use channel-tagged landing links and count command copies if site analytics are enabled. Count public card shares by hand. Label any archetype tally as cards people chose to share.

## 5. Tweet bank

Handles and numbers are examples; replace with real ones.

**Announcement**
1. Your year with your coding agent, wrapped.
   One command. One card. 13 archetypes.
   Night Owl? Speedrunner? Skeptic? Something weirder?
   Runs on your machine. Nothing uploaded.
   `npx @beebombshell/agent-wrapped`

**Teasers (build in public)**
2. 13 coding-agent archetypes. Guess yours before you run it. (Image: 4 cards.)
3. The Yak Shaver has spiral eyes and a speech bubble that just says "...?" I'm not sorry.
4. Every archetype has its own die-cut shape. The Streaker is an egg. The Refactorer carries a broom. The Hatchling wears its shell as a hat.
5. Designing 13 mascots took longer than the code that picks them. (Image: the full showcase.)

**Privacy**
6. No prompts. No file paths. No repo names. Just counts. Your card is built locally and only leaves your machine if you post it.

**User-style share (for the founder and early users)**
7. Turns out I'm a Delegator. 54 min autonomous runs, 0.3 interruptions per run, 10 subagents. My love language is "I'll be in a meeting." What are you? #AgentWrapped

**Engagement**
8. Poll: Which archetype are you hoping for? Night Owl / Speedrunner / Skeptic / Delegator
9. Reply with your archetype and one stat. I'll repost my favorites (with permission).
10. Rarest archetype so far: Hatchling? Surgeon? Tell me what you got.

**Reply templates**
- To a shared card: "Love that you got [archetype]. The [stat] line is the best part."
- To a skeptic about privacy: "Fair question. It runs locally and the card only has counts, no prompts, paths or repo names. The code is [open/closed]; here's what's on the card: [link to privacy section]." (Only claim "open source" if it is.)

Notes: images should be the **with backdrop** export so they look right in the feed; write alt text for every image; avoid tagging vendors unprompted.

## 6. Assets checklist

- [x] Hero image (fan of 3 cards, 1200 × 630) for social preview
- [ ] Short screen recording or GIF of the reveal animation
- [ ] One image per archetype with backdrop (13)
- [ ] 2x2 collage images for teasers
- [ ] Alt text for every image
- [ ] Privacy page, README, and a short "how it works" explainer
- [x] Prefilled share text (see section 7)

## 7. Share flow (the growth loop)

**Share on X** copies the transparent sticker when clipboard access is available and opens an editable draft with the archetype, year, up to two stats, `#AgentWrapped`, and the public site link. The user pastes the sticker or attaches a downloaded PNG. The preview also links to the public archetype gallery. The public site’s hashtag link can include campaign parameters when `SITE_URL` is configured.

## 8. Metrics

Primary: **cards generated** (see what you can measure below), **cards shared**, **landing visits to command copies**.

Signals that don't need any telemetry:
- npm downloads and GitHub stars/issues (if public)
- Mentions of `#AgentWrapped` and the link on X
- Landing page visits, referrers and copy-command clicks
- Replies and DMs (qualitative: "flattering and funny" vs "feels like surveillance")

## 9. Analytics: do we add it?

**Short answer:** yes on the landing page, no by default inside the tool.

- **Landing page:** use cookieless, privacy-friendly analytics (for example Plausible, Umami or Simple Analytics) to track visits, referrers, UTM tags and clicks on the copy-command button. Cookieless setups usually avoid cookie banners, but check the rules where your visitors live and what the vendor stores.
- **Inside the tool:** the whole pitch is "nothing leaves your machine." Default telemetry would contradict it. So: **no telemetry by default.**
- **If you want product numbers later:** make it **opt-in**, ask once, show the exact payload before sending, and keep it to a few anonymous counters (tool version, OS, number of agents used, archetype id, whether export was used). No user IDs, no paths, no content, no IP storage. Offer an easy way to turn it off, and put the exact payload in the privacy page.
- **Proxy for "cards generated" without telemetry:** npm downloads, plus counting shares via the campaign-tagged link in the prefilled post.
- Keep your privacy page in sync with whatever you actually collect.

## 10. Risks

| Risk | Mitigation |
|---|---|
| "Wrapped" trademark association | Avoid Spotify comparisons, check availability, be ready to rename (see PLAN.md section 6) |
| Privacy fear ("it reads my sessions") | Consent per agent, local only, public privacy page, canary tests in CI |
| Wrong or thin data on a shared card | Coverage rules (PLAN.md Phase 1B), Hatchling fallback, "partial coverage" line |
| Cards that feel like ranking or shaming | Copy rules in DESIGN.md section 8 |
| Unsupported agents or IDEs | Document supported surfaces and use the preview’s source coverage label |
