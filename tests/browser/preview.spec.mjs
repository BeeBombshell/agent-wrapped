import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { crc32 } from "node:zlib";
import { expect, test } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";
import { writePrivacyFixtures } from "../../fixtures/privacy.ts";

const archetypes = [
  "night-owl",
  "speedrunner",
  "skeptic",
  "architect",
  "surgeon",
  "delegator",
  "streaker",
  "diplomat",
  "detective",
  "refactorer",
  "vibe-coder",
  "yak-shaver",
  "hatchling",
];

let fixtures;
test.beforeAll(async () => {
  fixtures = await mkdtemp(join(tmpdir(), "agent-wrapped-browser-"));
  execFileSync(process.execPath, ["--import", "tsx", "fixtures/generate.ts", "--out", fixtures]);
});

test.afterAll(async () => {
  if (fixtures) await rm(fixtures, { force: true, recursive: true });
});

async function withPreview(args, inspect, options = {}) {
  const {
    config = "config",
    home,
    environment,
    terminalAnswers,
    nodeArgs = ["dist/cli/index.js", "--year", "2026", ...args],
  } = options;
  const tty = `data:text/javascript,${encodeURIComponent(`
    Object.defineProperty(process.stdin, "isTTY", { value: true });
    Object.defineProperty(process.stderr, "isTTY", { value: true });
    process.stdin.setRawMode = () => process.stdin;
  `)}`;
  const child = spawn(
    process.execPath,
    terminalAnswers ? ["--import", tty, ...nodeArgs] : nodeArgs,
    {
      env: {
        ...process.env,
        TZ: "UTC",
        XDG_CONFIG_HOME: join(fixtures, config),
        ...(home && { HOME: home }),
        ...environment,
      },
      stdio: ["pipe", "pipe", "pipe"],
    },
  );
  const exited = once(child, "close");
  const pendingAnswers = [...(terminalAnswers ?? [])];
  let promptOutput = "";
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
    promptOutput += chunk;
    const next = pendingAnswers[0];
    if (next && promptOutput.includes(next[0])) {
      pendingAnswers.shift();
      promptOutput = "";
      child.stdin.write(`${next[1]}\n`);
    }
  });
  const output = createInterface({ input: child.stdout });
  try {
    for await (const line of output) {
      const url = line.match(
        /^Open your local card at (http:\/\/127\.0\.0\.1:\d+\/preview\/\w+)$/,
      )?.[1];
      if (url) {
        expect(pendingAnswers).toEqual([]);
        await inspect(url, child.stdin, stderr);
        return;
      }
    }
    throw new Error(`CLI did not start a preview. ${stderr}`);
  } finally {
    output.close();
    child.kill();
    await exited;
  }
}

test("the built CLI renders each fixture with four readable stats and accessible accents", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const archetype of archetypes) {
    const requests = [];
    const record = (request) => requests.push(request.url());
    page.on("request", record);
    await withPreview(
      ["--approve-agent", "codex", "--logs", `codex=${join(fixtures, archetype)}`],
      async (url) => {
        const response = await page.goto(url);
        expect(response.headers()["cache-control"]).toBe("no-store");
        const card = page.locator(`[data-card][data-archetype="${archetype}"]`);
        await expect(card).toBeVisible();
        await expect(card.locator("dl > div")).toHaveCount(4);
        await page.evaluate(() => document.fonts.ready);
        expect(
          await card.locator("dl > div").evaluateAll((rows) =>
            rows.every((row) => {
              const label = row.querySelector("dt").getBoundingClientRect();
              const value = row.querySelector("dd").getBoundingClientRect();
              const bounds = row.getBoundingClientRect();
              return label.right <= value.left && value.right <= bounds.right;
            }),
          ),
          archetype,
        ).toBe(true);
        const source = await response.text();
        expect(source).not.toContain("synthetic-canary-prompt");
        expect(source).not.toContain(fixtures);
        expect(source).not.toContain('"scores"');
        const renderedCard = await card.evaluate((element) => element.outerHTML);
        expect(renderedCard).not.toContain("synthetic-canary-prompt");
        expect(renderedCard).not.toContain(fixtures);
        expect(requests.every((request) => new URL(request).origin === new URL(url).origin)).toBe(
          true,
        );
        await expect(page.getByText("Based on Codex.")).toBeVisible();
        await expect(page.locator(".card-screen__copy")).toHaveText(/\d/);
        for (const colorScheme of ["light", "dark"]) {
          await page.emulateMedia({ colorScheme });
          const colors = await page.locator(".card-screen").evaluate((screen) => {
            const context = document.createElement("canvas").getContext("2d");
            const color = (selector) => {
              context.fillStyle = getComputedStyle(screen.querySelector(selector)).color;
              return context.fillStyle;
            };
            context.fillStyle = getComputedStyle(screen).backgroundColor;
            return [
              context.fillStyle,
              color("h1 span"),
              color(".card-screen__eyebrow"),
              color("summary"),
            ];
          });
          expect(colors[0]).toBe(colorScheme === "light" ? "#f3f0e8" : "#000000");
          expect(
            contrast(colors[0], colors[1]),
            `${archetype} ${colorScheme} headline`,
          ).toBeGreaterThanOrEqual(3);
          for (const accent of colors.slice(2)) {
            expect(
              contrast(colors[0], accent),
              `${archetype} ${colorScheme} small text`,
            ).toBeGreaterThanOrEqual(4.5);
          }
        }
        for (const width of [801, 390, 320]) {
          await page.setViewportSize({ width, height: 844 });
          const titleFits = await page
            .locator("h1")
            .evaluate((title) => title.scrollWidth <= title.clientWidth);
          expect(titleFits, `${archetype} title at ${width}px`).toBe(true);
        }
        await page.setViewportSize({ width: 1440, height: 1000 });
      },
    );
    page.off("request", record);
  }
});

