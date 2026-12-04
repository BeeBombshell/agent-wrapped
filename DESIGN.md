# DESIGN.md: Agent Wrapped share card

> Project name: **Agent Wrapped** (your year with your coding agent, as one character card). See PLAN.md section 6 for naming notes.
>
> **Wordmark:** the card wordmark is **WRAPPED**, matching the canvas artboards.

One shareable card per person. Each card is a die-cut sticker (never a rectangle) with a colorful mascot for the person's coding-agent archetype. The exported PNG is **only the cut-out**: transparent outside the shape.

Source of truth for the approved look: the four artboards **Night Owl, Speedrunner, Skeptic, Architect** in the Design canvas. If this doc and those artboards disagree, the artboards win, then update this doc.

---

## 1. Principles

1. **Sticker, not screenshot.** Every card has its own silhouette, a checkerboard border and a flat-color panel.
2. **One mascot, one expression.** The mascot carries the personality. The same base body, different face and props per archetype.
3. **Affectionate, never shaming.** Archetypes celebrate how someone works. No rankings, no "worst", no cost metrics.
4. **Chunky + mono.** Heavy display type for the name, small monospace for facts, like a product label.
5. **Safe to post.** No repo names, file paths, prompt text or code ever appear on a card (see section 9).

---

## 2. Anatomy (340 × 620 px)

```
+------------------------------+  <- outer shape: checker border, 16px thick
| +--------------------------+ |
| |  [tagline arc OR pill]   | |  <- arc for round tops, rotated pill for flat tops
| |        MASCOT            | |  <- svg 272w (236h with arc, 210h with pill)
| |  THE · EST 2026  @HANDLE | |  <- meta row, mono 11px / 500
| |  ARCHETYPE NAME          | |  <- Bowlby One, 30-44px, fit to 272px width
| |  ---------------------   | |
| |  LABEL            VALUE  | |  <- 4 stat rows, mono 11px / 800, dashed rules
| |  ... x4                  | |
| |  INGREDIENTS: ...        | |  <- mono 10.5px / 500, max 3 lines
| |        WRAPPED           | |  <- Bowlby One 34px, CENTERED, clear of curves
| +--------------------------+ |
+------------------------------+
```

- **Outer shape:** `width:340px; height:620px; padding:16px; border-radius:<shape>;` background is the checkerboard (section 4).
- **Inner panel:** `width:100%; height:100%; box-sizing:border-box; border-radius:<inner shape>; padding:18px 18px 16px;` flex column, centered.
- **Inner radius rule:** each corner is `max(outerCorner - 16, 12)px`.
- **Grid background (inside the panel only):** low-opacity grid over the panel color:
  `background-image: linear-gradient(rgba(0,0,0,.08) 1px, transparent 1px), linear-gradient(90deg, rgba(0,0,0,.08) 1px, transparent 1px); background-size: 22px 22px;`
  On dark panels use `rgba(255,255,255,.08)`.
- **Nothing outside the shape.** The artboard and the exported PNG have a transparent background. No drop shadow baked into the export.
- **Wordmark clearance (important).** "WRAPPED" is always horizontally centered. On shapes with large bottom radii it must not touch the border curves. With inner bottom corner radius `R` and wordmark bottom offset `d` from the panel bottom, available half-width is `W/2 - (R - sqrt(R^2 - (R - d)^2))` for `d < R` (`W` = panel width, 308). Require `available half-width >= 100 + 12` (wordmark is about 200px wide at 34px). Approved offsets (`margin-bottom` on the wordmark): flat bottoms 8-12px, both bottom corners round 48px, one big bottom corner 60px.
- **Site address.** Center `wrapped.beebombshell.com` under the wordmark in 14px JetBrains Mono 800. Keep at least 8px of clearance from each bottom curve. Architect, Streaker, and Surgeon use tighter stat rows to leave room for both footer lines.

### Layout from top to bottom

| Zone | Spec |
|---|---|
| Tagline | Arc variant: SVG `textPath`, mono 13px / 800, letter-spacing 2, centered at 50%. Pill variant: mono 12px / 800, letter-spacing 2, ink-colored pill with panel-colored text, rotated -4deg. Max 28 characters. |
| Mascot | SVG, base group scaled `.82`, see section 5. |
| Meta row | `THE · EST 2026` left, `@HANDLE` right. Handle is user-provided, optional (hide the right side if empty). |
| Name | Bowlby One, line-height 1, margin `8px 0 10px`. Size per archetype so it fits 272px. |
| Stats | 4 rows: `display:flex; justify-content:space-between; border-bottom:2px dashed <ink>55; padding:4px 0;`. Label max 22 chars, value max 8 chars. |
| Ingredients | `INGREDIENTS:` in 800, then copy in 500. Max about 90 characters across up to 3 lines, as shown in the approved artboards. |
| Wordmark | Bowlby One 34px, `text-align:center`, letter-spacing 0. |

