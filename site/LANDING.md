# LANDING.md: build the Agent Wrapped website

Original implementation brief for the public website. The built site includes a landing page, the public gallery at `/gallery/`, and the tester guide and feedback form at `/test/`. See the [site README](README.md) for the current build and deployment flow, the [design specification](../DESIGN.md) for tokens and copy, and the [marketing notes](MARKETING.md) for positioning.

## 1. What you are given

- `landing/index.html`: a **standalone desktop reference** of the approved design, fixed at 1280px wide, all styles inline. It is the visual source of truth. It is **not** production code (not responsive, repeated markup, inline styles, no real links).
- The install command is real and must be used exactly: `npx @beebombshell/agent-wrapped`.
- The page copy is approved. Keep every headline and sentence as written unless asked.

## 2. Goal

A fast, accessible, responsive static site that matches the reference at 1280px and works well on a 390px phone. Zero tracking cookies. Almost no JavaScript.

## 3. Suggested stack

- Static site: plain HTML + CSS, or Astro. No heavy framework needed.
- Deploy on Cloudflare Pages, Vercel or Netlify (any static host with HTTPS).
- JavaScript only for: copy-to-clipboard buttons and the analytics script.

## 4. Refactor tasks (in order)

1. **Tokens.** Move colors, fonts, radii and spacing into CSS variables. Colors: page `#f3f0e8`, ink `#151a52`, accent `#4a5de8`, peach `#ffd9c2`, black `#000`, off-white text on dark `#f5f3ef`. Fonts: Bowlby One (display), JetBrains Mono 500/800 (everything else).
2. **Classes, not inline styles.** Split into sections: `header/nav`, `hero`, `archetypes`, `how-it-works`, `privacy`, `share`, `cta/footer`. Use semantic landmarks (`header`, `nav`, `main`, `section`, `footer`) and one `h1`.
3. **Cards as images, not copied markup.** The reference repeats about 6 KB of markup per card. Instead export the 13 cards from the app's `/gallery` page as optimized PNG/WebP (with transparent corners) and use `<img>` with `width`, `height`, `loading="lazy"` (eager for the three hero cards) and meaningful `alt` text, for example: `Night Owl card: "For a little extra sleep". Peak hour 2 AM, 612 hours with agent.` This keeps the site in sync with the product.
4. **Responsive layout** (breakpoints about 1024px and 640px):
   - Hero: stack, headline 48 to 56px, cards below as a smaller fan.
   - Archetype grid: 2 columns on phones, 3 to 4 on tablets, wrapped and centered on desktop.
   - Steps and privacy blocks: stack into one column.
   - Tap targets at least 44px. No horizontal scroll at 320px.
5. **Copy buttons.** Every command pill (hero, step 1, final CTA) gets a real `<button>`. Use `navigator.clipboard.writeText('npx @beebombshell/agent-wrapped')` with a fallback, show "COPIED" for 2 seconds, and announce it with `aria-live="polite"`. Define the command once as a constant.
6. **Navigation.** Anchor links `#archetypes`, `#how-it-works`, `#privacy`; the "Get yours" button scrolls to the hero command. Smooth scroll only if `prefers-reduced-motion` is not set.
7. **Links.** npm page `https://www.npmjs.com/package/@beebombshell/agent-wrapped` (check it resolves after publishing). GitHub and X URLs are unknown: read them from one config file and leave clear TODOs.
8. **The tweet mockup in the "Share it" section.** Keep it clearly illustrative: label it "Example post" and remove the fake engagement numbers (replies, reposts, likes, views). Do not use a live tweet embed (it adds third-party tracking).
9. **Privacy page `/privacy`.** One short page. Every claim must match what the product actually does (local only, counts not content, per-agent consent, only the PNG leaves, what the site's analytics collects). Link it from the footer and the privacy section.

## 3b. Small fixes to the reference (do these while converting)

- Small indigo text (`#4a5de8`, about 12px mono) on `#f3f0e8` is below 4.5:1 contrast. Use a darker indigo for small text (for example `#3b4cd0`; verify) and keep `#4a5de8` for large headings.
- The "COPY" chip text on indigo should be checked for contrast too.

## 5. SEO and social

- `<title>`, meta description, canonical URL, `lang="en"`.
- Open Graph and Twitter card tags with a **1200 × 630** image (the hero fan of cards). Test with the platforms' card validators.
- Favicon: the checker mark (18px rounded square, indigo and light indigo checker) as SVG, plus a PNG fallback.
- `robots.txt`; sitemap optional.

## 6. Performance and accessibility targets

- Lighthouse 95+ on all four categories (mobile).
- Self-host the two fonts (WOFF2, `font-display: swap`, preload the display font). Do not load fonts from Google at runtime, since it sends visitors' IPs to a third party and conflicts with the privacy pitch.
- Images: WebP or AVIF, sized correctly, lazy-loaded below the fold. No layout shift.
- Visible focus styles, keyboard-reachable everything, text contrast checked, `prefers-reduced-motion` respected, `color-scheme` set.

## 7. Analytics (cookieless only)

- Use one privacy-friendly, cookieless tool (Plausible, Umami or Simple Analytics). No cookies, no cross-site tracking, no other third-party scripts.
- Track: page views, referrers and UTM tags, and one custom event `copy_command` with a property for where it was clicked (`hero`, `steps`, `footer`). Optionally outbound clicks to npm and GitHub.
- Respect Do Not Track if the tool supports it.
- Describe exactly what is collected on `/privacy`.
- There is **no analytics inside the CLI** by default. If opt-in telemetry is added later, it needs its own review (see MARKETING.md section 9).

## 8. Deployment

- Static host with HTTPS, a custom domain (TBD), a 404 page, and cache headers for hashed assets.
- Basic security headers: `X-Content-Type-Options: nosniff`, a simple `Content-Security-Policy` (self plus the analytics host), `Referrer-Policy: strict-origin-when-cross-origin`.
- Preview deploys for every pull request.

## 9. Rules

- Do not change copy, colors or layout without asking.
- Use plain text agent names. See the [supported sources](../README.md#local-history-sources).
- Keep the footer line: "An independent project. Not affiliated with any agent or editor vendor."
- No fake testimonials, user counts or stats.
- Avoid comparing to or imitating Spotify in copy or visuals.
- Commit in small steps with screenshots in the PR.

## 10. Acceptance checklist

- [ ] Screenshot at 1280px matches `landing/index.html` closely (about 1% pixel difference outside text rendering).
- [ ] Screenshots at 390px and 768px look intentional, with no overflow.
- [ ] All three copy buttons work and announce their state.
- [ ] Links all resolve; npm link works after publishing.
- [ ] Lighthouse mobile 95+ in all categories.
- [ ] No cookies set; network tab shows only the site and the analytics host.
- [ ] OG image and title look right in the Twitter/X and LinkedIn card validators.
- [ ] `/privacy` exists and matches the product's real behavior.
- [ ] Reduced motion honored; keyboard navigation works end to end.
