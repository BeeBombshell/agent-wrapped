import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join } from "node:path";
import type { CardModel } from "../archetypes/types.js";

const HOST = "127.0.0.1";
const BUILD = new URL("../../dist/app/", import.meta.url);
const DATA_SLOT = '<script id="wrapped-preview" type="application/json">null</script>';
const CONTENT_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".woff2", "font/woff2"],
]);

export interface PreviewData {
  card: CardModel;
  summary: string;
  coverage: string;
}

type PreviewTheme = "light" | "dark";

function isPreviewTheme(value: unknown): value is PreviewTheme {
  return value === "light" || value === "dark";
}

export interface PreviewBootstrap {
  data: PreviewData;
  loading: boolean;
  theme?: PreviewTheme;
}

export class PreviewError extends Error {}

export async function preparePreview() {
  const assets = new Map<string, { body: Buffer; type: string }>();
  let template: string;
  try {
    template = await readFile(new URL("index.html", BUILD), "utf8");
    if (!template.includes(DATA_SLOT)) throw new Error("Missing preview data slot");
    const directory = new URL("assets/", BUILD);
    await Promise.all(
      (await readdir(directory)).map(async (name) => {
        const type = CONTENT_TYPES.get(extname(name));
        if (type) {
          const body = await readFile(new URL(encodeURIComponent(name), directory));
          assets.set(`/assets/${encodeURIComponent(name)}`, { body, type });
        }
      }),
    );
  } catch {
    throw new PreviewError("Could not load the card preview. Run pnpm build, then try again.");
  }

  return async (placeholder: PreviewData, load: () => Promise<PreviewData>): Promise<string> => {
    const privatePath = `/preview/${randomBytes(24).toString("hex")}`;
    const settings = join(
      process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
      "agent-wrapped",
    );
    const themeFile = join(settings, "preview-theme");
    const savedTheme = await readFile(themeFile, "utf8").catch(() => "");
    let theme = isPreviewTheme(savedTheme) ? savedTheme : undefined;
    let themeWrite = Promise.resolve();
    let data: PreviewData | undefined;
    let result: Promise<PreviewData>;
    let address: string;
    const server = createServer((request, response) => {
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      if (request.headers.host !== address) {
        response.writeHead(404).end();
        return;
      }
      const requestedTheme = request.url?.slice(privatePath.length + "/theme/".length);
      if (
        request.method === "POST" &&
        request.headers.origin === `http://${address}` &&
        request.url?.startsWith(`${privatePath}/theme/`) &&
        isPreviewTheme(requestedTheme)
      ) {
        request.resume();
        const save = themeWrite.then(async () => {
          await mkdir(settings, { recursive: true, mode: 0o700 });
          const temp = `${themeFile}.${randomBytes(12).toString("hex")}`;
          try {
            await writeFile(temp, requestedTheme, { mode: 0o600 });
            await rename(temp, themeFile);
            theme = requestedTheme;
          } finally {
            await rm(temp, { force: true });
          }
        });
        themeWrite = save.catch(() => {});
        void save.then(
          () => response.writeHead(204).end(),
          () => response.writeHead(500).end(),
        );
        return;
      }
      if (request.method !== "GET") {
        response.writeHead(404).end();
        return;
      }
      if (request.url === `${privatePath}/data`) {
        void result.then((preview) =>
          response
            .writeHead(200, { "Content-Type": "application/json" })
            .end(JSON.stringify(preview)),
        );
        return;
      }
      if (request.url === privatePath) {
        const bootstrap: PreviewBootstrap = {
          data: data ?? placeholder,
          loading: !data,
          ...(theme && { theme }),
        };
        // Escape markup inside the JSON script element, including any user-entered handle.
        const json = JSON.stringify(bootstrap).replaceAll("<", "\\u003c");
        const html = template.replace(DATA_SLOT, () => DATA_SLOT.replace("null", () => json));
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'",
        );
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(html);
        return;
      }
      const asset = assets.get(request.url ?? "");
      if (asset) {
        response.writeHead(200, { "Content-Type": asset.type }).end(asset.body);
        return;
      }
      response.writeHead(404).end();
    });

    try {
      server.listen(0, HOST);
      await once(server, "listening");
    } catch {
      throw new PreviewError("Could not start the local card preview.");
    }
    const bound = server.address();
    if (!bound || typeof bound === "string") {
      server.close();
      throw new PreviewError("Could not find the local card preview address.");
    }
    address = `${HOST}:${bound.port}`;
    result = Promise.resolve()
      .then(load)
      .catch(() => ({ ...placeholder, summary: "Couldn’t read your approved history." }))
      .then((preview) => {
        data = preview;
        return preview;
      });
    return `http://${address}${privatePath}`;
  };
}
