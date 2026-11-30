import { randomBytes } from "node:crypto";
import { once } from "node:events";
import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname } from "node:path";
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
  hasActivity: boolean;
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

  return async (data: PreviewData): Promise<string> => {
    const privatePath = `/preview/${randomBytes(24).toString("hex")}`;
    // Escape markup inside the JSON script element, including any user-entered handle.
    const json = JSON.stringify(data).replaceAll("<", "\\u003c");
    const html = template.replace(DATA_SLOT, () => DATA_SLOT.replace("null", () => json));
    let address: string;
    const server = createServer((request, response) => {
      response.setHeader("Cache-Control", "no-store");
      response.setHeader("X-Content-Type-Options", "nosniff");
      if (request.headers.host !== address || request.method !== "GET") {
        response.writeHead(404).end();
        return;
      }
      if (request.url === privatePath) {
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader(
          "Content-Security-Policy",
          "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; font-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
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
    return `http://${address}${privatePath}`;
  };
}
