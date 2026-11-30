import { useRef, useState } from "react";
import type { CardModel } from "../archetypes/types.js";
import { ARCHETYPE_DESIGNS } from "../design/archetypes.js";
import { Card } from "../design/Card.js";
import { formatCardAltText, formatExportFilename } from "../export/index.js";

export function CardExport({ model }: { model: CardModel }) {
  const card = useRef<HTMLElement>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const { name, tagline } = ARCHETYPE_DESIGNS[model.archetype];
  const altText = formatCardAltText({
    archetypeName: name,
    tagline,
    stat1: model.stats[0],
    stat2: model.stats[1],
  });

  async function exportImage(action: "download" | "backdrop" | "copy") {
    const element = card.current;
    if (!element || busy) return;
    if (action === "copy" && (!navigator.clipboard?.write || !window.ClipboardItem)) {
      setStatus("Image copying is unavailable in this browser. Download the PNG instead.");
      return;
    }

    setBusy(true);
    setStatus("Preparing image…");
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
        setStatus("Image copied.");
      } else {
        const url = URL.createObjectURL(await image);
        const link = document.createElement("a");
        link.href = url;
        link.download = formatExportFilename(model.year, model.archetype);
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        setStatus("Download started.");
      }
    } catch {
      setStatus(
        action === "copy"
          ? "Couldn’t copy the image. Download the PNG instead."
          : "Couldn’t create the PNG. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <Card model={model} ref={card} />
      <section className="card-preview__export" aria-label="Export card">
        <div className="card-preview__actions">
          <button type="button" disabled={busy} onClick={() => void exportImage("download")}>
            Download PNG
          </button>
          <button type="button" disabled={busy} onClick={() => void exportImage("copy")}>
            Copy image
          </button>
          <button type="button" disabled={busy} onClick={() => void exportImage("backdrop")}>
            Download with backdrop
          </button>
        </div>
        <p className="card-preview__status" role="status">
          {status}
        </p>
        <details>
          <summary>Image alt text</summary>
          <p>{altText}</p>
        </details>
      </section>
    </>
  );
}
