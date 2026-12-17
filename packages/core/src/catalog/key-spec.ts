/**
 * Krótki „kluczowy parametr” części do miniatury (np. 5", 2207 · 1950KV, 2,5 W, 6S 1200 mAh).
 * Liczy się wyłącznie z zapisanej specyfikacji — brak danych = null (nic nie zgadujemy).
 */

type Specs = Record<string, unknown>;

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function fmt(n: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(n);
}
/** Pierwsze słowo opisu, bez nawiasów i dopisków („DJI (cyfrowy)” → „DJI”). */
function firstWord(s: string | null): string | null {
  const w = s?.split(/[\s(,/]+/)[0]?.trim();
  return w ? w : null;
}
function shortProtocol(s: string | null): string | null {
  const w = firstWord(s);
  return w === "ExpressLRS" ? "ELRS" : w;
}
const join = (...parts: (string | null)[]) => {
  const p = parts.filter((x): x is string => !!x);
  return p.length ? p.join(" · ") : null;
};

export type KeySpecLabels = { compass: string; analog: string };

export function partKeySpec(categorySlug: string | null | undefined, rawSpecs: unknown, locale: string, labels: KeySpecLabels): string | null {
  const s = (rawSpecs && typeof rawSpecs === "object" && !Array.isArray(rawSpecs) ? rawSpecs : {}) as Specs;
  const video = (v: unknown) => {
    const w = firstWord(str(v));
    return w && /^analog/i.test(w) ? labels.analog : w;
  };
  switch (categorySlug) {
    case "frames": {
      const p = num(s.prop_size_in);
      return p !== null ? `${fmt(p, locale)}"` : null;
    }
    case "motors": {
      const kv = num(s.kv);
      return join(str(s.stator), kv !== null ? `${kv}KV` : null);
    }
    case "flight-controllers": {
      const mcu = str(s.mcu)?.replace(/^STM32/i, "") ?? null;
      return join(mcu, s.aio === true ? "AIO" : null);
    }
    case "esc": {
      const a = num(s.current_a);
      return a !== null ? `${fmt(a, locale)} A` : null;
    }
    case "props": {
      const d = num(s.size_in);
      const p = num(s.pitch_in);
      const b = num(s.blades);
      if (d !== null && p !== null && b !== null) return `${fmt(d, locale)}×${fmt(p, locale)}×${b}`;
      return d !== null ? `${fmt(d, locale)}"` : null;
    }
    case "cameras": {
      const fov = num(s.fov_deg);
      return join(firstWord(str(s.size)), fov !== null ? `${fov}°` : null);
    }
    case "vtx": {
      const mw = num(s.max_power_mw);
      if (mw !== null) return mw >= 1000 ? `${fmt(mw / 1000, locale)} W` : `${fmt(mw, locale)} mW`;
      return video(s.video_system);
    }
    case "receivers":
      return join(shortProtocol(str(s.protocol)), str(s.frequency)?.split(/\s*\(/)[0] ?? null);
    case "antennas": {
      const g = num(s.gain_dbi);
      return join(str(s.frequency)?.split(/\s*\(/)[0] ?? null, g !== null ? `${fmt(g, locale)} dBi` : null);
    }
    case "gps":
      return s.compass === true ? `GPS + ${labels.compass}` : "GPS";
    case "batteries": {
      const c = num(s.cells);
      const mah = num(s.capacity_mah);
      return join(c !== null ? `${c}S` : null, mah !== null ? `${mah} mAh` : null)?.replace(" · ", " ") ?? null;
    }
    case "goggles":
      return video(s.video_system);
    case "radios":
      return shortProtocol(str(s.protocol));
    case "chargers": {
      const w = num(s.max_power_w);
      return w !== null ? `${fmt(w, locale)} W` : null;
    }
    case "accessories":
      return str(s.type);
    default:
      return null;
  }
}
