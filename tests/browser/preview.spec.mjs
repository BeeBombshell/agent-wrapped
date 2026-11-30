import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { expect, test } from "@playwright/test";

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
      "@</script>$&abcdefghiEXTRA",
    ],
    async (url) => {
      const response = await page.goto(url);
      await expect(page.getByText("No approved history found for 2026.")).toBeVisible();
      await expect(page.locator('[data-archetype="hatchling"]')).toBeVisible();
      await expect(page.locator(".wrapped-card__handle")).toHaveText("@</script>$&abcdefghi");
      await expect(page.locator("dl > div")).toHaveCount(4);
      expect(await response.text()).toContain("\\u003c/script>$&abcdefghi");
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(320);
      expect((await request.get(new URL("/", url).href)).status()).toBe(404);
      await page.screenshot({ path: testInfo.outputPath("preview-narrow.png") });
    },
  );
});
