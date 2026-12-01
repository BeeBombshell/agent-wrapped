import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { archetypes, installCommand, site, testerCommand, testerRelease } from "./site.config.mjs";

const project = fileURLToPath(new URL(".", import.meta.url));
const source = join(project, "public");
const output = join(project, "dist");

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
}

function httpsUrl(value) {
  if (!value) return "";
  const url = new URL(value);
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error("Site configuration links must be public HTTPS URLs.");
  }
  return url.href;
}

const siteOrigin = site.url ? new URL(httpsUrl(site.url)).origin : "";
const xUrl = httpsUrl(site.x);
const analytics = httpsUrl(site.plausibleScript);
if (analytics && (!siteOrigin || new URL(analytics).origin !== "https://plausible.io")) {
  throw new Error("Plausible needs SITE_URL and a script URL from https://plausible.io.");
}

const assetEntries = (
  await readdir(join(source, "assets"), { recursive: true, withFileTypes: true })
)
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name))
  .sort();
const hash = createHash("sha256");
for (const path of assetEntries) {
  hash.update(path.slice(source.length)).update(await readFile(path));
}
const assetPath = `/assets/${hash.digest("hex").slice(0, 12)}/`;

const post = new URL("https://x.com/intent/tweet");
post.searchParams.set("text", "Your year with your coding agent, wrapped. #AgentWrapped");
if (siteOrigin) {
  const sharedUrl = new URL(siteOrigin);
  sharedUrl.searchParams.set("utm_source", "x");
  sharedUrl.searchParams.set("utm_medium", "social");
  sharedUrl.searchParams.set("utm_campaign", "share");
  post.searchParams.set("url", sharedUrl.href);
}

const projectLinks = [
  `<a href="${escapeHtml(httpsUrl(site.github))}">GitHub</a>`,
  xUrl ? `<a href="${escapeHtml(xUrl)}">X</a>` : "",
].join("");

const cardPath = (id) => `/assets/cards/${id}.webp`;
const archetypePreview = archetypes.slice(0, 7).map(([id, name]) => `
  <li><a href="/gallery/#${id}">
    <img src="${cardPath(id)}" width="680" height="1240" alt="${escapeHtml(name)}" loading="lazy" />
  </a></li>`).join("");
const galleryCards = archetypes.map(([id, name, description], index) => `
  <article class="gallery-card" id="${id}">
    <a class="gallery-card__art" href="${cardPath(id)}" aria-label="View full-size ${escapeHtml(name)} sticker">
      <img src="${cardPath(id)}" width="680" height="1240" alt=""${index < 3 ? "" : ' loading="lazy"'} />
    </a>
    <div class="gallery-card__caption">
      <h2>${escapeHtml(name)}</h2>
      <p>${escapeHtml(description)}</p>
    </div>
  </article>`).join("");

function metadata(route) {
  if (!siteOrigin || !route) return "";
  const canonical = `${siteOrigin}${route}`;
  return [
    `<link rel="canonical" href="${escapeHtml(canonical)}">`,
    ...(route === "/" ? [`<meta property="og:url" content="${escapeHtml(canonical)}">`] : []),
    ...(route === "/" && analytics
      ? [`<meta name="wrapped-analytics" content="${escapeHtml(analytics)}">`]
      : []),
  ].join("\n  ");
}

await rm(output, { force: true, recursive: true });
await mkdir(output, { recursive: true });
await cp(join(source, "assets"), join(output, assetPath), { recursive: true });
for (const entry of [
  ["index.html", "/"],
  ["gallery/index.html", "/gallery/"],
  ["test/index.html", "/test/"],
  ["test/thanks/index.html", ""],
  ["privacy/index.html", "/privacy/"],
  ["404.html", ""],
]) {
  const [file, route] = entry;
  const html = (await readFile(join(source, file), "utf8"))
    .replaceAll("<!-- install-command -->", escapeHtml(installCommand))
    .replaceAll("<!-- tester-command -->", escapeHtml(testerCommand))
    .replaceAll("<!-- tester-release -->", escapeHtml(testerRelease))
    .replaceAll("<!-- npm-url -->", escapeHtml(httpsUrl(site.npm)))
    .replaceAll("<!-- site-metadata -->", metadata(route))
    .replaceAll("<!-- project-links -->", projectLinks)
    .replaceAll("<!-- archetype-preview -->", archetypePreview)
    .replaceAll("<!-- gallery-cards -->", galleryCards)
    .replaceAll(
      "<!-- share-link -->",
      `<a class="hashtag" href="${escapeHtml(post.href)}">#AgentWrapped</a>`,
    )
    .replaceAll(
      "<!-- analytics-status -->",
      analytics
        ? "This deployment uses Plausible on the landing page."
        : "Website analytics is disabled on this deployment.",
    )
    .replaceAll('"/assets/', `"${assetPath}`)
    .replaceAll(
      /(property="og:image"|name="twitter:image") content="([^"]+)"/g,
      (_, attribute, path) => `${attribute} content="${escapeHtml(siteOrigin + path)}"`,
    );
  const target = join(output, file);
  await mkdir(join(target, ".."), { recursive: true });
  await writeFile(target, html);
}

if (!process.argv.includes("--vercel")) {
  const plausibleOrigin = analytics ? " https://plausible.io" : "";
  await writeFile(
    join(output, "_headers"),
    `/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
  Content-Security-Policy: default-src 'self'; script-src 'self'${plausibleOrigin}; connect-src 'self'${plausibleOrigin}; style-src 'self'; img-src 'self'; font-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'
${assetPath}*
  Cache-Control: public, max-age=31536000, immutable
`,
  );
  await writeFile(
    join(output, "_routes.json"),
    JSON.stringify({ version: 1, include: ["/api/feedback"], exclude: [] }),
  );
  await writeFile(join(output, "_redirects"), "/gallery /gallery/ 308\n/test /test/ 308\n/privacy /privacy/ 308\n");
}
await writeFile(
  join(output, "robots.txt"),
  "User-agent: *\nDisallow: /test/thanks/\nDisallow: /api/\n",
);
console.log("Built Agent Wrapped public site in site/dist");