test("the preview handles missing consent, narrow screens, and literal handle text", async ({
  page,
  request,
}, testInfo) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 740 });
  await withPreview(
    [
      "--deny-agent",
      "codex",
      "--logs",
      `codex=${join(fixtures, "night-owl")}`,
      "--handle",
      "@</script>$&abc\u0001efghiEXTRA",
    ],
    async (url) => {
      const response = await page.goto(url);
      await expect(page.getByText("No approved history found for 2026.")).toBeVisible();
      await expect(page.getByText("Excluded sources: Codex.")).toBeVisible();
      await expect(page.locator('[data-archetype="hatchling"]')).toBeVisible();
      await expect(page.locator(".wrapped-card__handle")).toHaveText("@</script>$&abc\u0001efghi");
      await expect(page.locator("dl > div")).toHaveCount(4);
      expect(await response.text()).toContain("\\u003c/script>$&abc\\u0001efghi");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      expect((await request.get(new URL("/", url).href)).status()).toBe(404);
      await page.screenshot({ path: testInfo.outputPath("preview-narrow.png"), fullPage: true });
      await downloadCard(page, "Download PNG", "agent-wrapped-2026-hatchling.png");
    },
  );
});

test("asks for an optional handle after first-run consent and remembers only the source", async ({
  request,
}) => {
  const config = "config-handle-prompt";
  const args = ["--logs", `codex=${join(fixtures, "night-owl")}`];
  await withPreview(
    args,
    async (url) => {
      const data = await (await request.get(`${url}/data`)).json();
      expect(data.card.handle).toBe("my-handle");
      expect(data.coverage).toBe("Based on Codex.");
    },
    {
      config,
      terminalAnswers: [
        ["Choose sources by number", "all"],
        ["Handle for your card", "@my-handle"],
      ],
    },
  );
  await withPreview(
    args,
    async (url, _stdin, stderr) => {
      const data = await (await request.get(`${url}/data`)).json();
      expect(data.card.handle).toBeUndefined();
      expect(data.coverage).toBe("Based on Codex.");
      expect(stderr).not.toContain("Choose sources by number");
    },
    { config, terminalAnswers: [["Handle for your card", ""]] },
  );
  await withPreview(
    ["--agent", "codex", "--no-handle"],
    async (url, _stdin, stderr) => {
      const data = await (await request.get(`${url}/data`)).json();
      expect(data.card.handle).toBeUndefined();
      expect(stderr).toContain("No supported history found");
      expect(stderr).not.toContain("Handle for your card");
    },
    {
      config,
      environment: { CODEX_HOME: join(fixtures, "no-codex-history") },
      terminalAnswers: [],
    },
  );
});

async function downloadBytes(page, button, filename) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: button, exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(filename);
  const bytes = await readFile(await download.path());
  expect(bytes.byteLength).toBeLessThan(600 * 1024);
  expectImageChunksOnly(bytes);
  return bytes;
}

