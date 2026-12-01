# Agent Wrapped website

The public site lives in this directory of the CLI repository. The source is plain HTML, CSS, and JavaScript. The approved desktop reference is in [landing/index.html](landing/index.html). The production build only publishes files from `site/public/` and the Pages feedback function.

## Build and preview

From the repository root:

```sh
node site/build.mjs
python3 -m http.server 4178 --bind 127.0.0.1 --directory site/dist
```

Open `http://127.0.0.1:4178/` or `http://127.0.0.1:4178/test/`. The Python server previews static pages. Use Cloudflare Pages with a D1 binding to accept form submissions.

To preview the full form with a local database, run from the repository root:

```sh
cd site
node build.mjs
npx wrangler d1 execute FEEDBACK_DB --local --config wrangler.local.toml --file feedback.sql
npx wrangler pages dev dist --d1 FEEDBACK_DB=00000000-0000-4000-8000-000000000001
```

Open the local URL printed by Wrangler and submit a sample at `/test/`.

## Deploy with Cloudflare Pages

1. Connect this GitHub repo to a Pages project. Set the root to `site`, build command to `node build.mjs`, build output directory to `dist`, and Node version to 22 or newer. Enable preview deployments for pull request branches.
2. Create a D1 database and run [feedback.sql](feedback.sql) against it. In Pages, bind it as `FEEDBACK_DB` and redeploy. Give previews their own database and apply the same schema there if you need to verify submissions on preview URLs.
3. Set `SITE_URL` to the production HTTPS origin. The build uses it for canonical URLs, absolute social images, and the share link. Set `SITE_X_URL` when the project's official X account is available.
4. To enable landing-page analytics, set `SITE_PLAUSIBLE_SCRIPT` to the script URL from Plausible's installation snippet and add a `copy_command` custom event goal. The event has a `location` property with the value `hero`, `steps`, or `footer`. Keep automatic outbound, download, and form tracking disabled in the Plausible dashboard.
5. After deploying, submit a sample response at `/test/` and check the D1 table. Confirm the 404 and privacy pages, test the deployed analytics and social previews, and delete the sample response.

The custom domain, Plausible installation and D1 bindings live in the host account. The form returns an error if feedback storage is unavailable, and the confirmation page appears only after a successful write.

[Pages Git integration](https://developers.cloudflare.com/pages/get-started/git-integration/) · [Pages D1 bindings](https://developers.cloudflare.com/pages/functions/bindings/#d1-databases) · [Plausible custom events](https://plausible.io/docs/custom-event-goals)

## Review feedback

Use the D1 console to inspect responses. Keep access limited to the maintainers reviewing tester feedback. The form accepts only text, and follow-up details are optional.

```sql
SELECT id, submitted_at, answers FROM tester_feedback ORDER BY id DESC;
```

Count `felt-right`, `funny`, and `both` toward the archetype fit target. Use the checklist results to identify where testers stopped and the source selections to check coverage. Review notes for accidental personal details before sharing excerpts.

## Assets

The transparent WebP cards came from the app's `/gallery` route at 2× using the same bundled fonts and synthetic stats as the product gallery. Refresh them from the gallery when the card design changes. The social image combines the Night Owl, Delegator, and Streaker sample cards at 1200 × 630. The font notices ship beside the WOFF2 files.
