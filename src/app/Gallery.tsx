import { useState } from "react";
import { ARCHETYPE_IDS } from "../archetypes/types.js";
import { Card } from "../design/Card.js";
import { galleryCard } from "./gallery-data.js";
import "./gallery.css";

const SCALES = [1, 3] as const;
const CARDS = ARCHETYPE_IDS.map(galleryCard);

export function Gallery() {
  const [scale, setScale] = useState<(typeof SCALES)[number]>(1);

  return (
    <main className="card-gallery">
      <header className="card-gallery__header">
        <h1>Agent Wrapped card gallery</h1>
        <fieldset className="card-gallery__scales" aria-label="Preview scale">
          {SCALES.map((size) => (
            <button
              type="button"
              key={size}
              aria-pressed={scale === size}
              onClick={() => setScale(size)}
            >
              {size}×
            </button>
          ))}
        </fieldset>
      </header>
      <section className="card-gallery__cards" data-scale={scale} aria-label="Archetype previews">
        {CARDS.map((model) => (
          <Card key={model.archetype} model={model} />
        ))}
      </section>
    </main>
  );
}
