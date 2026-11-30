import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../design/card.css";
import "../design/fonts.css";
import { App } from "./App.js";

const rootEl = document.getElementById("root");
if (!rootEl) {
  throw new Error("Missing #root mount element");
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
