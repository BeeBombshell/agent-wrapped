import type { PreviewBootstrap } from "../cli/preview.js";
import { CARD_DIMENSIONS, TYPOGRAPHY } from "../design/tokens.js";
import { CardScreen } from "./CardScreen.js";
import { Gallery } from "./Gallery.js";

export function App({ preview }: { preview: PreviewBootstrap | null }) {
  if (window.location.pathname.replace(/\/$/, "") === "/gallery") return <Gallery />;
  if (preview) return <CardScreen bootstrap={preview} />;

  return (
    <main
      style={{
        minHeight: "100vh",
        display: "grid",
        placeItems: "center",
        fontFamily: TYPOGRAPHY.monoFont,
        backgroundColor: "#141417",
        color: "#f4f4f5",
        padding: "24px",
      }}
    >
      <section
        style={{
          width: `${CARD_DIMENSIONS.width}px`,
          minHeight: "220px",
          borderRadius: "28px",
          border: "2px dashed #52525b",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <h1
          style={{
            fontFamily: TYPOGRAPHY.displayFont,
            fontSize: "24px",
            margin: "0 0 12px",
            letterSpacing: "0.02em",
          }}
        >
          AGENT WRAPPED
        </h1>
        <p style={{ fontSize: "12px", lineHeight: 1.6, margin: 0, color: "#a1a1aa" }}>
          <a href="/gallery" style={{ color: "inherit" }}>
            Browse the 13 archetype cards
          </a>
        </p>
      </section>
    </main>
  );
}
