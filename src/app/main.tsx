import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { PreviewBootstrap } from "../cli/preview.js";
import "../design/card.css";
import "../design/fonts.css";
import { App } from "./App.js";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Missing #root mount element");
}
const preview = JSON.parse(
  document.getElementById("wrapped-preview")?.textContent ?? "null",
) as PreviewBootstrap | null;

const root = createRoot(rootEl);
function render() {
  root.render(
    <StrictMode>
      <App preview={preview} />
    </StrictMode>,
  );
}

if (preview) {
  // The reveal starts on mount. Load the local typefaces before its first frame.
  void Promise.allSettled([
    document.fonts.load('400 12px "Bowlby One"'),
    document.fonts.load('500 12px "JetBrains Mono"'),
    document.fonts.load('800 12px "JetBrains Mono"'),
  ]).then(render);
} else {
  render();
}
