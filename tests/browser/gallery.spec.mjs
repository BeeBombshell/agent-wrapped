import { readFile, writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import pixelmatch from "pixelmatch";
import { PNG } from "pngjs";

const approvedArtboards = {
  "night-owl": "Night Owl",
  speedrunner: "Speedrunner",
  skeptic: "Skeptic",
  architect: "Architect",
};

function galleryCards(page, scale) {
  return page.locator(`[data-scale="${scale}"] [data-card]`);
}

test.beforeEach(async ({ page }) => {
  await page.goto("/gallery");
  await expect(galleryCards(page, 1).first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
});

test("the gallery renders all card sizes", async ({ page }, testInfo) => {
  const standardCards = galleryCards(page, 1);
  await expect(standardCards).toHaveCount(13);

  const dimensions = (cards) =>
    cards.evaluateAll((nodes) =>
      nodes.map((card) => {
        const { width, height } = card.getBoundingClientRect();
        return { id: card.getAttribute("data-archetype"), width, height };
      }),
    );
  const originals = await dimensions(standardCards);
  await page.screenshot({ path: testInfo.outputPath("gallery-desktop.png") });
  await page.getByRole("button", { name: "3×", exact: true }).click();
  const enlargedCards = galleryCards(page, 3);
  await expect(enlargedCards).toHaveCount(13);
  const enlarged = await dimensions(enlargedCards);
  expect(new Set(originals.map(({ id }) => id)).size).toBe(13);
  for (const { id, width, height } of originals) {
    expect({ width, height }, id).toEqual({ width: 340, height: 620 });
    expect(enlarged).toContainEqual({ id, width: 1020, height: 1860 });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  const scrollSizes = await enlargedCards
    .first()
    .locator("..")
    .evaluate((row) => ({
      row: row.scrollWidth - row.clientWidth,
      page: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    }));
  expect(scrollSizes.row).toBeGreaterThan(0);
  expect(scrollSizes.page).toBe(0);
  await page.getByRole("button", { name: "1×", exact: true }).click();
  await expect(standardCards).toHaveCount(13);
  await page.screenshot({ path: testInfo.outputPath("gallery-mobile.png") });
});

test("card copy fits and wordmarks clear both curves at readable contrast", async ({ page }) => {
  const cards = galleryCards(page, 1);
  await expect(cards).toHaveCount(13);

  const measurements = await cards.evaluateAll((nodes) => {
    function horizontalOverflow(text, bounds) {
      return Math.max(bounds.left - text.left, text.right - bounds.right);
    }

    function textRect(element) {
      const range = document.createRange();
      range.selectNodeContents(element);
      return range.getBoundingClientRect();
    }

    function luminance(rgb) {
      const channels = rgb
        .match(/[\d.]+/g)
        .slice(0, 3)
        .map(Number);
      const [red, green, blue] = channels.map((channel) => {
        const scaled = channel / 255;
        return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    }

    return nodes.map((card) => {
      const panel = card.querySelector("[data-card-panel]");
      const name = card.querySelector("[data-card-name]");
      const wordmark = card.querySelector("[data-card-wordmark]");
      const ingredients = card.querySelector(".wrapped-card__ingredients");
      const panelRect = panel.getBoundingClientRect();
      const nameText = textRect(name);
      const nameBox = name.getBoundingClientRect();
      const wordmarkText = textRect(wordmark);
      const ingredientsText = textRect(ingredients);
      const panelStyle = getComputedStyle(panel);
      const stats = card.querySelectorAll("dl > div");
      const statsOverflow = Math.max(
        ...Array.from(stats, (row) => {
          const label = textRect(row.querySelector("dt"));
          const value = textRect(row.querySelector("dd"));
          const bounds = row.getBoundingClientRect();
          return Math.max(
            horizontalOverflow(label, bounds),
            horizontalOverflow(value, bounds),
            label.right - value.left,
          );
        }),
      );
      const ink = luminance(getComputedStyle(wordmark).color);
      const background = luminance(panelStyle.backgroundColor);
      const distanceFromBottom = panelRect.bottom - wordmarkText.bottom;
      const halfPanelWidth = panelRect.width / 2;
      const cornerWidths = [panelStyle.borderBottomLeftRadius, panelStyle.borderBottomRightRadius];
      const clearance = Math.min(
        ...cornerWidths.map((corner) => {
          const [rx, ry = rx] = corner.split(" ").map(Number.parseFloat);
          if (distanceFromBottom >= ry) return halfPanelWidth;
          const dy = (ry - distanceFromBottom) / ry;
          return halfPanelWidth - rx * (1 - Math.sqrt(1 - dy ** 2));
        }),
      );
      return {
        id: card.getAttribute("data-archetype"),
        nameOverflow: horizontalOverflow(nameText, nameBox),
        ingredientsOverflow: horizontalOverflow(
          ingredientsText,
          ingredients.getBoundingClientRect(),
        ),
        statsCount: stats.length,
        statsOverflow,
        gridSize: panelStyle.backgroundSize,
        contrast: (Math.max(ink, background) + 0.05) / (Math.min(ink, background) + 0.05),
        centerOffset: Math.abs(
          wordmarkText.left + wordmarkText.width / 2 - (panelRect.left + halfPanelWidth),
        ),
        clearance,
        requiredClearance: Math.max(112, wordmarkText.width / 2 + 12),
      };
    });
  });

  for (const card of measurements) {
    expect.soft(card.nameOverflow, `${card.id} name overflow`).toBeLessThanOrEqual(0.5);
    expect
      .soft(card.ingredientsOverflow, `${card.id} ingredients overflow`)
      .toBeLessThanOrEqual(0.5);
    expect.soft(card.statsCount, `${card.id} stat count`).toBe(4);
    expect.soft(card.statsOverflow, `${card.id} stat overflow`).toBeLessThanOrEqual(0.5);
    expect.soft(card.gridSize, `${card.id} repeating grid size`).toBe("22px 22px");
    expect.soft(card.contrast, `${card.id} ink on panel`).toBeGreaterThanOrEqual(4.5);
    expect.soft(card.centerOffset, `${card.id} wordmark centering`).toBeLessThanOrEqual(0.5);
    expect
      .soft(card.clearance, `${card.id} wordmark clearance`)
      .toBeGreaterThanOrEqual(card.requiredClearance);
  }
});

for (const [id, name] of Object.entries(approvedArtboards)) {
  test(`${name} matches its visual reference`, async ({ page }, testInfo) => {
    const card = galleryCards(page, 1).and(page.locator(`[data-archetype="${id}"]`));
    const screenshot = await card.screenshot({
      path: testInfo.outputPath("rendered-card.png"),
      animations: "disabled",
      style: "body, body :has([data-card]) { background: white !important; }",
    });
    // Linux Chromium rasterizes the bundled fonts differently from the canvas artboards.
    const referencePath =
      process.platform === "linux"
        ? testInfo.snapshotPath(`${id}.png`)
        : new URL(`../../public/cards/Archetype · ${name}.png`, import.meta.url);
    const reference = PNG.sync.read(await readFile(referencePath));
    const actual = PNG.sync.read(screenshot);
    expect([actual.width, actual.height]).toEqual([reference.width, reference.height]);

    const { width, height } = reference;
    const diff = new PNG({ width, height });
    const pixels = pixelmatch(reference.data, actual.data, diff.data, width, height, {
      threshold: 0.1,
    });
    const ratio = pixels / (width * height);
    if (ratio >= 0.01) {
      const diffFile = testInfo.outputPath("pixel-diff.png");
      await writeFile(diffFile, PNG.sync.write(diff));
      await testInfo.attach("rendered card", { body: screenshot, contentType: "image/png" });
      await testInfo.attach("pixel diff", { path: diffFile, contentType: "image/png" });
    }
    expect(ratio, `${name} pixel difference ${(ratio * 100).toFixed(2)}%`).toBeLessThan(0.01);
  });
}