function expectImageChunksOnly(bytes) {
  expect(bytes.subarray(0, 8).toString("hex")).toBe("89504e470d0a1a0a");
  const chunks = [];
  let offset = 8;
  while (offset + 12 <= bytes.length) {
    const end = offset + 12 + bytes.readUInt32BE(offset);
    const type = bytes.toString("ascii", offset + 4, offset + 8);
    expect(end).toBeLessThanOrEqual(bytes.length);
    expect(["IHDR", "PLTE", "tRNS", "IDAT", "IEND"]).toContain(type);
    chunks.push(type);
    offset = end;
    if (type === "IEND") break;
  }
  expect(offset).toBe(bytes.length);
  expect(chunks[0]).toBe("IHDR");
  expect(chunks).toContain("IDAT");
  expect(chunks.at(-1)).toBe("IEND");
}

async function downloadCard(page, button, filename) {
  const png = PNG.sync.read(await downloadBytes(page, button, filename));
  expect([png.width, png.height]).toEqual([1020, 1860]);
  return png;
}

function pixel(png, x, y) {
  const offset = (y * png.width + x) * 4;
  return [...png.data.subarray(offset, offset + 4)];
}

function colorDistance(a, b) {
  return Math.max(...a.map((channel, index) => Math.abs(channel - b[index])));
}

test.describe("card export", () => {
  test.use({ deviceScaleFactor: 3, reducedMotion: "reduce" });

  for (const archetype of archetypes) {
    test(`downloads ${archetype} with transparent curves and a panel-only grid @export`, async ({
      page,
    }, testInfo) => {
      await withPreview(
        ["--approve-agent", "codex", "--logs", `codex=${join(fixtures, archetype)}`],
        async (url) => {
          const requests = [];
          const record = (request) => requests.push(request.url());
          page.on("request", record);
          try {
            await page.goto(url);
            const card = page.locator("[data-card]");
            await expect(card).toBeVisible();
            const site = card.locator("[data-card-site]");
            await expect(site).toHaveText("wrapped.beebombshell.com");
            const filename = `agent-wrapped-2026-${archetype}.png`;
            const png = await downloadCard(page, "Download PNG", filename);
            const { left, top, right, bottom, ink } = await site.evaluate((element) => {
              const card = element.closest("[data-card]").getBoundingClientRect();
              const range = document.createRange();
              range.selectNodeContents(element);
              const text = range.getBoundingClientRect();
              return {
                left: (text.left - card.left) / card.width,
                top: (text.top - card.top) / card.height,
                right: (text.right - card.left) / card.width,
                bottom: (text.bottom - card.top) / card.height,
                ink: [
                  ...getComputedStyle(element).color.match(/\d+/g).slice(0, 3).map(Number),
                  255,
                ],
              };
            });
            let siteInkPixels = 0;
            for (let y = Math.ceil(top * png.height); y < bottom * png.height; y++) {
              for (let x = Math.ceil(left * png.width); x < right * png.width; x++) {
                if (colorDistance(pixel(png, x, y), ink) <= 4) siteInkPixels++;
              }
            }
            expect(siteInkPixels, `${archetype} site address in PNG`).toBeGreaterThan(100);
            if (archetype === "night-owl") {
              await writeFile(testInfo.outputPath("transparent.png"), PNG.sync.write(png));
            }
            const radii = await card.evaluate((element) => {
              const style = getComputedStyle(element);
              return [
                style.borderTopLeftRadius,
                style.borderTopRightRadius,
                style.borderBottomRightRadius,
                style.borderBottomLeftRadius,
              ].map((radius) => {
                const [x, y = x] = radius.split(" ").map(Number.parseFloat);
                return [x, y];
              });
            });
            // CSS scales all radii together when two adjacent radii overlap.
            const [tl, tr, br, bl] = radii;
            const scale = Math.min(
              3,
              png.width / (tl[0] + tr[0]),
              png.width / (bl[0] + br[0]),
              png.height / (tl[1] + bl[1]),
              png.height / (tr[1] + br[1]),
            );
            for (const [index, [rx, ry]] of radii.entries()) {
              const x = (distance) => (index === 0 || index === 3 ? distance : 1019 - distance);
              const y = (distance) => (index < 2 ? distance : 1859 - distance);
              expect(pixel(png, x(0), y(0))[3], archetype).toBe(0);
              for (const angle of [Math.PI / 6, Math.PI / 4, Math.PI / 3]) {
                const dx = Math.floor(rx * scale * (1 - Math.cos(angle))) - 3;
                const dy = Math.floor(ry * scale * (1 - Math.sin(angle))) - 3;
                expect(pixel(png, x(dx), y(dy))[3], `${archetype} corner ${index}`).toBe(0);
              }
            }

            const gridY = 368 * 3;
            const grid = pixel(png, 26 * 3, gridY);
            expect(grid[3], archetype).toBe(255);
            expect(colorDistance(grid, pixel(png, 26 * 3, gridY + 4)), archetype).toBeGreaterThan(
              5,
            );
            expect(
              colorDistance(pixel(png, 8 * 3, gridY), pixel(png, 8 * 3, gridY + 4)),
              archetype,
            ).toBeLessThanOrEqual(2);

            await page.getByText("More options", { exact: true }).click();
            const backdrop = await downloadCard(page, "Download with backdrop", filename);
            expect(pixel(backdrop, 0, 0)).toEqual([242, 239, 233, 255]);
            expect(colorDistance(pixel(backdrop, 26 * 3, gridY), grid)).toBeLessThanOrEqual(2);

            if (archetype === "night-owl") {
              const reference = PNG.sync.read(
                await card.screenshot({
                  path: testInfo.outputPath("export-preview.png"),
                  style: `
                  .card-screen { background: #f2efe9 !important; }
                  .card-screen__stage::before, .card-screen__stage::after { display: none; }
                  .card-screen__header, .card-screen__intro,
                  .card-screen__toast, .card-screen__replay { visibility: hidden; }
                  .card-screen__float {
                    position: fixed !important;
                    inset: 0 auto auto 0 !important;
                    animation: none !important;
                    transform: none !important;
                    filter: none !important;
                  }
                `,
                }),
              );
              const diff = new PNG({ width: png.width, height: png.height });
              const changed = pixelmatch(
                reference.data,
                backdrop.data,
                diff.data,
                png.width,
                png.height,
              );
              await testInfo.attach("export-diff", {
                body: PNG.sync.write(diff),
                contentType: "image/png",
              });
              expect(changed / (png.width * png.height)).toBeLessThan(0.01);
            }
            expect(
              requests.every((request) => new URL(request).origin === new URL(url).origin),
            ).toBe(true);
          } finally {
            page.off("request", record);
          }
        },
      );
    });
  }

  test("copies the transparent PNG and shows selectable alt text @export", async ({
    page,
    context,
    browserName,
  }) => {
    await withPreview(
      ["--approve-agent", "codex", "--logs", `codex=${join(fixtures, "night-owl")}`],
      async (url) => {
        if (browserName === "chromium") {
          await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
        }
        await page.goto(url);
        await page.getByRole("button", { name: "Copy image", exact: true }).click();
        await expect(page.getByRole("status")).toHaveText("Image copied.");
        if (browserName === "chromium") {
          const clipboardBytes = await page.evaluate(async () => {
            const [item] = await navigator.clipboard.read();
            return Array.from(
              new Uint8Array(await (await item.getType("image/png")).arrayBuffer()),
            );
          });
          const png = PNG.sync.read(Buffer.from(clipboardBytes));
          expect([png.width, png.height]).toEqual([1020, 1860]);
          expect(pixel(png, 0, 0)[3]).toBe(0);
        }
        await page.getByText("More options", { exact: true }).click();
        const stats = await page
          .locator("[data-card] dl > div")
          .evaluateAll((rows) =>
            rows
              .slice(0, 2)
              .map(
                (row) =>
                  `${row.querySelector("dt").textContent} ${row.querySelector("dd").textContent}`,
              ),
          );
        await expect(page.locator("details p span")).toHaveText(
          `Night Owl card: FOR A LITTLE EXTRA SLEEP. ${stats.join(", ")}.`,
        );
      },
    );
  });
});