---

## 3. Typography

| Role | Font | Notes |
|---|---|---|
| Display (name, wordmark) | **Bowlby One** | Google Fonts. Uppercase only. |
| Facts (tagline, meta, stats, ingredients) | **JetBrains Mono** 500 / 800 | Uppercase for labels and tagline. |

Embed both fonts as base64 `@font-face` for the exporter (the PNG must not depend on network fonts).

---

## 4. Checkerboard border

```css
background: repeating-conic-gradient(var(--check-a) 0 25%, var(--check-b) 0 50%) 0 0 / 34px 34px;
```

Two colors per archetype: one saturated (matches the mascot or its dark shade) and one light tint. Keep the border exactly 16px; it is the outer shape's `padding`.

---

## 5. Mascot

All mascots share one body so the set feels like a family. Faces, props and color change per archetype.

Base anatomy (viewBox about `0 0 280 240`; group transform `translate(40, 58) scale(.82)`; use `translate(40, 18)` when there is no arc):

```svg
<ellipse cx="38"  cy="100" rx="40" ry="48" fill="BODY"/>   <!-- left shoulder / arm -->
<ellipse cx="222" cy="100" rx="40" ry="48" fill="BODY"/>   <!-- right shoulder / arm -->
<rect x="62" y="125" width="136" height="85"  rx="14" fill="BODY"/>  <!-- torso -->
<rect x="74" y="18"  width="112" height="170" rx="52" fill="BODY"/>  <!-- head -->
<path d="M110 168 L132 184 L154 168" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round"/> <!-- chest V -->
<!-- eyes at about (106,76) and (158,76), mouth about (132,110) -->
```

Line color for facial features is `#111` at 3px stroke, round caps. Eyes are white circles (r 11-15) with dark pupils unless stated.

### Expression kit (props for a `<Mascot />` component)

```ts
type MascotProps = {
  body: string;                       // hex
  eyes: 'round' | 'halfLid' | 'wide' | 'sideEye' | 'squint' | 'spiral'
      | 'happyClosed' | 'glasses' | 'monocle' | 'sunglasses';
  brows?: 'none' | 'determined' | 'raisedLeft' | 'worried' | 'flat';
  mouth: 'smile' | 'grin' | 'teeth' | 'flat' | 'yawn' | 'smirk' | 'o' | 'maskCovered';
  cheeks?: boolean;                   // soft white blush circles, opacity .35
  props?: Array<'earTufts' | 'headband' | 'hardhat' | 'monocleChain' | 'crossedArms'
      | 'speedLines' | 'zzz' | 'flame' | 'mask' | 'headMirror' | 'deerstalker'
      | 'magnifier' | 'broom' | 'mug' | 'crown' | 'sparkles' | 'bow' | 'goggles'
      | 'eggshell' | 'speechBubble'>;
};
```

Rules: every mascot has a clear silhouette (a prop that breaks the head or shoulder outline), a distinct eye shape and a distinct mouth. No two archetypes share the same eyes + mouth.

---

## 6. Shapes

Shapes are `border-radius` values (TL TR BR BL). Max single radius 170px (half the width). Add new shapes by the same rule; for `clip-path` shapes (stamp, scallop) see "v2" at the end.

| Shape | Outer radius | Used by |
|---|---|---|
| Arch | `170 170 24 24` | Night Owl |
| Inverted arch | `26 26 170 170` | Speedrunner |
| Bell | `170 170 40 40` | Skeptic |
| Leaf | `190 26 190 26` (clamped to 170 if needed) | Architect |
| Capsule | `170 170 170 170` | Surgeon |
| Corner tab | `170 28 28 28` | Delegator |
| Egg | `170 170 170 170 / 300 300 200 200` | Streaker |
| Soft square | `60 60 60 60` | Diplomat |
| Mirror leaf | `26 170 26 170` | Detective |
| Three-corner | `170 170 170 28` | Refactorer |
| Blob | `220 120 200 140 / 160 220 180 200` | Vibe Coder |
| Dome | `120 120 28 28` | Yak Shaver |
| Chick | `170 170 100 100` | Hatchling |

Compute the inner radius per corner with the rule in section 2. Check wordmark clearance for every new shape.

---

## 7. Archetypes

Palette columns: **Panel** / **Mascot** / **Check A + B** / **Ink** (text color). All ink-on-panel pairs must meet 4.5:1.

### 7.1 Approved (built in the canvas)

