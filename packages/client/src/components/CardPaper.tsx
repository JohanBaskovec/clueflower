import { memo, useId } from "react";

/**
 * Old playing-card paper, drawn in SVG on top of a card's colour: grain,
 * uneven yellowing, grime near the edges, frayed edges and scuffed corners
 * where the bare card shows, sometimes a stain, and a thin printed frame.
 * Every card gets its own look from a seed (its word), so no two match but a
 * card keeps its look all game. Colours come from CSS variables
 * (--paper-grain, --paper-age, --paper-dirt, --paper-wear, --paper-frame),
 * so dark cards can wear differently from light ones. Sizes in pixels are
 * multiplied by --paper-scale, so small cards (on a phone) wear in proportion.
 */

export interface PaperLook {
  seed: number;
  grain: number;
  grainFrequency: number;
  age: number;
  ageFrequency: number;
  dirt: number;
  wear: number;
  edge: number;
  fray: number;
  frameInset: number;
  frame: number;
  scuffs: { cx: string; cy: string; r: number }[];
  stain: { cx: string; cy: string; rx: number; ry: number; width: number; opacity: number } | null;
  /** A slight tilt, in degrees, as if the card was dropped on the table. */
  tilt: number;
  /** A fold line across the card, from edge to edge. */
  crease: { x1: string; y1: string; x2: string; y2: string; opacity: number } | null;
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

const CORNERS = [
  ["0%", "0%"],
  ["100%", "0%"],
  ["0%", "100%"],
  ["100%", "100%"],
] as const;

export function paperLook(key: string): PaperLook {
  const random = seeded(hash(key));
  const between = (min: number, max: number) => min + (max - min) * random();
  const percent = (min: number, max: number) => `${between(min, max).toFixed(1)}%`;
  return {
    seed: Math.floor(random() * 10_000),
    grain: between(0.04, 0.06),
    grainFrequency: between(0.85, 0.95),
    age: between(0.15, 0.22),
    ageFrequency: between(0.008, 0.011),
    dirt: between(0.04, 0.06),
    wear: between(0.55, 0.7),
    edge: between(2.5, 3.2),
    fray: between(3, 3.8),
    frameInset: between(5, 5.6),
    frame: between(0.55, 0.65),
    scuffs: CORNERS.filter(() => random() < 0.35).map(([cx, cy]) => ({ cx, cy, r: between(5, 8) })),
    stain:
      random() < 0.1
        ? {
            cx: percent(15, 85),
            cy: percent(20, 80),
            rx: between(10, 22),
            ry: between(9, 20),
            width: between(1, 2.5),
            opacity: between(0.06, 0.1),
          }
        : null,
    tilt: between(-0.3, 0.3),
    crease:
      random() < 0.15
        ? random() < 0.5
          ? { x1: percent(10, 90), y1: "0%", x2: percent(10, 90), y2: "100%", opacity: between(0.35, 0.5) }
          : { x1: "0%", y1: percent(10, 90), x2: "100%", y2: percent(10, 90), opacity: between(0.35, 0.5) }
        : null,
  };
}

/** A size in pixels, scaled with the card (CSS, so it can use --paper-scale). */
const px = (n: number) => `calc(${n.toFixed(2)}px * var(--paper-scale, 1))`;

const lineOf = ({ x1, y1, x2, y2 }: NonNullable<PaperLook["crease"]>) => ({ x1, y1, x2, y2 });

const alphaFrom = (gain: number, cut: number) => `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${gain} 0 0 0 ${-cut}`;

export const CardPaper = memo(function CardPaper({ look }: { look: PaperLook }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ref = (name: string) => `url(#${id}-${name})`;
  return (
    <>
      <span className="card-frame" style={{ inset: px(look.frameInset), opacity: look.frame }} aria-hidden="true" />
      <svg className="card-paper" aria-hidden="true" focusable="false">
        <defs>
          {/* Fine grain: speckles from high-frequency noise. */}
          <filter id={`${id}-grain`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency={look.grainFrequency} numOctaves={2} seed={look.seed} result="noise" />
            <feColorMatrix in="noise" type="matrix" values={alphaFrom(2.2, 0.85)} result="mask" />
            <feFlood style={{ floodColor: "var(--paper-grain)" }} />
            <feComposite in2="mask" operator="in" />
          </filter>
          {/* Yellowing: large, soft blotches. */}
          <filter id={`${id}-age`} x="0" y="0" width="100%" height="100%">
            <feTurbulence type="fractalNoise" baseFrequency={look.ageFrequency} numOctaves={3} seed={look.seed + 1} result="noise" />
            <feColorMatrix in="noise" type="matrix" values={alphaFrom(1.3, 0.52)} result="mask" />
            <feFlood style={{ floodColor: "var(--paper-age)" }} />
            <feComposite in2="mask" operator="in" />
          </filter>
          {/* Wear: a ragged boundary, in long irregular stretches rather than dots. */}
          <filter id={`${id}-wear`} x="-5%" y="-5%" width="110%" height="110%">
            <feTurbulence type="fractalNoise" baseFrequency="0.18" numOctaves={3} seed={look.seed + 2} result="warp" />
            <feDisplacementMap in="SourceGraphic" in2="warp" scale={look.fray} xChannelSelector="R" yChannelSelector="G" result="frayed" />
            <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves={3} seed={look.seed + 3} result="patches" />
            <feColorMatrix in="patches" type="matrix" values={alphaFrom(2.6, 1.05)} result="mask" />
            <feComposite in="frayed" in2="mask" operator="in" result="worn" />
            <feGaussianBlur in="worn" stdDeviation="0.4" />
          </filter>
          {/* A stain ring: wobbly and soft, never a clean circle. */}
          <filter id={`${id}-stain`} x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves={2} seed={look.seed + 4} result="warp" />
            <feDisplacementMap in="SourceGraphic" in2="warp" scale="5" xChannelSelector="R" yChannelSelector="G" result="wobbly" />
            <feTurbulence type="fractalNoise" baseFrequency="0.08" numOctaves={2} seed={look.seed + 5} result="gaps" />
            <feColorMatrix in="gaps" type="matrix" values={alphaFrom(2.5, 0.8)} result="mask" />
            <feComposite in="wobbly" in2="mask" operator="in" result="ring" />
            <feGaussianBlur in="ring" stdDeviation="0.8" />
          </filter>
          <filter id={`${id}-soft`} x="-10%" y="-10%" width="120%" height="120%">
            <feGaussianBlur stdDeviation="2.5" />
          </filter>
        </defs>
        <rect
          width="100%"
          height="100%"
          filter={ref("age")}
          style={{ opacity: `calc(${look.age.toFixed(3)} * var(--paper-age-strength, 1))` }}
        />
        <rect width="100%" height="100%" filter={ref("grain")} opacity={look.grain} />
        {/* Grime gathers near the edges. */}
        <rect
          width="100%"
          height="100%"
          rx="10"
          fill="none"
          style={{ stroke: "var(--paper-dirt)", strokeWidth: px(12) }}
          opacity={look.dirt}
          filter={ref("soft")}
        />
        {look.stain && (
          <ellipse
            cx={look.stain.cx}
            cy={look.stain.cy}
            rx={look.stain.rx}
            ry={look.stain.ry}
            fill="none"
            strokeWidth={look.stain.width}
            style={{ stroke: "var(--paper-dirt)", rx: px(look.stain.rx), ry: px(look.stain.ry), strokeWidth: px(look.stain.width) }}
            opacity={look.stain.opacity}
            filter={ref("stain")}
          />
        )}
        {look.crease && (
          <g filter={ref("stain")} opacity={look.crease.opacity}>
            <line {...lineOf(look.crease)} strokeWidth="1.2" style={{ stroke: "var(--paper-wear)" }} opacity="0.7" />
            <line {...lineOf(look.crease)} strokeWidth="1" style={{ stroke: "var(--paper-dirt)" }} opacity="0.25" transform="translate(1.2 0.8)" />
          </g>
        )}
        {/* Worn edges and corners show the bare card. */}
        <g filter={ref("wear")} opacity={look.wear} style={{ fill: "var(--paper-wear)", stroke: "var(--paper-wear)" }}>
          <rect width="100%" height="100%" rx="10" fill="none" style={{ strokeWidth: px(look.edge * 2) }} />
          {look.scuffs.map((s) => (
            <circle key={`${s.cx}${s.cy}`} cx={s.cx} cy={s.cy} r={s.r} stroke="none" style={{ r: px(s.r) }} />
          ))}
        </g>
      </svg>
    </>
  );
});
