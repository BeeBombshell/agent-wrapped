import { type ReactNode, useId } from "react";
import type { ArchetypeDesign } from "./archetypes.js";

export function Mascot({
  body,
  arc,
  name,
  size,
  renderExpression,
}: {
  body: ArchetypeDesign["body"];
  arc: boolean;
  name: string;
  /** Overrides the default artboard size. The mascot scales to fit. */
  size?: { width: number; height: number };
  renderExpression: (fill: string) => ReactNode;
}) {
  const gradientId = useId();
  const gradient = typeof body !== "string" ? body : undefined;
  const fill = typeof body === "string" ? body : `url(#${gradientId})`;

  return (
    <svg
      className="wrapped-card__mascot"
      viewBox={arc ? "0 0 280 240" : "0 0 280 216"}
      width={size?.width ?? 272}
      height={size?.height ?? (arc ? 236 : 210)}
      preserveAspectRatio="xMinYMin meet"
      role="img"
      aria-label={`${name} mascot`}
    >
      {gradient && (
        <defs>
          <linearGradient
            id={gradientId}
            gradientUnits="userSpaceOnUse"
            x1="0"
            y1="0"
            x2="260"
            y2="210"
          >
            <stop offset="0" stopColor={gradient[0]} />
            <stop offset="1" stopColor={gradient[1]} />
          </linearGradient>
        </defs>
      )}
      <g transform={`translate(40 ${arc ? 58 : 18}) scale(.82)`}>
        <g fill={fill}>
          <ellipse cx="38" cy="100" rx="40" ry="48" />
          <ellipse cx="222" cy="100" rx="40" ry="48" />
          <rect x="62" y="125" width="136" height="85" rx="14" />
          <rect x="74" y="18" width="112" height="170" rx="52" />
        </g>
        <path
          d="M110 168 L132 184 L154 168"
          fill="none"
          stroke="#111"
          strokeWidth="3"
          strokeLinecap="round"
        />
        {renderExpression(fill)}
      </g>
    </svg>
  );
}
