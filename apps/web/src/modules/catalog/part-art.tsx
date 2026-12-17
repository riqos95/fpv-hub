import type { ReactNode } from "react";

/**
 * Własne, uproszczone ilustracje typów części (rysowane w SVG, bez zdjęć producentów).
 * Kolor: currentColor (kontur) + --color-accent (akcenty). Siatka 160×120.
 */

const S = { fill: "none", stroke: "currentColor", strokeWidth: 3, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const A = "var(--color-accent)";

function Frame() {
  return (
    <>
      <g {...S}>
        <path d="M58 46 32 22M102 46l26-24M58 74 32 98M102 74l26 24" strokeWidth={7} />
        <rect x="56" y="40" width="48" height="40" rx="8" />
      </g>
      {[
        [32, 22],
        [128, 22],
        [32, 98],
        [128, 98],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="13" fill="none" stroke={A} strokeWidth={3} strokeDasharray="4 4" />
          <circle cx={x} cy={y} r="5" fill={A} />
        </g>
      ))}
      <rect x="68" y="50" width="24" height="20" rx="3" fill={A} opacity={0.35} />
    </>
  );
}

function Motor() {
  return (
    <>
      <g {...S}>
        <path d="M80 14v14" strokeWidth={4} />
        <rect x="46" y="28" width="68" height="50" rx="10" />
        <path d="M46 46h68M46 60h68" />
        <path d="M54 78h52l-6 14H60z" />
        <path d="M68 92v14M80 92v14M92 92v14" strokeWidth={2.5} />
      </g>
      <rect x="46" y="28" width="68" height="18" rx="9" fill={A} opacity={0.4} />
      <path d="M58 52h8M74 52h8M90 52h8" stroke={A} strokeWidth={3} strokeLinecap="round" />
    </>
  );
}

function Board({ children, chip = true }: { children?: ReactNode; chip?: boolean }) {
  return (
    <>
      <g {...S}>
        <rect x="34" y="14" width="92" height="92" rx="10" />
      </g>
      {[
        [44, 24],
        [116, 24],
        [44, 96],
        [116, 96],
      ].map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="4.5" fill="none" stroke="currentColor" strokeWidth={2.5} />
      ))}
      {chip && <rect x="64" y="44" width="32" height="32" rx="4" fill={A} opacity={0.45} stroke={A} strokeWidth={2.5} />}
      {children}
    </>
  );
}

function FlightController() {
  return (
    <Board>
      <path d="M64 52h-8M64 60h-8M64 68h-8M96 52h8M96 60h8M96 68h8M72 44v-8M80 44v-8M88 44v-8M72 76v8M80 76v8M88 76v8" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
    </Board>
  );
}

function Esc() {
  return (
    <Board chip={false}>
      {[
        [50, 34],
        [86, 34],
        [50, 70],
        [86, 70],
      ].map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <rect x={x} y={y} width="24" height="16" rx="2" fill={A} opacity={0.45} stroke={A} strokeWidth={2} />
        </g>
      ))}
      <path d="M58 60h44" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeDasharray="2 6" />
    </Board>
  );
}

function Prop() {
  const blade = "M80 60C74 44 72 24 80 10c8 14 6 34 0 50Z";
  return (
    <>
      {[0, 120, 240].map((r) => (
        <path key={r} d={blade} transform={`rotate(${r} 80 60)`} fill={A} opacity={0.35} stroke="currentColor" strokeWidth={3} strokeLinejoin="round" />
      ))}
      <circle cx="80" cy="60" r="10" fill="none" stroke="currentColor" strokeWidth={3} />
      <circle cx="80" cy="60" r="3.5" fill="currentColor" />
    </>
  );
}

function Camera() {
  return (
    <>
      <g {...S}>
        <rect x="40" y="26" width="80" height="68" rx="10" />
        <path d="M40 46H30v28h10M120 46h10v28h-10" />
      </g>
      <circle cx="80" cy="60" r="22" fill="none" stroke="currentColor" strokeWidth={3} />
      <circle cx="80" cy="60" r="14" fill={A} opacity={0.45} stroke={A} strokeWidth={2.5} />
      <circle cx="75" cy="55" r="4" fill="currentColor" opacity={0.6} />
    </>
  );
}

function Vtx() {
  return (
    <>
      <g {...S}>
        <rect x="30" y="50" width="62" height="50" rx="7" />
        <path d="M92 64h14M106 58v12" />
        <path d="M106 64h8l12-40" strokeWidth={4} />
      </g>
      <rect x="42" y="62" width="22" height="16" rx="2" fill={A} opacity={0.45} stroke={A} strokeWidth={2} />
      <path d="M118 16a14 14 0 0 1 14 10M122 8a24 24 0 0 1 20 16" stroke={A} strokeWidth={3} fill="none" strokeLinecap="round" />
    </>
  );
}

function Receiver() {
  return (
    <>
      <g {...S}>
        <rect x="58" y="62" width="44" height="30" rx="5" />
        <path d="M70 62V50L40 26M90 62V50l30-24" />
      </g>
      <rect x="66" y="70" width="14" height="12" rx="2" fill={A} opacity={0.45} stroke={A} strokeWidth={2} />
      <path d="M40 26 30 18M120 26l10-8" stroke={A} strokeWidth={4} strokeLinecap="round" />
      <path d="M64 92v10M80 92v10M96 92v10" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" />
    </>
  );
}

