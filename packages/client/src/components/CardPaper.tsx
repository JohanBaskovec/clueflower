import { memo, useId } from "react";

/**
 * A well-used playing card, drawn in SVG on top of a card's colour. Kept
 * subtle, like a real deck: a soft sheen on the coated paper, faint uneven
 * yellowing, edges a little darker where fingers held them, a few tiny nicks
 * and worn corners where the paper core shows, and sometimes a faint smudge.
 * Every card gets its own look from a seed (its word), with small
 * differences only, and keeps it all game. Colours come from CSS variables
 * (--paper-age, --paper-dirt, --paper-wear) so dark cards wear differently;
 * sizes in pixels are multiplied by --paper-scale for small cards.
 */

type Edge = "top" | "bottom" | "left" | "right";
type Corner = "tl" | "tr" | "bl" | "br";

export interface PaperLook {
  seed: number;
  /** Yellowing strength and the size of its blotches. */
  age: number;
  ageFrequency: number;
  /** Darkening along the edges. */
  dirt: number;
  nicks: { edge: Edge; at: number; length: number; depth: number; opacity: number }[];
  corners: { corner: Corner; size: number; opacity: number }[];
  smudge: { corner: Corner; opacity: number } | null;
  /** A slight tilt, in degrees, as if the card was dropped on the table. */
  tilt: number;
}

/** FNV-1a: a stable 32-bit number from a string. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** mulberry32: a small seeded generator, so a card's look is the same on every render and device. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const EDGES: Edge[] = ["top", "bottom", "left", "right"];
const CORNERS: Corner[] = ["tl", "tr", "bl", "br"];

export function paperLook(key: string): PaperLook {
  const random = seeded(hash(key));
  const between = (min: number, max: number) => min + (max - min) * random();
  const pick = <T,>(items: readonly T[]) => items[Math.floor(random() * items.length)] as T;
  const nickCount = Math.floor(between(0, 3.5));
  return {
    seed: Math.floor(random() * 10_000),
    age: between(0.22, 0.35),
    ageFrequency: between(0.008, 0.012),
    dirt: between(0.35, 0.5),
    nicks: Array.from({ length: nickCount }, () => ({
      edge: pick(EDGES),
      at: between(12, 88),
      length: between(2, 5),
      depth: between(0.6, 1.2),
      opacity: between(0.45, 0.75),
    })),
    corners: CORNERS.filter(() => random() < 0.45).map((corner) => ({
      corner,
      size: between(1.6, 2.8),
      opacity: between(0.3, 0.55),
    })),
    smudge: random() < 0.35 ? { corner: pick(CORNERS), opacity: between(0.6, 1) } : null,
    tilt: between(-0.3, 0.3),
  };
}

/** A size in pixels, scaled with the card (CSS, so it can use --paper-scale). */
const px = (n: number) => `calc(${n.toFixed(2)}px * var(--paper-scale, 1))`;

/** Where a corner is, as an SVG position, and which way is inwards. */
const CORNER_AT: Record<Corner, { x: string; y: string; dx: number; dy: number }> = {
  tl: { x: "0%", y: "0%", dx: 1, dy: 1 },
  tr: { x: "100%", y: "0%", dx: -1, dy: 1 },
  bl: { x: "0%", y: "100%", dx: 1, dy: -1 },
  br: { x: "100%", y: "100%", dx: -1, dy: -1 },
};

/** A point on an edge, as an SVG position, and which way the edge runs. */
function edgeAt(edge: Edge, at: number): { x: string; y: string; along: "x" | "y" } {
  if (edge === "top") return { x: `${at.toFixed(1)}%`, y: "0%", along: "x" };
  if (edge === "bottom") return { x: `${at.toFixed(1)}%`, y: "100%", along: "x" };
  if (edge === "left") return { x: "0%", y: `${at.toFixed(1)}%`, along: "y" };
  return { x: "100%", y: `${at.toFixed(1)}%`, along: "y" };
}

/** Card corners are rounded: wear sits on the curve, a little in from the box corner. */
const CURVE_INSET = 3;

const alphaFrom = (gain: number, cut: number) => `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${gain} 0 0 0 ${-cut}`;