test("keeps all four histories and PNG metadata private throughout the preview @export", async ({
  page,
  context,
}) => {
  const { args, canaries } = await writePrivacyFixtures(fixtures);
  await page.emulateMedia({ reducedMotion: "reduce", colorScheme: "light" });

  // Simulate a browser encoder adding a valid tEXt chunk before IEND.
  const text = Buffer.from(`Comment\0${canaries.join(" ")}`);
  const chunk = Buffer.alloc(text.length + 12);
  chunk.writeUInt32BE(text.length);
  chunk.write("tEXt", 4);
  text.copy(chunk, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, 8 + text.length)), 8 + text.length);
  await page.addInitScript(
    (metadata) => {
      const toBlob = HTMLCanvasElement.prototype.toBlob;
      HTMLCanvasElement.prototype.toBlob = function (callback, ...options) {
        toBlob.call(
          this,
          (blob) => {
            if (blob?.type !== "image/png") {
              callback(blob);
              return;
            }
            callback(
              new Blob([blob.slice(0, -12), new Uint8Array(metadata), blob.slice(-12)], {
                type: blob.type,
              }),
            );
          },
          ...options,
        );
      };
    },
    [...chunk],
  );

  await withPreview(
    args,
    async (url) => {
      const origin = new URL(url).origin;
      const externalRequests = [];
      const previewResponses = [];
      await context.route("**/*", (route) => {
        const target = route.request().url();
        if (new URL(target).origin === origin) return route.continue();
        externalRequests.push(target);
        return route.abort();
      });
      page.on("websocket", (socket) => externalRequests.push(socket.url()));
      page.on("response", (response) => {
        if (response.url() === url || response.url() === `${url}/data`)
          previewResponses.push(response.text());
      });

      await page.goto(url);
      await expect(page.locator(".card-screen__coverage")).toHaveText(
        "Based on Antigravity CLI, Claude, Codex, Cursor desktop.",
      );
      const savedTheme = page.waitForResponse(`${url}/theme/dark`);
      await page.getByRole("button", { name: "Dark mode" }).click();
      expect((await savedTheme).status()).toBe(204);
      const filename = "agent-wrapped-2026-hatchling.png";
      const transparent = await downloadBytes(page, "Download PNG", filename);
      await page.getByText("More options", { exact: true }).click();
      const backdrop = await downloadBytes(page, "Download with backdrop", filename);
      const outputs = [await page.content(), ...(await Promise.all(previewResponses))];
      for (const canary of canaries) {
        for (const output of outputs)
          expect(output.toLowerCase()).not.toContain(canary.toLowerCase());
        expect(transparent.includes(canary)).toBe(false);
        expect(backdrop.includes(canary)).toBe(false);
      }
      expect(externalRequests).toEqual([]);
    },
    { config: "config-privacy" },
  );
});