| Archetype | Shape | Panel | Mascot | Check A + B | Ink | Tagline | Face | Name px |
|---|---|---|---|---|---|---|---|---|
| **Night Owl** | Arch | `#dccffb` | `#6a3fd9` | `#2b1f6b` `#9b7bf2` | `#1b1240` | FOR A LITTLE EXTRA SLEEP (arc) | halfLid + eye bags, yawn, ear tufts, zzz | 38 |
| **Speedrunner** | Inverted arch | `#ffe45c` | `#ff7a1a` | `#e63b2e` `#ff9a5c` | `#2a1400` | GOTTA GO FAST (pill) | wide eyes tiny pupils, determined brows, big toothy grin, red headband, speed lines | 30 |
| **Skeptic** | Bell | `#a9d8ff` | `#1f9a6b` | `#1f9a6b` `#d7f2e3` | `#0f2a3d` | TRUST BUT VERIFY (arc) | side-eye, monocle + chain, one raised brow, flat mouth, crossed arms | 44 |
| **Architect** | Leaf | `#f4f0e8` | `#ff6fa5` | `#ff5b4d` `#f6a9d2` | `#2a1020` | MEASURE TWICE, SHIP ONCE (pill) | round glasses, calm smile, blush, yellow hardhat | 40 |

Stats and copy:

| Archetype | Stat 1 | Stat 2 | Stat 3 | Stat 4 | Ingredients |
|---|---|---|---|---|---|
| Night Owl | PEAK HOUR / 2 AM | HRS W/ AGENT / 612 | LONGEST RUN / 9H 42M | AFTER-MIDNIGHT COMMITS / 211 | Cold coffee, one last quick fix, 3 AM clarity and 14 tabs open since Tuesday. |
| Speedrunner | AVG PROMPT / 6 WORDS | ACCEPTED / 94% | "CONTINUE" SAID / 207X | FASTEST FIX / 47 SEC | Short prompts, zero hesitation, one cheeky "continue" and a deploy before lunch. |
| Skeptic | DIFFS REJECTED / 38% | "ARE YOU SURE?" / 142X | BLIND MERGES / 0 | TIMES ASKED "WHY?" / 96X | Healthy doubt, line-by-line review, a suspicious number of diffs and earned trust issues. |
| Architect | PLANNED FIRST / 81% | AVG DIFF / 14 LINES | TESTS RUN / 412 | FILES PER CHANGE / AVG 3 | Plan mode, tidy diffs, a spec nobody asked for and tests written before the fun part. |

### 7.2 New archetypes (designed on the canvas; see 7.3 for mascot geometry)

| Archetype | Behavior signal | Shape | Panel | Mascot | Check A + B | Ink | Tagline |
|---|---|---|---|---|---|---|---|
| **Surgeon** | Tiny, targeted diffs, low revert rate | Capsule | `#d9f7f3` | `#1aa89a` | `#1aa89a` `#bff0ea` | `#06302c` | SMALL CUTS, BIG WINS |
| **Delegator** | Long autonomous runs, few interruptions | Corner tab | `#ffd9c2` | `#4a5de8` | `#4a5de8` `#c7cdfb` | `#151a52` | I'LL BE IN A MEETING |
| **Streaker** | Longest daily streak, most active days | Egg | `#fff4e0` | `#ff4d2e` | `#ff4d2e` `#ffc233` | `#3a0d00` | DON'T BREAK THE CHAIN |
| **Diplomat** | Most "please" / "thanks", warm prompts | Soft square | `#fff0d6` | `#4fb3f6` | `#4fb3f6` `#cfeaff` | `#0d2a44` | MANNERS COST NOTHING |
| **Detective** | Most reading and searching before editing, many test runs | Mirror leaf | `#f1e0c5` | `#8a5a3c` | `#8a5a3c` `#e8c9a0` | `#2b1a0e` | FOLLOW THE STACK TRACE |
| **Refactorer** | Net-negative lines, deletes more than adds | Three-corner | `#17301f` (dark) | `#b8e03a` | `#b8e03a` `#2f5a3a` | `#eaffc2` | LESS CODE, MORE JOY |
| **Vibe Coder** | Long, feelings-first prompts, high acceptance | Blob | `#efe3ff` | `#ff7ab8` to `#ffb84d` (2-stop gradient) | `#7a5cff` `#ffd23f` | `#24124d` | GOOD VIBES, GREEN BUILDS |
| **Yak Shaver** | Many side-quests per session, most topic switches | Dome | `#ece8ff` | `#e0a100` | `#e0a100` `#fff0b3` | `#2b2000` | WAIT, FIRST I NEED TO... |
| **Hatchling** *(fallback, too little data)* | Fewer than 10 sessions | Chick | `#fff7e8` | `#ffd84d` | `#ffd84d` `#fff0b3` | `#3a2a00` | FRESH OUT OF THE SHELL |

