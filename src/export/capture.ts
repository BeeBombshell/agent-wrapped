import cardCss from "../design/card.css?raw";
import fontsCss from "../design/fonts.css?raw";
import { exportSpec } from "./index.js";
import { stripPngMetadata } from "./png.js";

const fontUrls = import.meta.glob<string>("../design/fonts/*.woff2", {
  eager: true,
  import: "default",
  query: "?inline",
});

const embeddedFonts = fontsCss.replaceAll(/url\("(\.\/fonts\/[^"\n]+)"\)/g, (_, path: string) => {
  const url = fontUrls[`../design/${path.slice(2)}`];
  if (!url?.startsWith("data:")) throw new Error(`Could not embed ${path}`);
  return `url("${url}")`;
});

const EXPORT_BACKDROP = "#f2efe9";

export async function captureCard(card: HTMLElement, withBackdrop = false): Promise<Blob> {
  await document.fonts.ready;

  const { cssWidth, pixelWidth, pixelHeight, scale } = exportSpec(
    card.dataset.orientation === "horizontal" ? "horizontal" : "vertical",
  );
  const wrapper = document.createElementNS("http://www.w3.org/1999/xhtml", "div");
  // WebKit does not scale HTML in an SVG image through the SVG viewBox.
  wrapper.style.cssText = `width: ${cssWidth}px; transform: scale(${scale}); transform-origin: top left;`;
  const style = document.createElement("style");
  style.textContent = `${embeddedFonts}\n${cardCss}\n.wrapped-card { overflow: hidden; }`;
  wrapper.append(style, card.cloneNode(true));

  // A CLI handle can contain control characters that are invalid in SVG's XML.
  const content = new XMLSerializer()
    .serializeToString(wrapper)
    .replaceAll(/[\p{Cc}\p{Cs}\uFFFE\uFFFF]/gu, (character) =>
      "\t\n\r".includes(character) ? character : "\uFFFD",
    );
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${pixelWidth}" height="${pixelHeight}">
    <foreignObject width="${pixelWidth}" height="${pixelHeight}">${content}</foreignObject>
  </svg>`;
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await image.decode();

  const canvas = document.createElement("canvas");
  canvas.width = pixelWidth;
  canvas.height = pixelHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas is unavailable");
  if (withBackdrop) {
    context.fillStyle = EXPORT_BACKDROP;
    context.fillRect(0, 0, canvas.width, canvas.height);
  }
  context.drawImage(image, 0, 0);

  const png = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode PNG"));
    }, "image/png");
  });
  return stripPngMetadata(png);
}
