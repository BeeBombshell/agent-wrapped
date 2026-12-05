import { type CSSProperties, type Ref, useId, useLayoutEffect, useRef } from "react";
import type { CardModel } from "../archetypes/types.js";
import { PUBLIC_SITE_HOST } from "../public-site.js";
import { ARCHETYPE_DESIGNS, type ArchetypeDesign } from "./archetypes.js";
import { MASCOT_EXPRESSIONS } from "./expressions.js";
import { Mascot } from "./Mascot.js";
import {
  CARD_SHAPES,
  formatBorderRadius,
  horizontalShape,
  horizontalWordmarkOffset,
  innerRadii,
  wordmarkOffset,
} from "./shapes.js";
import {
  CARD_DIMENSIONS,
  type CardOrientation,
  COPY_LIMITS,
  GRID_OVERLAY,
  HORIZONTAL_LAYOUT,
  TYPOGRAPHY,
} from "./tokens.js";

function CardTagline({ design, pill }: { design: ArchetypeDesign; pill: boolean }) {
  const { arcPath, tagline } = design;
  const pathId = useId();

  if (pill) {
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
  orientation = "vertical",
  ref,
}: {
  model: CardModel;
  archetypeConfig?: ArchetypeDesign;
  orientation?: CardOrientation;
  ref?: Ref<HTMLElement>;
}) {
  const { archetype, handle, ingredients, stats, year } = model;
  const { arc, body, checker, dark, ink, name, nameSize, panel, wordmarkMargin } = archetypeConfig;
  const horizontal = orientation === "horizontal";
  const vertical = CARD_SHAPES[archetype];
  const shape = horizontal ? horizontalShape(vertical) : vertical;
  const pill = horizontal || !arc;
  const siteLift = TYPOGRAPHY.wordmarkDescenderAllowancePx - TYPOGRAPHY.siteLineHeightPx;
  const bottom = horizontal
    ? Math.max(
        horizontalWordmarkOffset(vertical) + siteLift,
        horizontalWordmarkOffset(vertical, TYPOGRAPHY.siteMinHalfWidthPx) + 3,
        HORIZONTAL_LAYOUT.footerBottom,
      )
    : Math.max(
        wordmarkOffset(vertical) + siteLift,
        CARD_DIMENSIONS.panelBottomPadding + wordmarkMargin - TYPOGRAPHY.siteLineHeightPx,
        wordmarkOffset(vertical, TYPOGRAPHY.siteMinHalfWidthPx) + 3,
      );
  const variables = {
    "--card-panel": panel,
    "--card-check-a": checker[0],
    "--card-check-b": checker[1],
    "--card-ink": ink,
    "--card-display": TYPOGRAPHY.displayFont,
    "--card-mono": TYPOGRAPHY.monoFont,
    "--card-grid": dark ? GRID_OVERLAY.darkPanel : GRID_OVERLAY.lightPanel,
    "--card-width": `${horizontal ? HORIZONTAL_LAYOUT.width : CARD_DIMENSIONS.width}px`,
    "--card-height": `${horizontal ? HORIZONTAL_LAYOUT.height : CARD_DIMENSIONS.height}px`,
    "--card-inset": `${CARD_DIMENSIONS.borderThickness}px`,
    "--card-check-size": `${CARD_DIMENSIONS.checkerTilePx}px`,
    "--card-grid-size": `${CARD_DIMENSIONS.gridTilePx}px`,
    "--card-panel-padding": CARD_DIMENSIONS.panelPadding,
    "--card-footer-bottom": `${bottom}px`,
    "--card-wordmark-size": `${TYPOGRAPHY.wordmarkSizePx}px`,
    "--card-site-line-height": `${TYPOGRAPHY.siteLineHeightPx}px`,
    ...(horizontal && {
      "--card-column-inset": `${HORIZONTAL_LAYOUT.columnInset}px`,
      "--card-column-width": `${HORIZONTAL_LAYOUT.columnWidth}px`,
    }),
    borderRadius: formatBorderRadius(shape.outer, shape.outerVertical),
  } as CSSProperties;

  const tagline = <CardTagline design={archetypeConfig} pill={pill} />;
  const mascot = (
    <Mascot
      name={name}
      body={body}
      arc={!pill}
      renderExpression={MASCOT_EXPRESSIONS[archetype]}
      {...(horizontal && {
        size: { width: HORIZONTAL_LAYOUT.mascotWidth, height: HORIZONTAL_LAYOUT.mascotHeight },
      })}
    />
  );
  const title = (
    <>
      <div className="wrapped-card__meta">
        <span>THE · EST {year}</span>
        {handle && (
          <span className="wrapped-card__handle">
            @{Array.from(handle).slice(0, COPY_LIMITS.handleMaxChars).join("")}
          </span>
        )}
      </div>
      <CardName name={name} size={nameSize} />
    </>
  );
  const facts = (
    <>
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
    </>
  );
  const footer = (
    <div className="wrapped-card__footer">
      <p className="wrapped-card__wordmark" data-card-wordmark>
        WRAPPED
      </p>
      <p className="wrapped-card__site" data-card-site>
        {PUBLIC_SITE_HOST}
      </p>
    </div>
  );

  return (
    <article
      ref={ref}
      className="wrapped-card"
      data-card
      data-archetype={archetype}
      data-tagline={pill ? "pill" : "arc"}
      data-orientation={orientation}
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
        {horizontal ? (
          <>
            <div className="wrapped-card__lead">
              {tagline}
              {mascot}
              {title}
            </div>
            <div className="wrapped-card__facts">
              {facts}
              {footer}
            </div>
          </>
        ) : (
          <>
            {tagline}
            {mascot}
            {title}
            {facts}
            {footer}
          </>
        )}
      </div>
    </article>
  );
}
