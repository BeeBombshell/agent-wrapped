import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import type { PreviewData } from "../cli/preview.js";
import "../design/card.css";
import "../design/fonts.css";
import { App } from "./App.js";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Missing #root mount element");
}
const preview = JSON.parse(
  document.getElementById("wrapped-preview")?.textContent ?? "null",
) as PreviewData | null;

createRoot(rootEl).render(
  <StrictMode>
    <App preview={preview} />
  </StrictMode>,
);