function contrast(a, b) {
  function luminance(hex) {
    return [0.2126, 0.7152, 0.0722].reduce((total, weight, index) => {
      const channel = Number.parseInt(hex.slice(1 + 2 * index, 3 + 2 * index), 16) / 255;
      const linear = channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      return total + weight * linear;
    }, 0);
  }
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

function nightOwlArgs() {
  return ["--approve-agent", "codex", "--logs", `codex=${join(fixtures, "night-owl")}`];
}

test("copies the sticker, opens a personalized X draft, and links to the gallery @export", async ({
  page,
  context,
  browserName,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const referrers = [];
  await context.route(/^https:\/\/(x\.com|wrapped\.beebombshell\.com)\//, async (route) => {
    referrers.push(await route.request().headerValue("referer"));
    await route.fulfill({ body: "" });
  });
  await withPreview([...nightOwlArgs(), "--handle", "secretowner"], async (url) => {
    if (browserName === "chromium") {
      await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: url });
    }
    await page.goto(url);
    const share = page.getByRole("button", { name: "Share on X" });
    await expect(share).toBeVisible();
    const peakHour = await page.locator(".wrapped-card__stat").first().locator("dd").textContent();
    expect(referrers).toEqual([]);
    const [draft] = await Promise.all([page.waitForEvent("popup"), share.click()]);
    await draft.waitForURL("https://x.com/intent/tweet?**");
    const intent = new URL(draft.url());
    expect(intent.origin + intent.pathname).toBe("https://x.com/intent/tweet");
    expect(intent.searchParams.get("url")).toBe("https://wrapped.beebombshell.com/");
    const post = intent.searchParams.get("text");
    expect(post).toContain("My 2026 #AgentWrapped archetype is Night Owl.");
    expect(post).toContain(`Peak hour: ${peakHour}`);
    expect(post).not.toContain("secretowner");
    expect(await draft.evaluate(() => window.opener)).toBeNull();
    await draft.close();
    await expect(page.getByRole("status")).toHaveText(
      "Sticker copied. Don’t forget to paste it into your X draft.",
    );
    if (browserName === "chromium") {
      await page.bringToFront();
      const dimensions = await page.evaluate(async () => {
        const [item] = await navigator.clipboard.read();
        const image = await createImageBitmap(await item.getType("image/png"));
        return [image.width, image.height];
      });
      expect(dimensions).toEqual([1020, 1860]);
    }

    const [gallery] = await Promise.all([
      page.waitForEvent("popup"),
      page.getByRole("link", { name: "Explore all archetypes" }).click(),
    ]);
    expect(gallery.url()).toBe("https://wrapped.beebombshell.com/gallery/");
    expect(referrers).toEqual([null, null]);
    await gallery.close();
  });
});