Faces and props:

| Archetype | Eyes / brows | Mouth | Props |
|---|---|---|---|
| Surgeon | squint, flat brows | maskCovered | mask, headMirror |
| Delegator | sunglasses | smirk | mug (held), arms-behind-head pose |
| Streaker | wide, determined brows | grin | flame on head, sweat bead |
| Diplomat | happyClosed | smile + cheeks | bow tie, sparkles |
| Detective | round (one larger), raisedLeft brow | o | deerstalker, magnifier |
| Refactorer | round, relaxed | smile | broom, tiny dust clouds |
| Vibe Coder | halfLid + blissful brows | smile | sparkles, floating (no feet), headphones |
| Yak Shaver | spiral | o | goggles pushed up, speechBubble ("...?") |
| Hatchling | wide, big pupils | o | eggshell as hat |

Stats and copy (dummy values; label max 22 chars):

| Archetype | Stats | Ingredients |
|---|---|---|
| Surgeon | AVG DIFF / 9 LINES, FILES PER CHANGE / 1.4, DIFFS REVERTED / 2%, TESTS BEFORE COMMIT / 97% | Steady hands, a very small diff, zero collateral damage and one perfectly placed semicolon. |
| Delegator | LONGEST AUTO RUN / 2H 14M, TASKS HANDED OFF / 311, INTERRUPTIONS PER RUN / 0.6, SUBAGENTS SPAWNED / 58 | A clear brief, blind faith, one tilted-back chair and a very long progress bar. |
| Streaker | LONGEST STREAK / 63 DAYS, ACTIVE DAYS / 291, WEEKENDS WORKED / 18, DAYS OFF / 74 | Daily momentum, one unbroken chain and a calendar with suspiciously few gaps. |
| Diplomat | "PLEASE" SAID / 318X, "THANKS" SAID / 204X, POLITE PROMPTS / 87%, "SORRY" SAID / 12X | Good manners, a kind word for the machine and exactly one apology after a bad prompt. |
| Detective | FILES READ BEFORE EDIT / 6, TEST RUNS / 903, STACK TRACES SOLVED / 140, "WHY?" ASKED / 96X | Magnifying glass, logs at midnight and a hunch that it was DNS. |
| Refactorer | NET LINES / -12,480, FILES DELETED / 212, DUPLICATES MERGED / 64, RENAMES / 311 | A broom, a delete key and the quiet satisfaction of a net-negative diff. |
| Vibe Coder | AVG PROMPT / 48 WORDS, ACCEPTED / 91%, "MAKE IT POP" / 33X, VIBES CHECKED / 100% | Big ideas, loose specs, pure momentum and a good feeling about it. |
| Yak Shaver | SIDE QUESTS / 412, TOPIC SWITCHES PER RUN / 7, "FIRST I NEED TO" / 58X, TABS OPEN / 47 | One small task, seven rabbit holes and a freshly reorganized toolbox. |
| Hatchling | SESSIONS / 6, FIRST PROMPT / DEC 2, HRS W/ AGENT / 3, MOOD / CURIOUS | Curiosity, a first prompt and plenty of room to grow. |

Add more later with the same template. Ideas: **Marathoner** (steady long sessions), **Pair Buddy** (most back-and-forth turns), **Reviewer** (most review requests), **Docs Whisperer** (most docs and comments written).

### 7.3 Mascot geometry for the 9 new archetypes

