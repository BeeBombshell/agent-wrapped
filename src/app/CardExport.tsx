import { type RefObject, useState } from "react";
import type { CardModel } from "../archetypes/types.js";
import { ARCHETYPE_DESIGNS } from "../design/archetypes.js";
import type { CardOrientation } from "../design/tokens.js";
import { formatCardAltText, formatExportFilename } from "../export/index.js";
import { PUBLIC_SITE } from "../public-site.js";

const STICKER_COPIED = "Sticker copied. Don’t forget to paste it into your X draft.";

export function CardExport({
  model,
  orientation,
  card,
  showToast,
}: {
  model: CardModel;
  orientation: CardOrientation;
  card: RefObject<HTMLElement | null>;
  showToast: (message: string, persistent?: boolean) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [draftBlocked, setDraftBlocked] = useState(false);
  const [shareHelp, setShareHelp] = useState(
    "Copies your sticker so you can paste it into the draft.",
  );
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
    [
      `My ${model.year} #AgentWrapped archetype is ${name}.`,
      highlights.join("\n"),
      "What’s your AI coding archetype?",
    ]
      .filter(Boolean)
      .join("\n\n"),
  );
  post.searchParams.set("url", `${PUBLIC_SITE}/`);

  async function exportImage(action: "download" | "backdrop" | "copy" | "share") {
    const element = card.current;
    if (!element || busy) return false;
    const copying = action === "copy" || action === "share";
    if (copying && (!navigator.clipboard?.write || !window.ClipboardItem)) {
      if (action === "copy")
        showToast("Image copying is unavailable in this browser. Download the PNG instead.");
      return false;
    }

    setBusy(true);
    showToast("Preparing image…", true);
    try {
      const image = import("../export/capture.js").then(({ captureCard }) =>
        captureCard(element, action === "backdrop"),
      );
      if (copying) {
        // Start the clipboard write in the click handler, while Safari allows it.
        await Promise.all([
          navigator.clipboard.write([new ClipboardItem({ "image/png": image })]),
          image,
        ]);
        showToast(action === "share" ? STICKER_COPIED : "Image copied.");
      } else {
        const url = URL.createObjectURL(await image);
        const link = document.createElement("a");
        link.href = url;
        link.download = formatExportFilename(model.year, model.archetype, orientation);
        document.body.append(link);
        link.click();
        link.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
        showToast("Download started.");
      }
      return true;
    } catch {
      showToast(
        copying
          ? "Couldn’t copy the image. Download the PNG instead."
          : "Couldn’t create the PNG. Try again.",
      );
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function shareOnX() {
    setDraftBlocked(false);
    const copied = await exportImage("share");
    setShareHelp(copied ? STICKER_COPIED : "Download the PNG and attach it to your X draft.");
    // Let the clipboard write finish while the preview still has focus.
    const draft = window.open("about:blank", "_blank");
    if (draft) {
      draft.opener = null;
      draft.location.replace(post.href);
    } else {
      setDraftBlocked(true);
    }
  }

  return (
    <div className="card-screen__actions">
      <div className="card-screen__buttons">
        <button
          className="card-screen__primary"
          type="button"
          disabled={busy}
          aria-describedby="sticker-share-help"
          onClick={() => void shareOnX()}
        >
          Share on X
        </button>
        <button
          className="card-screen__secondary"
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
        <p id="sticker-share-help">{shareHelp}</p>
        {draftBlocked && (
          <a
            href={post.href}
            target="_blank"
            rel="noreferrer"
            aria-describedby="sticker-share-help"
          >
            Open X draft
          </a>
        )}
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
