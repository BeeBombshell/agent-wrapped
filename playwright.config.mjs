import { defineConfig } from "@playwright/test";

const port = 4175;
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "tests/browser",
  use: {
    baseURL,
    browserName: "chromium",
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 2,
  },
  webServer: {
    command: `pnpm dev --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: baseURL,
  },
});