Each snippet is drawn **on top of** the base body (section 5) inside the group `translate(40, 58) scale(.82)` (`translate(40, 18)` for pill-tagline cards). `BODY` is the archetype body color. Where this section differs from the face table in 7.2, **this section wins** (for example, Delegator's "arms behind head" is two raised forearms).

Built canvas artboards: `Surgeon, Delegator, Streaker, Diplomat, Detective, Refactorer, VibeCoder, YakShaver, Hatchling`.

Global notes: Vibe Coder body fill is the gradient `url(#vg)` with `<linearGradient id="vg" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="260" y2="210"><stop offset="0" stop-color="#ff7ab8"/><stop offset="1" stop-color="#ffb84d"/></linearGradient>` defined in the same SVG. Refactorer is the only dark-panel card, so its grid uses `rgba(255,255,255,.08)`. Wordmark bottom margin is computed per shape from the clearance formula in section 2.

**Surgeon** (SMALL CUTS, BIG WINS; arc tagline; wordmark margin-bottom 34px; name 44px)

```svg
<path d="M92 80 q14 -10 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M144 80 q14 -10 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M90 62 H122" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M142 62 H174" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M74 40 H186" fill="none" stroke="#111" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="132" cy="30" r="15" fill="#cfd8dc" stroke="#111" stroke-width="3"/><circle cx="132" cy="30" r="5" fill="#111"/><path d="M86 98 H178 V142 Q132 170 86 142Z" fill="#e8fbff" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M96 112 H168 M96 124 H168" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M74 104 L86 108 M190 104 L178 108" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
```

**Delegator** (I'LL BE IN A MEETING; pill tagline; wordmark margin-bottom 8px; name 38px)

```svg
<ellipse cx="62" cy="54" rx="13" ry="40" transform="rotate(-28 62 54)" fill="BODY" stroke="#111" stroke-width="3"/><ellipse cx="202" cy="54" rx="13" ry="40" transform="rotate(28 202 54)" fill="BODY" stroke="#111" stroke-width="3"/><rect x="86" y="64" width="40" height="26" rx="9" fill="#111"/><rect x="138" y="64" width="40" height="26" rx="9" fill="#111"/><path d="M126 74 H138" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M110 118 Q136 132 160 108" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><rect x="192" y="150" width="30" height="34" rx="6" fill="#fff" stroke="#111" stroke-width="3"/><path d="M222 158 q14 4 0 18" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M200 140 q-6 -8 0 -14 M212 140 q-6 -8 0 -14" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
```

**Streaker** (DON'T BREAK THE CHAIN; arc tagline; wordmark margin-bottom 42px; name 42px)

```svg
<path d="M104 20 Q90 -14 124 -30 Q122 -6 138 0 Q144 -18 160 -26 Q178 12 156 20Z" fill="#ffc233" stroke="#111" stroke-width="3" stroke-linejoin="round"/><path d="M122 18 Q116 2 132 -8 Q134 4 144 8 Q148 14 142 18Z" fill="#ff8a3d"/><circle cx="106" cy="78" r="13" fill="#fff"/><circle cx="106" cy="78" r="5" fill="#111"/><circle cx="158" cy="78" r="13" fill="#fff"/><circle cx="158" cy="78" r="5" fill="#111"/><path d="M92 58 L120 66" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M172 58 L144 66" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M102 100 Q132 140 162 100Z" fill="#111" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M110 102 H154 V110 H110Z" fill="#fff"/><path d="M184 56 q8 14 0 20 q-8 -6 0 -20Z" fill="#7fd4ff" stroke="#111" stroke-width="2"/>
```

**Diplomat** (MANNERS COST NOTHING; pill tagline; wordmark margin-bottom 8px; name 42px)

```svg
<path d="M92 82 q14 -18 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M144 82 q14 -18 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="88" cy="106" r="9" fill="#fff" opacity=".4"/><circle cx="176" cy="106" r="9" fill="#fff" opacity=".4"/><path d="M108 108 Q132 132 156 108" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M132 176 L100 158 V194 Z M132 176 L164 158 V194 Z" fill="#ff5b8a" stroke="#111" stroke-width="3" stroke-linejoin="round"/><circle cx="132" cy="176" r="6" fill="#ff5b8a" stroke="#111" stroke-width="3"/><path transform="translate(206,34) scale(1.2)" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z" fill="#ffd23f" stroke="#111" stroke-width="1.5"/><path transform="translate(58,16) scale(1)" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z" fill="#ffd23f" stroke="#111" stroke-width="1.5"/><path transform="translate(226,72) scale(0.7)" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z" fill="#ffd23f" stroke="#111" stroke-width="1.5"/>
```

**Detective** (FOLLOW THE STACK TRACE; pill tagline; wordmark margin-bottom 34px; name 38px)

```svg
<path d="M72 54 Q132 -14 190 54Z" fill="#c9a57a" stroke="#111" stroke-width="3" stroke-linejoin="round"/><circle cx="132" cy="10" r="5" fill="#8a5a3c" stroke="#111" stroke-width="3"/><path d="M62 54 H200" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="106" cy="80" r="11" fill="#fff"/><circle cx="106" cy="80" r="4" fill="#111"/><circle cx="158" cy="80" r="15" fill="#fff"/><circle cx="158" cy="80" r="5" fill="#111"/><path d="M90 60 Q106 46 122 58" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M142 66 H176" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="132" cy="118" rx="8" ry="10" fill="#111"/><circle cx="216" cy="150" r="24" fill="#cfeaff" fill-opacity=".6" stroke="#111" stroke-width="5"/><path d="M234 168 L254 194" fill="none" stroke="#111" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
```

**Refactorer** (LESS CODE, MORE JOY; arc tagline; wordmark margin-bottom 34px; name 34px)

```svg
<circle cx="106" cy="78" r="12" fill="#fff"/><circle cx="106" cy="80" r="4" fill="#111"/><circle cx="158" cy="78" r="12" fill="#fff"/><circle cx="158" cy="80" r="4" fill="#111"/><path d="M92 62 q14 -8 28 0 M144 62 q14 -8 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M108 108 Q132 126 156 108" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M236 20 V186" stroke="#d9a066" stroke-width="7" stroke-linecap="round"/><path d="M214 186 H258 L266 216 H206Z" fill="#e8c27a" stroke="#111" stroke-width="3" stroke-linejoin="round"/><circle cx="190" cy="212" r="6" fill="#fff" opacity=".7"/><circle cx="176" cy="200" r="4" fill="#fff" opacity=".7"/>
```

**Vibe Coder** (GOOD VIBES, GREEN BUILDS; pill tagline; wordmark margin-bottom 44px; name 34px)

```svg
<path d="M92 78 q14 10 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M144 78 q14 10 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M92 62 q14 -10 28 0 M144 62 q14 -10 28 0" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="88" cy="106" r="9" fill="#fff" opacity=".4"/><circle cx="176" cy="106" r="9" fill="#fff" opacity=".4"/><path d="M108 104 Q132 130 156 104" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><path d="M72 72 Q132 -30 188 72" fill="none" stroke="#24124d" stroke-width="9" stroke-linecap="round"/><rect x="58" y="64" width="24" height="44" rx="10" fill="#24124d"/><rect x="180" y="64" width="24" height="44" rx="10" fill="#24124d"/><path transform="translate(214,30) scale(1.1)" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z" fill="#ffd23f" stroke="#111" stroke-width="1.5"/><path transform="translate(48,28) scale(0.8)" d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z" fill="#ffd23f" stroke="#111" stroke-width="1.5"/>
```

**Yak Shaver** (WAIT, FIRST I NEED TO...; pill tagline; wordmark margin-bottom 8px; name 34px)

```svg
<circle cx="106" cy="78" r="13" fill="#fff"/><circle cx="106" cy="78" r="0" fill="#111"/><path d="M106 78 m0 0 a3 3 0 1 1 3 3 a7 7 0 1 1 -7 -7 a11 11 0 1 1 11 11" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="158" cy="78" r="13" fill="#fff"/><circle cx="158" cy="78" r="0" fill="#111"/><path d="M158 78 m0 0 a3 3 0 1 1 3 3 a7 7 0 1 1 -7 -7 a11 11 0 1 1 11 11" fill="none" stroke="#111" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="132" cy="116" rx="8" ry="10" fill="#111"/><rect x="74" y="34" width="112" height="10" fill="#333"/><circle cx="106" cy="36" r="13" fill="#bfe6ff" stroke="#111" stroke-width="3"/><circle cx="158" cy="36" r="13" fill="#bfe6ff" stroke="#111" stroke-width="3"/><path d="M119 36 H145" fill="none" stroke="#111" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><ellipse cx="226" cy="6" rx="30" ry="18" fill="#fff" stroke="#111" stroke-width="3"/><path d="M206 20 L196 36 L218 24Z" fill="#fff" stroke="#111" stroke-width="3" stroke-linejoin="round"/><text x="226" y="13" text-anchor="middle" font-family="Bowlby One" font-size="18" fill="#111">...?</text>
```

**Hatchling** (FRESH OUT OF THE SHELL; arc tagline; wordmark margin-bottom 8px; name 38px)

```svg
<path d="M66 60 L82 44 L98 60 L114 42 L132 60 L150 42 L166 60 L182 44 L198 60 Q198 18 132 14 Q66 18 66 60Z" fill="#fff" stroke="#111" stroke-width="3" stroke-linejoin="round"/><circle cx="106" cy="84" r="15" fill="#fff"/><circle cx="106" cy="84" r="8" fill="#111"/><circle cx="158" cy="84" r="15" fill="#fff"/><circle cx="158" cy="84" r="8" fill="#111"/><circle cx="88" cy="106" r="9" fill="#fff" opacity=".4"/><circle cx="176" cy="106" r="9" fill="#fff" opacity=".4"/><path d="M120 106 L144 106 L132 124Z" fill="#ff9a2e" stroke="#111" stroke-width="3" stroke-linejoin="round"/>
```

Shared helpers: stroke `#111` width 3, round caps and joins; blush = two white circles at (88,106) and (176,106), r 9, opacity .4; sparkle = 4-point star path scaled 0.7 to 1.2 filled `#ffd23f`.

---

## 8. Copy voice

- Playful, warm and a little cheeky. Speak about the person, never at them.
- Specific beats generic: "47 sec" beats "fast".
- Never rank people ("top 1% fastest"). Rarity stamps are allowed only as "one of N archetypes" or "rarer than X% of ___" for fun traits.
- No cost, token-spend or lines-of-code-written metrics.
- Tagline up to 28 characters. Ingredient line up to 90. Stat labels up to 22 and values up to 8.
- Dummy numbers in this doc are placeholders. Real values come from the metrics module in PLAN.md.

---

## 9. Privacy and safety (design rules)

- Nothing on a card may be derived verbatim from user content: no prompt text, filenames, repo names, branch names or code. Counts, times and fixed phrases only.
- Quoted phrases on the card (`"PLEASE"`, `"CONTINUE"`) come from a fixed allowlist the product defines, never from arbitrary user text.
- The handle is optional and capped at 20 characters. The user can type it at the terminal prompt or pass `--handle`.
- The card renders and exports locally. **Share on X** opens a draft with the archetype, year, up to two displayed stats, and the public site link. The user chooses when to paste or attach the PNG and post it.

---

## 10. Export spec

- Render the card node at 340 × 620 CSS px and export at **3x** (1020 × 1860) as PNG with **transparent** background outside the shape.
- Embed fonts first; wait for `document.fonts.ready` before capture.
- Export only the card element, never the page background or artboard.
- Filename: `agent-wrapped-<year>-<archetype-slug>.png`.
- Verify automatically that the four outer corners and a few pixels outside the curve have alpha 0.
- Offer a second download with a solid backdrop color (for platforms that flatten transparency). Test how X renders both and pick the default.

---

## 11. Accessibility

- Ink-on-panel text at least 4.5:1 (11px labels included). Re-check each new palette.
- Provide alt text for the PNG: `"<Archetype> card: <tagline>. <stat1>, <stat2>."`
- In the live preview, the mascot SVG is `role="img"` with an `aria-label` naming the archetype.

---

## 12. Style variants (later)

| Variant | Trigger | Changes |
|---|---|---|
| **Default sticker** | Always | Everything above. |
| **Midnight** | Dark mode or Night Owl alt | Dark panel, inverted grid, neon checker pair. |
| **Pixel** | Opt-in theme | Pixel-font title (Silkscreen), pixel mascot built from a 12×12 grid, stepped die-cut edge (from direction C). |
| **Holo** | Rare trait unlocked (for example a 60+ day streak) | Same card, iridescent checker border and a subtle foil sheen. Never a rank. |

**v2 shapes:** stamp / scalloped edges via `clip-path`. Needs an `insetPolygon(points, 16)` helper so the inner panel follows the same outline. Do not ship without visual regression screenshots.

---

## 13. Card screen (the page around the card)

The screen that shows the card, with Download and Copy. Minimal: typography, one accent color, a grid. Mockups: boards **Card screen · Desktop / Mobile** (light) and **(dark)**, plus **Accent per archetype**, in the Design canvas.

### 13.1 Layout

- **Desktop (1280 × 800):** split layout. Left column (x 96): eyebrow, headline, one line of copy, actions. Right: the card (340 × 620), tilted -3deg, floating. Top bar: logo mark + `AGENT WRAPPED` left, year right (padding 32px 48px). Footer-left: privacy note.
- **Mobile (390 × 844):** stacked. Card scaled to .8, then headline (30px), then two full-width buttons, privacy note at the bottom.
- **Eyebrow:** `YOUR 2026 ARCHETYPE`, mono 12px / 800, letter-spacing 3px, accent color.
- **Headline:** Bowlby One 72px / .98 (desktop), `You're a` + accent-colored `<Archetype>.` Use the typographic apostrophe.
- **Copy:** mono 15px / 1.65, max 420px, one or two sentences built from two or three real stats. No shaming.
- **Actions:** primary pill `Download PNG` (filled), secondary pill `Copy image` (2px outline), a quiet text link `More options` that opens the backdrop download and alt text. Status ("Download started", "Copied") appears as a short toast, not inline text.
- **Privacy note:** `Made on your device. Nothing was uploaded.` mono 11px at 70% opacity with a small green dot.
- **Logo mark:** 16px rounded square with a mini checker (accent + its tint).

### 13.2 Background

- Page color: light `#f3f0e8`, dark `#000000` (true black, not navy).
- **Grid:** 32px lines at 7% opacity (`rgba(21,26,82,.07)` on light, `rgba(255,255,255,.07)` on dark), masked with a radial gradient centered on the card so it fades toward the edges.
- **Glow behind the card:** radial gradient centered on the card. Light theme: the archetype panel color at about 80% opacity. Dark theme: the archetype mascot color at 25% opacity. Card drop-shadow (`drop-shadow(0 24px 28px ...)`, tinted with the archetype color) exists **on screen only**, never in the exported PNG.

### 13.3 Themes

Follow the system setting by default (`prefers-color-scheme`), with a manual toggle remembered locally.

| Token | Light | Dark |
|---|---|---|
| Page | `#f3f0e8` | `#000000` |
| Text | `#151a52` | `#f5f3ef` |
| Primary button | fill = text color, label = page color | fill `#f5f3ef`, label `#000000` |
| Secondary button | 2px outline in text color | 2px outline in text color |
| Accent | per archetype, light column below | per archetype, dark column below |

The card itself is **identical in both themes** (it is a sticker). Only the page changes.

### 13.4 Accent per archetype

The accent (eyebrow, headline word, logo mark tint, links) changes with the archetype. Light-theme accents are darkened versions of the mascot color so large text stays readable on `#f3f0e8`; dark-theme accents are lightened for black. Re-check contrast (3:1 for the large headline word, 4.5:1 for small text) before shipping.

| Archetype | Accent (light page) | Accent (dark page) | Glow source |
|---|---|---|---|
| Night Owl | `#6a3fd9` | `#a88bff` | panel `#dccffb` (light), mascot color at 25% (dark) |
| Speedrunner | `#d9560a` | `#ff9a4d` | panel `#ffe45c` (light), mascot color at 25% (dark) |
| Skeptic | `#1a7f58` | `#4fd8a0` | panel `#a9d8ff` (light), mascot color at 25% (dark) |
| Architect | `#e0457f` | `#ff8fbb` | panel `#f4f0e8` (light), mascot color at 25% (dark) |
| Surgeon | `#12877b` | `#4fe0d0` | panel `#d9f7f3` (light), mascot color at 25% (dark) |
| Delegator | `#4a5de8` | `#9aa9ff` | panel `#ffd9c2` (light), mascot color at 25% (dark) |
| Streaker | `#e03a1c` | `#ff7a5c` | panel `#fff4e0` (light), mascot color at 25% (dark) |
| Diplomat | `#1d8fd8` | `#7cc8ff` | panel `#fff0d6` (light), mascot color at 25% (dark) |
| Detective | `#8a5a3c` | `#d09a6e` | panel `#f1e0c5` (light), mascot color at 25% (dark) |
| Refactorer | `#5f8a00` | `#c9ee5a` | panel `#17301f` (light), mascot color at 25% (dark) |
| Vibe Coder | `#c42d8a` | `#ff9ccf` | panel `#efe3ff` (light), mascot color at 25% (dark) |
| Yak Shaver | `#b07f00` | `#ffc633` | panel `#ece8ff` (light), mascot color at 25% (dark) |
| Hatchling | `#a87d00` | `#ffd84d` | panel `#fff7e8` (light), mascot color at 25% (dark) |

### 13.5 Reveal animation (plays on first view)

Sequence, in seconds from page load (mockup loops every 12s; the product plays it **once**, about 4.5s total):

| Time | Element | Motion |
|---|---|---|
| 0.3 | Card shell (checker border) | scale .55 to 1, rotate -14deg to 0, spring ease |
| 0.9 | Panel | clip-path wipes up from the bottom |
| 1.5 | Mascot | scale .3 to 1, rotate -20deg to 0, small overshoot |
| 1.9 | Tagline | drops in from above (-10px) |
| 2.2 | Meta row + archetype name | rises 10px |
| 2.5 / 2.65 / 2.8 / 2.95 | Four stat rows | rise 10px, staggered .15s |
| 3.2 | Ingredients; page eyebrow | rise 10px |
| 3.5 | Wordmark | stamp: scale 1.8 to 1, rotate -8deg |
| 3.4 / 3.7 / 4.0 | Headline, copy, actions | rise 14px |

- Easing: `cubic-bezier(.2,.9,.3,1.15)` for pops; `cubic-bezier(.6,0,.2,1)` for the wipe.
- After the reveal the card floats (6s loop, 8px travel, rotate between -3deg and -2deg).
- **Skippable:** click or tap anywhere jumps to the final state. Actions are usable at any time, even mid-reveal.
- **Replay:** a small replay icon button near the card.
- **Reduced motion:** with `prefers-reduced-motion: reduce`, show the final state with no animation and no float.
- Animate only `opacity`, `transform` and `clip-path` (no layout properties).

### 13.6 States

- **Loading:** show the grid and an empty card outline (checker only) while metrics compute.
- **Partial coverage:** a small, quiet line under the copy, for example `Based on Codex, Claude, Cursor.`; never claim complete coverage when a detected surface was excluded (see PLAN.md Phase 1B/1C).
- **Error / no data:** the Hatchling card with the standard screen.
