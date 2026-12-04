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

## 4. Soft launch plan

| When | What | Goal |
|---|---|---|
| Week -2 | Build in public: post mascot reveals (one archetype per post), no link yet | Build curiosity, find early followers |
| Week -1 | Invite about 20 developers by DM to try it; ask for their card and one honest reaction | Catch bugs, get real cards to repost (with permission) |
| Launch day | Announcement tweet + thread, post the landing page, share to relevant communities where self-promotion is allowed (read each community's rules first) | First 100 cards generated |
| Week +1 | Repost user cards (with permission), publish the archetype distribution as a fun stat, fix the most common complaints | Keep the loop going |
| Later | Show HN / Product Hunt only after the tool is stable on macOS, Windows and Linux | Wider reach |

Principles: never DM-spam, never ask for likes, always credit people whose cards you repost, and never post someone's card without their OK.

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
