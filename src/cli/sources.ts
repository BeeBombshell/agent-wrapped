import { antigravitySurface } from "../ingest/adapters/antigravity.js";
import type { LogSource, Provider } from "../ingest/index.js";

export const SOURCE_LABELS: Record<Provider, string> = {
  codex: "Codex",
  claude: "Claude",
  cursor: "Cursor desktop",
  "antigravity-cli": "Antigravity CLI",
  "antigravity-ide": "Antigravity via T3 Code",
  "antigravity-standalone-ide": "Antigravity IDE (experimental)",
  opencode: "OpenCode",
  copilot: "GitHub Copilot CLI",
};

export function sourceProvider({ agent, path }: LogSource): Provider {
  return agent === "antigravity" ? `antigravity-${antigravitySurface(path)}` : agent;
}