test("offers a draft link and PNG instructions when sharing is blocked", async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
    window.open = () => null;
  });
  await context.route("https://x.com/intent/tweet?**", (route) => route.fulfill({ body: "" }));
  await withPreview(nightOwlArgs(), async (url) => {
    await page.goto(url);
    await page.getByRole("button", { name: "Share on X" }).click();
    const link = page.getByRole("link", { name: "Open X draft" });
    await expect(link).toHaveAccessibleDescription(
      "Download the PNG and attach it to your X draft.",
    );
    const [draft] = await Promise.all([page.waitForEvent("popup"), link.click()]);
    await expect(draft).toHaveURL(/^https:\/\/x\.com\/intent\/tweet\?/);
  });
});

test.describe("card screen snapshots", () => {
  test.use({ deviceScaleFactor: 1, reducedMotion: "reduce" });

  for (const [layout, viewport] of Object.entries({
    desktop: { width: 1280, height: 800 },
    mobile: { width: 390, height: 844 },
  })) {
    for (const colorScheme of ["light", "dark"]) {
      test(`${layout} in ${colorScheme} mode`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ colorScheme });
        await withPreview(nightOwlArgs(), async (url) => {
          await page.goto(url);
          await expect(page.getByRole("heading", { level: 1 })).toHaveText("You’re a Night Owl.");
          await page.evaluate(() => document.fonts.ready);
          expect(
            await page
              .locator(".card-screen")
              .evaluate((screen) => screen.getAnimations({ subtree: true }).length),
          ).toBe(0);
          await expect(page.getByRole("button", { name: "Replay reveal" })).toBeHidden();
          await expect(page).toHaveScreenshot(`card-screen-${layout}-${colorScheme}.png`, {
            fullPage: true,
            maxDiffPixelRatio: 0.015,
          });
          await page.getByText("More options", { exact: true }).click();
          const panel = page.locator(".card-screen__option-panel");
          await expect(panel).toBeVisible();
          expect(
            await panel.evaluate((element) => {
              const { right, bottom } = element.getBoundingClientRect();
              const screen = element.closest(".card-screen").getBoundingClientRect();
              return right <= screen.right && bottom <= screen.bottom;
            }),
          ).toBe(true);
        });
      });
    }
  }
});

test("the theme follows the system until a choice is saved across CLI runs", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
  await withPreview(
    nightOwlArgs(),
    async (url) => {
      await page.goto(url);
      const screen = page.locator(".card-screen");
      await expect(screen).toHaveCSS("background-color", "rgb(0, 0, 0)");
      await page.emulateMedia({ colorScheme: "light" });
      await expect(screen).toHaveCSS("background-color", "rgb(243, 240, 232)");
      const saved = page.waitForResponse(`${url}/theme/dark`);
      const darkMode = page.getByRole("button", { name: "Dark mode" });
      await expect(darkMode.locator("svg:visible")).toHaveCount(1);
      await darkMode.click();
      expect((await saved).status()).toBe(204);
      await expect(screen).toHaveCSS("background-color", "rgb(0, 0, 0)");
    },
    { config: "config-theme" },
  );

  await withPreview(
    nightOwlArgs(),
    async (url) => {
      await page.goto(url);
      const lightMode = page.getByRole("button", { name: "Light mode" });
      await expect(lightMode.locator("svg:visible")).toHaveCount(1);
      await expect(page.locator(".card-screen")).toHaveCSS("background-color", "rgb(0, 0, 0)");
    },
    { config: "config-theme" },
  );
});

function observeLayoutShifts(page) {
  return page.addInitScript(() => {
    window.layoutShifts = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (!entry.hadRecentInput) window.layoutShifts += entry.value;
      }
    }).observe({ type: "layout-shift", buffered: true });
  });
}

test("the reveal can be skipped, replayed, and finishes without layout shifts", async ({
  page,
}) => {
  await observeLayoutShifts(page);
  await withPreview(nightOwlArgs(), async (url) => {
    await page.goto(url);
    const screen = page.locator(".card-screen");
    await expect(screen).toHaveAttribute("data-revealing");
    await page.getByRole("heading", { level: 1 }).click();
    await expect(screen).not.toHaveAttribute("data-revealing");
    await page.getByRole("button", { name: "Replay reveal" }).click();
    await expect(screen).toHaveAttribute("data-revealing");
    await expect(screen).not.toHaveAttribute("data-revealing", { timeout: 6_000 });
    await expect(page.locator(".card-screen__float")).toHaveCSS("animation-name", "screen-float");
    expect(await page.evaluate(() => window.layoutShifts)).toBe(0);
  });
});