export const CardPaper = memo(function CardPaper({ look }: { look: PaperLook }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ref = (name: string) => `url(#${id}-${name})`;
  return (
    <svg className="card-paper" aria-hidden="true" focusable="false">
      <defs>
        {/* Coated paper catches the light: brighter top left, a touch darker bottom right. */}
        <linearGradient id={`${id}-sheen`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0.1" />
          <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.04" />
        </linearGradient>
        {/* Yellowing: smooth, large and faint, never speckled. */}
        <filter id={`${id}-age`} x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency={look.ageFrequency} numOctaves={2} seed={look.seed} result="noise" />
          <feColorMatrix in="noise" type="matrix" values={alphaFrom(0.9, 0.3)} result="mask" />
          <feFlood style={{ floodColor: "var(--paper-age)" }} />
          <feComposite in2="mask" operator="in" />
        </filter>
        {/* Edge grime: a soft band, stronger in some stretches than others. */}
        <filter id={`${id}-dirt`} x="-5%" y="-5%" width="110%" height="110%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="1.6" result="soft" />
          <feTurbulence type="fractalNoise" baseFrequency="0.025" numOctaves={2} seed={look.seed + 1} result="noise" />
          <feColorMatrix in="noise" type="matrix" values={alphaFrom(1.8, 0.45)} result="mask" />
          <feComposite in="soft" in2="mask" operator="in" />
        </filter>
        {/* Worn spots: fuzzy, never crisp. */}
        <filter id={`${id}-fuzz`} x="-50%" y="-50%" width="200%" height="200%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={1} seed={look.seed + 2} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="1.2" xChannelSelector="R" yChannelSelector="G" result="rough" />
          <feGaussianBlur in="rough" stdDeviation="0.45" />
        </filter>
        <radialGradient id={`${id}-smudge`}>
          <stop offset="0" style={{ stopColor: "var(--paper-dirt)" }} stopOpacity="0.07" />
          <stop offset="1" style={{ stopColor: "var(--paper-dirt)" }} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect
        width="100%"
        height="100%"
        filter={ref("age")}
        style={{ opacity: `calc(${look.age.toFixed(3)} * var(--paper-age-strength, 1))` }}
      />
      <rect
        width="100%"
        height="100%"
        rx="10"
        fill="none"
        filter={ref("dirt")}
        style={{
          stroke: "var(--paper-dirt)",
          strokeWidth: px(4),
          opacity: `calc(${look.dirt.toFixed(3)} * var(--paper-dirt-strength, 1))`,
        }}
      />
      {look.smudge && (
        <svg x={CORNER_AT[look.smudge.corner].x} y={CORNER_AT[look.smudge.corner].y} overflow="visible">
          <ellipse
            cx={CORNER_AT[look.smudge.corner].dx * 22}
            cy={CORNER_AT[look.smudge.corner].dy * 18}
            rx="26"
            ry="20"
            fill={ref("smudge")}
            opacity={look.smudge.opacity}
            style={{ rx: px(26), ry: px(20) }}
          />
        </svg>
      )}
      <g filter={ref("fuzz")} style={{ fill: "var(--paper-wear)" }}>
        {look.corners.map(({ corner, size, opacity }) => {
          const c = CORNER_AT[corner];
          return (
            <svg key={corner} x={c.x} y={c.y} overflow="visible">
              <circle
                cx={c.dx * CURVE_INSET}
                cy={c.dy * CURVE_INSET}
                r={size}
                opacity={opacity}
                style={{ cx: px(c.dx * CURVE_INSET), cy: px(c.dy * CURVE_INSET), r: px(size) }}
              />
            </svg>
          );
        })}
        {look.nicks.map((nick) => {
          const at = edgeAt(nick.edge, nick.at);
          const [rx, ry] = at.along === "x" ? [nick.length, nick.depth] : [nick.depth, nick.length];
          return (
            <svg key={`${nick.edge}${nick.at}`} x={at.x} y={at.y} overflow="visible">
              <ellipse cx="0" cy="0" rx={rx} ry={ry} opacity={nick.opacity} style={{ rx: px(rx), ry: px(ry) }} />
            </svg>
          );
        })}
      </g>
      <rect width="100%" height="100%" fill={ref("sheen")} />
    </svg>
  );
});
