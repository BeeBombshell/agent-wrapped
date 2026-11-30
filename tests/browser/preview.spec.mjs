import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { expect, test } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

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

async function withPreview(args, inspect) {
  const child = spawn(process.execPath, ["dist/cli/index.js", "--year", "2026", ...args], {
    env: { ...process.env, TZ: "UTC", XDG_CONFIG_HOME: join(fixtures, "config") },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const exited = once(child, "close");
  let stderr = "";
  child.stderr.setEncoding("utf8").on("data", (chunk) => {
    stderr += chunk;
  });
  const output = createInterface({ input: child.stdout });
  try {
    for await (const line of output) {
      const url = line.match(
        /^Open your local card at (http:\/\/127\.0\.0\.1:\d+\/preview\/\w+)$/,
      )?.[1];
      if (url) {
        await inspect(url);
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

test("the built CLI renders each fixture with four readable stats", async ({ page }, testInfo) => {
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
        expect(requests.every((request) => new URL(request).origin === new URL(url).origin)).toBe(
          true,
        );
        if (archetype === "night-owl") {
          await page.screenshot({ path: testInfo.outputPath("preview-desktop.png") });
        }
      },
    );
    page.off("request", record);
  }
});

test("the preview handles missing consent, narrow screens, and literal handle text", async ({
  page,
  request,
}, testInfo) => {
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

async function downloadCard(page, button, filename) {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: button, exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toBe(filename);
  const bytes = await readFile(await download.path());
  expect(bytes.byteLength).toBeLessThan(600 * 1024);
  const png = PNG.sync.read(bytes);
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
  test.use({ deviceScaleFactor: 3 });

  test("downloads all 13 shapes with transparent curves and a panel-only grid @export", async ({
    page,
  }, testInfo) => {
    test.setTimeout(90_000);
    for (const archetype of archetypes) {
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
            const filename = `agent-wrapped-2026-${archetype}.png`;
            const png = await downloadCard(page, "Download PNG", filename);
            if (archetype === "night-owl") {
              await writeFile(testInfo.outputPath("transparent.png"), PNG.sync.write(png));
              await card.screenshot({ path: testInfo.outputPath("export-preview.png") });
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

            const backdrop = await downloadCard(page, "Download with backdrop", filename);
            expect(pixel(backdrop, 0, 0)).toEqual([242, 239, 233, 255]);
            expect(colorDistance(pixel(backdrop, 26 * 3, gridY), grid)).toBeLessThanOrEqual(2);

            if (archetype === "night-owl") {
              const reference = PNG.sync.read(await card.screenshot());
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
    }
  });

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
        await page.getByText("Image alt text", { exact: true }).click();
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
        await expect(page.locator("details p")).toHaveText(
          `Night Owl card: FOR A LITTLE EXTRA SLEEP. ${stats.join(", ")}.`,
        );
      },
    );
  });
});