test("exports the same PNG during the reveal, while floating, and in reduced-motion dark mode @export", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "light" });
  await withPreview(nightOwlArgs(), async (url) => {
    const filename = "agent-wrapped-2026-night-owl.png";
    await page.goto(url);
    await expect(page.locator(".card-screen")).toHaveAttribute("data-revealing");
    const duringReveal = await downloadBytes(page, "Download PNG", filename);
    await expect(page.getByRole("status")).toHaveText("Download started.");
    await expect(page.locator(".card-screen__float")).toHaveCSS("animation-name", "screen-float");
    const floating = await downloadBytes(page, "Download PNG", filename);
    expect(floating.equals(duringReveal)).toBe(true);

    await page.emulateMedia({ colorScheme: "dark", reducedMotion: "reduce" });
    await page.setViewportSize({ width: 390, height: 844 });
    const darkMobile = await downloadBytes(page, "Download PNG", filename);
    expect(darkMobile.equals(duringReveal)).toBe(true);
    expect(pixel(PNG.sync.read(darkMobile), 0, 0)[3]).toBe(0);
  });
});

for (const [layout, viewport] of Object.entries({
  desktop: { width: 1440, height: 1000 },
  mobile: { width: 390, height: 844 },
})) {
  test(`the ${layout} loading screen shows a checker shell until the report arrives without shifting`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize(viewport);
    await observeLayoutShifts(page);
    const server = `
    import { selectArchetype } from "./dist/archetypes/index.js";
    import { preparePreview } from "./dist/cli/preview.js";
    import { createEmptyMetrics } from "./dist/metrics/index.js";

    const { card } = selectArchetype(createEmptyMetrics(2026));
    const placeholder = { card, summary: "No approved history found for 2026.", coverage: "" };
    const preview = await preparePreview();
    const url = await preview(placeholder, () => new Promise((resolve) => {
      process.stdin.once("data", () => resolve({ ...placeholder, summary: "Report ready." }));
    }));
    console.log("Open your local card at " + url);
  `;
    await withPreview(
      [],
      async (url, release) => {
        await page.goto(url);
        await expect(page.getByRole("heading", { level: 1 })).toHaveText("Preparing your card…");
        await expect(page.locator("[data-card]")).toBeVisible();
        await expect(page.locator("[data-card-panel]")).toBeHidden();
        await expect(page.getByRole("button", { name: "Download PNG" })).toBeHidden();
        expect((await request.get(new URL("/data", url).href)).status()).toBe(404);

        release.end("ready");
        await expect(page.getByText("Report ready.")).toBeVisible();
        await expect(page.locator("[data-card-panel]")).toBeVisible();
        // Let Chromium deliver layout-shift entries for the report's first painted frame.
        await page.evaluate(
          () =>
            new Promise((resolve) => {
              requestAnimationFrame(() => requestAnimationFrame(resolve));
            }),
        );
        expect(await page.evaluate(() => window.layoutShifts)).toBe(0);
      },
      { nodeArgs: ["--input-type=module", "-e", server] },
    );
  });
}

test("the coverage note identifies a detected Antigravity IDE folder", async ({ page }) => {
  const home = join(fixtures, "ide-home");
  await mkdir(join(home, ".gemini", "antigravity", "conversations"), { recursive: true });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await withPreview(
    ["--agent", "antigravity"],
    async (url) => {
      await page.goto(url);
      await expect(
        page.getByText("Excluded sources: Antigravity IDE (experimental)."),
      ).toBeVisible();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("You’re a Hatchling.");
    },
    { home },
  );
});

