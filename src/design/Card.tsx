import { type CSSProperties, type Ref, useId, useLayoutEffect, useRef } from "react";
import type { CardModel } from "../archetypes/types.js";
import { PUBLIC_SITE_HOST } from "../public-site.js";
import { ARCHETYPE_DESIGNS, type ArchetypeDesign } from "./archetypes.js";
import { MASCOT_EXPRESSIONS } from "./expressions.js";
import { Mascot } from "./Mascot.js";
import { CARD_SHAPES, formatBorderRadius, innerRadii, wordmarkOffset } from "./shapes.js";
import { CARD_DIMENSIONS, COPY_LIMITS, GRID_OVERLAY, TYPOGRAPHY } from "./tokens.js";

function CardTagline({
  arc,
  arcPath,
  tagline,
}: Pick<ArchetypeDesign, "arc" | "arcPath" | "tagline">) {
  const pathId = useId();

  if (!arc) {
    return <p className="wrapped-card__pill">{tagline}</p>;
  }

  return (
    <svg
      className="wrapped-card__arc"
      viewBox="0 0 280 144"
      width="272"
      height="140"
      preserveAspectRatio="xMinYMin meet"
      role="img"
      aria-label={tagline}
    >
      <defs>
        <path id={pathId} d={arcPath ?? "M14.4 139.5 A126.6 126.6 0 0 1 265.6 139.5"} />
      </defs>
      <text textAnchor="middle">
        <textPath href={`#${pathId}`} startOffset="50%">
          {tagline}
        </textPath>
      </text>
    </svg>
  );
}

function CardName({ name, size }: { name: string; size: number }) {
  const element = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    const heading = element.current;
    const text = heading?.querySelector("span");
    if (!heading || !text) return;

    const fitName = () => {
      heading.style.fontSize = `${size}px`;
      const available = heading.clientWidth;
      const required = text.offsetWidth;

      if (required > available) {
        heading.style.fontSize = `${Math.max(size * 0.85, size * (available / required))}px`;
      }
    };

    fitName();
    const observer = new ResizeObserver(fitName);
    observer.observe(heading);
    observer.observe(text);
    document.fonts.addEventListener("loadingdone", fitName);
    return () => {
      observer.disconnect();
      document.fonts.removeEventListener("loadingdone", fitName);
    };
  }, [size]);

  return (
    <h2 ref={element} className="wrapped-card__name" data-card-name style={{ fontSize: size }}>
      <span>{name}</span>
    </h2>
  );
}

export function Card({
  model,
  archetypeConfig = ARCHETYPE_DESIGNS[model.archetype],
  ref,
}: {
  model: CardModel;
  archetypeConfig?: ArchetypeDesign;
  ref?: Ref<HTMLElement>;
}) {
  const { archetype, handle, ingredients, stats, year } = model;
  const { arc, arcPath, body, checker, dark, ink, name, nameSize, panel, tagline, wordmarkMargin } =
    archetypeConfig;
  const shape = CARD_SHAPES[archetype];
  const bottom = Math.max(
    wordmarkOffset(shape) + TYPOGRAPHY.wordmarkDescenderAllowancePx - TYPOGRAPHY.siteLineHeightPx,
    CARD_DIMENSIONS.panelBottomPadding + wordmarkMargin - TYPOGRAPHY.siteLineHeightPx,
    wordmarkOffset(shape, TYPOGRAPHY.siteMinHalfWidthPx) + 3,
  );
  const variables = {
    "--card-panel": panel,
    "--card-check-a": checker[0],
    "--card-check-b": checker[1],
    "--card-ink": ink,
    "--card-display": TYPOGRAPHY.displayFont,
    "--card-mono": TYPOGRAPHY.monoFont,
    "--card-grid": dark ? GRID_OVERLAY.darkPanel : GRID_OVERLAY.lightPanel,
    "--card-width": `${CARD_DIMENSIONS.width}px`,
    "--card-height": `${CARD_DIMENSIONS.height}px`,
    "--card-inset": `${CARD_DIMENSIONS.borderThickness}px`,
    "--card-check-size": `${CARD_DIMENSIONS.checkerTilePx}px`,
    "--card-grid-size": `${CARD_DIMENSIONS.gridTilePx}px`,
    "--card-panel-padding": CARD_DIMENSIONS.panelPadding,
    "--card-footer-bottom": `${bottom}px`,
    "--card-wordmark-size": `${TYPOGRAPHY.wordmarkSizePx}px`,
    "--card-site-line-height": `${TYPOGRAPHY.siteLineHeightPx}px`,
    borderRadius: formatBorderRadius(shape.outer, shape.outerVertical),
  } as CSSProperties;

  return (
    <article
      ref={ref}
      className="wrapped-card"
      data-card
      data-archetype={archetype}
      data-tagline={arc ? "arc" : "pill"}
      style={variables}
    >
      <div
        className="wrapped-card__panel"
        data-card-panel
        style={{
          borderRadius: formatBorderRadius(
            innerRadii(shape.outer),
            shape.outerVertical && innerRadii(shape.outerVertical),
          ),
        }}
      >
        <CardTagline arc={arc} arcPath={arcPath} tagline={tagline} />
        <Mascot
          name={name}
          body={body}
          arc={arc ?? false}
          renderExpression={MASCOT_EXPRESSIONS[archetype]}
        />
        <div className="wrapped-card__meta">
          <span>THE · EST {year}</span>
          {handle && (
            <span className="wrapped-card__handle">
              @{Array.from(handle).slice(0, COPY_LIMITS.handleMaxChars).join("")}
            </span>
          )}
        </div>
        <CardName name={name} size={nameSize} />
        <dl className="wrapped-card__stats">
          {stats.map(({ label, value }) => (
            <div className="wrapped-card__stat" key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p className="wrapped-card__ingredients">
          <strong>INGREDIENTS:</strong> {ingredients}
        </p>
        <div className="wrapped-card__footer">
          <p className="wrapped-card__wordmark" data-card-wordmark>
            WRAPPED
          </p>
          <p className="wrapped-card__site" data-card-site>
            {PUBLIC_SITE_HOST}
          </p>
        </div>
      </div>
    </article>
  );
}
