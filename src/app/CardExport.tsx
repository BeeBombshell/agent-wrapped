import { type RefObject, useState } from "react";
import type { CardModel } from "../archetypes/types.js";
import { ARCHETYPE_DESIGNS } from "../design/archetypes.js";
import { formatCardAltText, formatExportFilename } from "../export/index.js";

const PUBLIC_SITE = "https://wrapped.beebombshell.com";

export function CardExport({
  model,
  card,
  showToast,
}: {
  model: CardModel;
  card: RefObject<HTMLElement | null>;
  showToast: (message: string, persistent?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const { name, tagline } = ARCHETYPE_DESIGNS[model.archetype];
  const altText = formatCardAltText({
    archetypeName: name,
    tagline,
    stat1: model.stats[0],
    stat2: model.stats[1],
  });
  const highlights = model.stats
    .filter(({ value }) => value !== "—")
    .slice(0, 2)
    .map(({ label, value }) => `${label[0]}${label.slice(1).toLowerCase()}: ${value}`);
  const post = new URL("https://x.com/intent/tweet");
  post.searchParams.set(
    "text",
    [`My ${model.year} #AgentWrapped archetype is ${name}.`, highlights.join("\n"), "What’s yours?"]
      .filter(Boolean)
      .join("\n\n"),
  );
  post.searchParams.set("url", `${PUBLIC_SITE}/`);

  async function exportImage(action: "download" | "backdrop" | "copy") {
    const element = card.current;
    if (!element || busy) return;
    if (action === "copy" && (!navigator.clipboard?.write || !window.ClipboardItem)) {
      showToast("Image copying is unavailable in this browser. Download the PNG instead.");
      return;
    }

    setBusy(true);
    showToast("Preparing image…", true);
    try {
      const image = import("../export/capture.js").then(({ captureCard }) =>
        captureCard(element, action === "backdrop"),
      );
      if (action === "copy") {
        // Start the clipboard write in the click handler, while Safari allows it.
        await Promise.all([
          navigator.clipboard.write([new ClipboardItem({ "image/png": image })]),
          image,
        ]);
        showToast("Image copied.");
      } else {
        const url = URL.createObjectURL(await image);
        const link = document.createElement("a");
        link.href = url;
        link.download = formatExportFilename(model.year, model.archetype);
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        showToast("Download started.");
      }
    } catch {
      showToast(
        action === "copy"
          ? "Couldn’t copy the image. Download the PNG instead."
          : "Couldn’t create the PNG. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card-screen__actions">
      <div className="card-screen__buttons">
        <button
          className="card-screen__primary"
          type="button"
          disabled={busy}
          onClick={() => void exportImage("download")}
        >
          Download PNG
        </button>
        <button
          className="card-screen__secondary"
          type="button"
          disabled={busy}
          onClick={() => void exportImage("copy")}
        >
          Copy image
        </button>
      </div>
      <div className="card-screen__share">
        <a href={post.href} target="_blank" rel="noreferrer" aria-describedby="sticker-share-help">
          Share on X
        </a>
        <p id="sticker-share-help">Copy or download your sticker, then add it to your draft.</p>
      </div>
      <div className="card-screen__links">
        <details className="card-screen__options">
          <summary>More options</summary>
          <div className="card-screen__option-panel">
            <button type="button" disabled={busy} onClick={() => void exportImage("backdrop")}>
              Download with backdrop
            </button>
            <p>
              <strong>Image alt text</strong>
              <br />
              <span>{altText}</span>
            </p>
          </div>
        </details>
        <a href={`${PUBLIC_SITE}/gallery/`} target="_blank" rel="noreferrer">
          Explore all archetypes
        </a>
      </div>
    </div>
  );
}