test.describe("horizontal card", () => {
  test.use({ deviceScaleFactor: 1, reducedMotion: "reduce" });

  for (const archetype of archetypes) {
    test(`lays out ${archetype} in two columns inside its silhouette and downloads it @export`, async ({
      page,
    }) => {
      await withPreview(
        ["--approve-agent", "codex", "--logs", `codex=${join(fixtures, archetype)}`],
        async (url) => {
          await page.goto(url);
          await page.getByRole("button", { name: "Switch to horizontal card" }).click();
          const card = page.locator(`[data-card][data-archetype="${archetype}"]`);
          await expect(card).toHaveAttribute("data-orientation", "horizontal");
          await expect(page.getByRole("button", { name: "Switch to vertical card" })).toBeVisible();
          await page.evaluate(() => document.fonts.ready);

          const layout = await card.evaluate((element) => {
            // Measure the card flat, without the preview's tilt and scale.
            element.closest(".card-screen__float").style.transform = "none";
            const panel = element.querySelector("[data-card-panel]");
            const bounds = panel.getBoundingClientRect();
            const [topLeft, topRight, bottomRight, bottomLeft] = [
              "borderTopLeftRadius",
              "borderTopRightRadius",
              "borderBottomRightRadius",
              "borderBottomLeftRadius",
            ].map((corner) => {
              const [x, y = x] = getComputedStyle(panel)[corner].split(" ").map(Number.parseFloat);
              return { x, y };
            });
            // True when a point this far in from a corner is cut off by its curve.
            const outside = (dx, dy, { x, y }) =>
              dx < x && dy < y && ((x - dx) / x) ** 2 + ((y - dy) / y) ** 2 > 1;
            const clipped = [
              ".wrapped-card__meta",
              "[data-card-name]",
              ".wrapped-card__stat",
              ".wrapped-card__ingredients",
              "[data-card-wordmark]",
              "[data-card-site]",
            ].flatMap((selector) =>
              [...element.querySelectorAll(selector)]
                .filter((node) => {
                  const range = document.createRange();
                  range.selectNodeContents(node);
                  const text = range.getBoundingClientRect();
                  // The display font's text bounds are taller than its glyphs and line box.
                  const line = node.getBoundingClientRect();
                  const left = text.left - bounds.left;
                  const top = Math.max(text.top, line.top) - bounds.top;
                  const right = bounds.right - text.right;
                  const bottom = bounds.bottom - Math.min(text.bottom, line.bottom);
                  return (
                    Math.min(left, top, right, bottom) < 0 ||
                    outside(left, top, topLeft) ||
                    outside(right, top, topRight) ||
                    outside(right, bottom, bottomRight) ||
                    outside(left, bottom, bottomLeft)
                  );
                })
                .map(() => selector),
            );
            const box = (selector) => element.querySelector(selector).getBoundingClientRect();
            return {
              size: [element.offsetWidth, element.offsetHeight],
              clipped,
              nameShown:
                element.querySelector("[data-card-name]").scrollWidth <=
                box("[data-card-name]").width,
              mascotAboveName: box(".wrapped-card__mascot").top < box("[data-card-name]").top,
              nameLeftOfStats: box("[data-card-name]").right <= box(".wrapped-card__stats").left,
              statsAboveWordmark:
                box(".wrapped-card__ingredients").bottom <= box("[data-card-wordmark]").top,
            };
          });
          expect(layout, archetype).toEqual({
            size: [620, 340],
            clipped: [],
            nameShown: true,
            mascotAboveName: true,
            nameLeftOfStats: true,
            statsAboveWordmark: true,
          });

          const png = PNG.sync.read(
            await downloadBytes(
              page,
              "Download PNG",
              `agent-wrapped-2026-${archetype}-horizontal.png`,
            ),
          );
          expect([png.width, png.height]).toEqual([1860, 1020]);
          for (const [x, y] of [
            [0, 0],
            [png.width - 1, 0],
            [png.width - 1, png.height - 1],
            [0, png.height - 1],
          ]) {
            expect(pixel(png, x, y)[3], archetype).toBe(0);
          }
          expect(pixel(png, png.width / 2, png.height / 2)[3], archetype).toBe(255);
        },
      );
    });
  }

  for (const [layout, viewport] of Object.entries({
    desktop: { width: 1280, height: 800 },
    mobile: { width: 390, height: 844 },
  })) {
    test(`fits the ${layout} stage and switches back to the vertical card`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await withPreview(nightOwlArgs(), async (url) => {
        await page.goto(url);
        await page.getByRole("button", { name: "Switch to horizontal card" }).click();
        const fit = await page.locator("[data-card]").evaluate((card) => {
          const { left, right, bottom } = card.getBoundingClientRect();
          const tools = document.querySelector(".card-screen__tools").getBoundingClientRect();
          return {
            inside: left >= 0 && right <= window.innerWidth,
            clearOfButtons: bottom <= tools.top || right <= tools.left,
            scrolls: document.documentElement.scrollWidth > window.innerWidth,
          };
        });
        expect(fit).toEqual({ inside: true, clearOfButtons: true, scrolls: false });

        await page.getByRole("button", { name: "Switch to vertical card" }).click();
        const card = page.locator("[data-card]");
        await expect(card).toHaveAttribute("data-orientation", "vertical");
        expect(
          await card.evaluate((element) => [element.offsetWidth, element.offsetHeight]),
        ).toEqual([340, 620]);
        const download = await downloadCard(
          page,
          "Download PNG",
          "agent-wrapped-2026-night-owl.png",
        );
        expect(pixel(download, 0, 0)[3]).toBe(0);
      });
    });
  }
});