function Antenna() {
  return (
    <>
      <g {...S}>
        <path d="M80 50v44" strokeWidth={4} />
        <rect x="70" y="94" width="20" height="16" rx="3" />
      </g>
      <circle cx="80" cy="32" r="20" fill={A} opacity={0.3} stroke={A} strokeWidth={3} />
      <path d="M80 32c-8-10-8-16 0-18 8 2 8 8 0 18ZM80 32c10-6 16-4 16 2-2 8-8 6-16-2ZM80 32c-10-6-16-4-16 2 2 8 8 6 16-2Z" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinejoin="round" />
    </>
  );
}

function Gps() {
  return (
    <>
      <g {...S}>
        <rect x="36" y="20" width="80" height="80" rx="12" />
      </g>
      <rect x="54" y="38" width="44" height="44" rx="5" fill={A} opacity={0.4} stroke={A} strokeWidth={2.5} />
      <circle cx="76" cy="60" r="5" fill="currentColor" />
      <path d="M128 30v24M122 38l6-8 6 8" stroke="currentColor" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
}

function Battery() {
  return (
    <>
      <g {...S}>
        <rect x="20" y="34" width="104" height="56" rx="8" />
        <path d="M124 50c14 0 14-16 22-16M124 74c16 0 16 16 22 16" strokeWidth={2.5} />
      </g>
      <rect x="20" y="52" width="104" height="20" fill={A} opacity={0.4} />
      <path d="M44 34v56M100 34v56" stroke="currentColor" strokeWidth={2} strokeDasharray="3 5" opacity={0.6} />
      <rect x="140" y="26" width="12" height="16" rx="2" fill={A} />
      <rect x="140" y="82" width="12" height="16" rx="2" fill={A} />
    </>
  );
}

function Goggles() {
  return (
    <>
      <g {...S}>
        <path d="M24 44c0-10 8-16 18-16h76c10 0 18 6 18 16v26c0 12-8 20-20 20h-18c-8 0-10-10-18-10s-10 10-18 10H44c-12 0-20-8-20-20Z" />
        <path d="M24 56H12M136 56h12" strokeWidth={5} />
      </g>
      <ellipse cx="56" cy="60" rx="16" ry="14" fill={A} opacity={0.4} stroke={A} strokeWidth={2.5} />
      <ellipse cx="104" cy="60" rx="16" ry="14" fill={A} opacity={0.4} stroke={A} strokeWidth={2.5} />
    </>
  );
}

function Radio() {
  return (
    <>
      <g {...S}>
        <path d="M30 46c0-8 6-14 14-14h72c8 0 14 6 14 14v38c0 10-8 18-18 18H48c-10 0-18-8-18-18Z" />
        <path d="M114 32 124 10" strokeWidth={4} />
        <path d="M50 32v-8M110 32v-8" />
      </g>
      <circle cx="56" cy="66" r="14" fill={A} opacity={0.35} stroke={A} strokeWidth={2.5} />
      <circle cx="104" cy="66" r="14" fill={A} opacity={0.35} stroke={A} strokeWidth={2.5} />
      <circle cx="56" cy="66" r="4" fill="currentColor" />
      <circle cx="104" cy="66" r="4" fill="currentColor" />
      <rect x="72" y="42" width="16" height="10" rx="2" fill="currentColor" opacity={0.5} />
    </>
  );
}

function Charger() {
  return (
    <>
      <g {...S}>
        <rect x="26" y="24" width="108" height="72" rx="10" />
      </g>
      <rect x="38" y="36" width="52" height="30" rx="4" fill={A} opacity={0.4} stroke={A} strokeWidth={2.5} />
      <path d="M62 40l-6 12h8l-4 10" stroke="currentColor" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="108" cy="46" r="7" fill="none" stroke="currentColor" strokeWidth={2.5} />
      {[44, 58, 72, 86, 100].map((x) => (
        <rect key={x} x={x - 4} y="76" width="8" height="10" rx="1.5" fill="currentColor" opacity={0.55} />
      ))}
    </>
  );
}

function Generic() {
  return (
    <>
      <g {...S}>
        <path d="M98 22a20 20 0 0 0-24 26L36 86a8 8 0 1 0 12 12l38-38a20 20 0 0 0 26-24l-12 12-10-2-2-10Z" />
      </g>
      <circle cx="42" cy="92" r="3.5" fill={A} />
    </>
  );
}

const ART: Record<string, () => ReactNode> = {
  frames: Frame,
  motors: Motor,
  "flight-controllers": FlightController,
  esc: Esc,
  props: Prop,
  cameras: Camera,
  vtx: Vtx,
  receivers: Receiver,
  antennas: Antenna,
  gps: Gps,
  batteries: Battery,
  goggles: Goggles,
  radios: Radio,
  chargers: Charger,
};

/** Rysunek typu części bez opakowania <svg> (np. do obrazków podglądu linków). Rysunki nie mają hooków. */
export function partArtNode(slug: string | null | undefined): ReactNode {
  return ((slug && ART[slug]) || Generic)();
}

/** Kolor akcentu w rysunkach (zmienna CSS motywu). */
export const PART_ART_ACCENT = A;

/** Ilustracja typu części (dekoracyjna: nazwa części jest obok, więc aria-hidden). */
export function PartArt({ slug, className }: { slug: string | null | undefined; className?: string }) {
  const Art = (slug && ART[slug]) || Generic;
  return (
    <svg viewBox="0 0 160 120" className={className} aria-hidden focusable="false" data-testid="part-art" data-kind={slug ?? "other"}>
      <Art />
    </svg>
  );
}
