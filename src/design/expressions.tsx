import type { ReactNode } from "react";
import type { ArchetypeId } from "../archetypes/types.js";

/** The face and accessories are layered over the shared mascot body in its local coordinates. */
export const MASCOT_EXPRESSIONS: Record<ArchetypeId, (body: string) => ReactNode> = {
  "night-owl": (body) => (
    <>
      <path d="M72 0 L106 23 L78 40Z M188 0 L154 23 L182 40Z" fill={body} />
      <path
        d="M198 14 H215 V18 L206 26 H215 V30 H198 V26 L207 18 H198Z M216 0 H228 V3 L222 7 H228 V10 H216 V7 L222 3 H216Z"
        fill="#111"
      />
      <path d="M92 76 A14 14 0 0 0 120 76Z M144 76 A14 14 0 0 0 172 76Z" fill="#fff" />
      <path
        d="M90 76 A16 16 0 0 1 122 76Z M142 76 A16 16 0 0 1 174 76Z"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="108" cy="82" r="5" fill="#111" />
      <circle cx="156" cy="82" r="5" fill="#111" />
      <path
        d="M92 94 Q106 103 120 94 M144 94 Q158 103 172 94"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        opacity=".65"
      />
      <ellipse cx="132" cy="122" rx="11" ry="15" fill="#111" />
      <ellipse cx="132" cy="130" rx="6" ry="6" fill="#ff7aa8" />
    </>
  ),
  speedrunner: () => (
    <>
      <path
        d="M74 36 H186 V52 H74Z M186 40 L230 30 L218 60 L197 66Z M198 56 L248 60 L197 66Z"
        fill="#e63b2e"
      />
      <path
        d="M-30 70 H20 M-40 104 H10 M-24 138 H24"
        fill="none"
        stroke="#111"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <circle cx="106" cy="82" r="15" fill="#fff" />
      <circle cx="158" cy="82" r="15" fill="#fff" />
      <circle cx="106" cy="82" r="4.5" fill="#111" />
      <circle cx="158" cy="82" r="4.5" fill="#111" />
      <path
        d="M96 62 L120 68 M144 68 L168 62"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M100 104 H164 Q132 144 100 104Z" fill="#111" />
      <path d="M110 106 H154 V114 H110Z" fill="#fff" />
    </>
  ),
  skeptic: (body) => (
    <>
      <circle cx="106" cy="80" r="12" fill="#fff" />
      <circle cx="110" cy="81" r="5" fill="#111" />
      <circle cx="158" cy="82" r="20" fill="none" stroke="#111" strokeWidth="3" />
      <circle cx="158" cy="82" r="12" fill="#fff" />
      <circle cx="162" cy="83" r="5" fill="#111" />
      <path
        d="M90 56 Q106 42 124 54 M142 64 H176 M112 116 H152"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
      />
      <path d="M171 96 Q187 122 182 143" fill="none" stroke="#111" strokeWidth="2" />
      <g fill={body} stroke="#111" strokeWidth="3">
        <ellipse cx="108" cy="162" rx="48" ry="16" transform="rotate(14 108 162)" />
        <ellipse cx="156" cy="162" rx="48" ry="16" transform="rotate(-14 156 162)" />
      </g>
    </>
  ),
  architect: () => (
    <>
      <g fill="#ffd23f" stroke="#111" strokeWidth="3" strokeLinejoin="round">
        <path d="M74 50 Q132 -12 186 50Z" />
        <rect x="64" y="50" width="134" height="12" rx="6" />
      </g>
      <g fill="none" stroke="#111" strokeWidth="3">
        <circle cx="104" cy="88" r="16" />
        <circle cx="160" cy="88" r="16" />
        <path d="M120 88 H144" />
      </g>
      <circle cx="104" cy="90" r="4" fill="#111" />
      <circle cx="160" cy="90" r="4" fill="#111" />
      <circle cx="86" cy="116" r="8" fill="#fff" opacity=".4" />
      <circle cx="178" cy="116" r="8" fill="#fff" opacity=".4" />
      <path
        d="M108 120 Q132 142 156 120"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </>
  ),
  surgeon: () => (
    <>
      <path
        d="M92 80 q14 -10 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M144 80 q14 -10 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M90 62 H122"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M142 62 H174"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M74 40 H186"
        fill="none"
        stroke="#111"
        strokeWidth="6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="132" cy="30" r="15" fill="#cfd8dc" stroke="#111" strokeWidth="3" />
      <circle cx="132" cy="30" r="5" fill="#111" />
      <path
        d="M86 98 H178 V142 Q132 170 86 142Z"
        fill="#e8fbff"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M96 112 H168 M96 124 H168"
        fill="none"
        stroke="#111"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M74 104 L86 108 M190 104 L178 108"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  delegator: (body) => (
    <>
      <ellipse
        cx="62"
        cy="54"
        rx="13"
        ry="40"
        transform="rotate(-28 62 54)"
        fill={body}
        stroke="#111"
        strokeWidth="3"
      />
      <ellipse
        cx="202"
        cy="54"
        rx="13"
        ry="40"
        transform="rotate(28 202 54)"
        fill={body}
        stroke="#111"
        strokeWidth="3"
      />
      <rect x="86" y="64" width="40" height="26" rx="9" fill="#111" />
      <rect x="138" y="64" width="40" height="26" rx="9" fill="#111" />
      <path
        d="M126 74 H138"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M110 118 Q136 132 160 108"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <rect
        x="192"
        y="150"
        width="30"
        height="34"
        rx="6"
        fill="#fff"
        stroke="#111"
        strokeWidth="3"
      />
      <path
        d="M222 158 q14 4 0 18"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M200 140 q-6 -8 0 -14 M212 140 q-6 -8 0 -14"
        fill="none"
        stroke="#111"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  streaker: () => (
    <>
      <path
        d="M104 20 Q90 -14 124 -30 Q122 -6 138 0 Q144 -18 160 -26 Q178 12 156 20Z"
        fill="#ffc233"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <path d="M122 18 Q116 2 132 -8 Q134 4 144 8 Q148 14 142 18Z" fill="#ff8a3d" />
      <circle cx="106" cy="78" r="13" fill="#fff" />
      <circle cx="106" cy="78" r="5" fill="#111" />
      <circle cx="158" cy="78" r="13" fill="#fff" />
      <circle cx="158" cy="78" r="5" fill="#111" />
      <path
        d="M92 58 L120 66"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M172 58 L144 66"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M102 100 Q132 140 162 100Z"
        fill="#111"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M110 102 H154 V110 H110Z" fill="#fff" />
      <path d="M184 56 q8 14 0 20 q-8 -6 0 -20Z" fill="#7fd4ff" stroke="#111" strokeWidth="2" />
    </>
  ),
  diplomat: () => (
    <>
      <path
        d="M92 82 q14 -18 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M144 82 q14 -18 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="88" cy="106" r="9" fill="#fff" opacity=".4" />
      <circle cx="176" cy="106" r="9" fill="#fff" opacity=".4" />
      <path
        d="M108 108 Q132 132 156 108"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M132 176 L100 158 V194 Z M132 176 L164 158 V194 Z"
        fill="#ff5b8a"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="132" cy="176" r="6" fill="#ff5b8a" stroke="#111" strokeWidth="3" />
      <path
        transform="translate(206,34) scale(1.2)"
        d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z"
        fill="#ffd23f"
        stroke="#111"
        strokeWidth="1.5"
      />
      <path
        transform="translate(58,16) scale(1)"
        d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z"
        fill="#ffd23f"
        stroke="#111"
        strokeWidth="1.5"
      />
      <path
        transform="translate(226,72) scale(0.7)"
        d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z"
        fill="#ffd23f"
        stroke="#111"
        strokeWidth="1.5"
      />
    </>
  ),
  detective: () => (
    <>
      <path
        d="M72 54 Q132 -14 190 54Z"
        fill="#c9a57a"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="132" cy="10" r="5" fill="#8a5a3c" stroke="#111" strokeWidth="3" />
      <path
        d="M62 54 H200"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="106" cy="80" r="11" fill="#fff" />
      <circle cx="106" cy="80" r="4" fill="#111" />
      <circle cx="158" cy="80" r="15" fill="#fff" />
      <circle cx="158" cy="80" r="5" fill="#111" />
      <path
        d="M90 60 Q106 46 122 58"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M142 66 H176"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="132" cy="118" rx="8" ry="10" fill="#111" />
      <circle
        cx="216"
        cy="150"
        r="24"
        fill="#cfeaff"
        fillOpacity=".6"
        stroke="#111"
        strokeWidth="5"
      />
      <path
        d="M234 168 L254 194"
        fill="none"
        stroke="#111"
        strokeWidth="7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  ),
  refactorer: () => (
    <>
      <circle cx="106" cy="78" r="12" fill="#fff" />
      <circle cx="106" cy="80" r="4" fill="#111" />
      <circle cx="158" cy="78" r="12" fill="#fff" />
      <circle cx="158" cy="80" r="4" fill="#111" />
      <path
        d="M92 62 q14 -8 28 0 M144 62 q14 -8 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M108 108 Q132 126 156 108"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M236 20 V186" stroke="#d9a066" strokeWidth="7" strokeLinecap="round" />
      <path
        d="M214 186 H258 L266 216 H206Z"
        fill="#e8c27a"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="190" cy="212" r="6" fill="#fff" opacity=".7" />
      <circle cx="176" cy="200" r="4" fill="#fff" opacity=".7" />
    </>
  ),
  "vibe-coder": () => (
    <>
      <path
        d="M92 78 q14 10 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M144 78 q14 10 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M92 62 q14 -10 28 0 M144 62 q14 -10 28 0"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="88" cy="106" r="9" fill="#fff" opacity=".4" />
      <circle cx="176" cy="106" r="9" fill="#fff" opacity=".4" />
      <path
        d="M108 104 Q132 130 156 104"
        fill="none"
        stroke="#111"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M72 72 Q132 -30 188 72"
        fill="none"
        stroke="#24124d"
        strokeWidth="9"
        strokeLinecap="round"
      />
      <rect x="58" y="64" width="24" height="44" rx="10" fill="#24124d" />
      <rect x="180" y="64" width="24" height="44" rx="10" fill="#24124d" />
      <path
        transform="translate(214,30) scale(1.1)"
        d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z"
        fill="#ffd23f"
        stroke="#111"
        strokeWidth="1.5"
      />
      <path
        transform="translate(48,28) scale(0.8)"
        d="M0 -10 L3 -3 L10 0 L3 3 L0 10 L-3 3 L-10 0 L-3 -3Z"
        fill="#ffd23f"
        stroke="#111"
        strokeWidth="1.5"
      />
    </>
  ),
  "yak-shaver": () => (
    <>
      <circle cx="106" cy="78" r="13" fill="#fff" />
      <path
        d="M106 78 m0 0 a3 3 0 1 1 3 3 a7 7 0 1 1 -7 -7 a11 11 0 1 1 11 11"
        fill="none"
        stroke="#111"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="158" cy="78" r="13" fill="#fff" />
      <path
        d="M158 78 m0 0 a3 3 0 1 1 3 3 a7 7 0 1 1 -7 -7 a11 11 0 1 1 11 11"
        fill="none"
        stroke="#111"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="132" cy="116" rx="8" ry="10" fill="#111" />
      <rect x="74" y="34" width="112" height="10" fill="#333" />
      <circle cx="106" cy="36" r="13" fill="#bfe6ff" stroke="#111" strokeWidth="3" />
      <circle cx="158" cy="36" r="13" fill="#bfe6ff" stroke="#111" strokeWidth="3" />
      <path
        d="M119 36 H145"
        fill="none"
        stroke="#111"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <ellipse cx="226" cy="6" rx="30" ry="18" fill="#fff" stroke="#111" strokeWidth="3" />
      <path
        d="M206 20 L196 36 L218 24Z"
        fill="#fff"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <text x="226" y="13" textAnchor="middle" fontFamily="Bowlby One" fontSize="18" fill="#111">
        ...?
      </text>
    </>
  ),
  hatchling: () => (
    <>
      <path
        d="M66 60 L82 44 L98 60 L114 42 L132 60 L150 42 L166 60 L182 44 L198 60 Q198 18 132 14 Q66 18 66 60Z"
        fill="#fff"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      <circle cx="106" cy="84" r="15" fill="#fff" />
      <circle cx="106" cy="84" r="8" fill="#111" />
      <circle cx="158" cy="84" r="15" fill="#fff" />
      <circle cx="158" cy="84" r="8" fill="#111" />
      <circle cx="88" cy="106" r="9" fill="#fff" opacity=".4" />
      <circle cx="176" cy="106" r="9" fill="#fff" opacity=".4" />
      <path
        d="M120 106 L144 106 L132 124Z"
        fill="#ff9a2e"
        stroke="#111"
        strokeWidth="3"
        strokeLinejoin="round"
      />
    </>
  ),
};
