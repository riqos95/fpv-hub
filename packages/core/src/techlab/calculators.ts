import { z } from "zod";
import { round } from "../utils/number";

/**
 * Kalkulatory Tech Lab: czyste funkcje (bez React), wspólne dla web i przyszłych aplikacji.
 * Wszystkie wyniki są SZACUNKAMI z jawnymi założeniami; nie zastępują pomiarów ani danych producenta.
 */

/** Liczba z formularza („12,5”, 12.5) w zakresie; pusta wartość = błąd `required`. */
export const formNumber = (min: number, max: number, opts: { integer?: boolean } = {}) =>
  z
    .union([z.number(), z.string()])
    .transform((v, ctx) => {
      const raw = typeof v === "number" ? v : v.trim() === "" ? Number.NaN : Number(v.replace(",", ".").replace(/\s/g, ""));
      if (typeof v === "string" && v.trim() === "") {
        ctx.addIssue({ code: "custom", message: "required" });
        return z.NEVER;
      }
      if (!Number.isFinite(raw)) {
        ctx.addIssue({ code: "custom", message: "number" });
        return z.NEVER;
      }
      if (raw < min || raw > max) {
        ctx.addIssue({ code: "custom", message: "range", params: { min, max } });
        return z.NEVER;
      }
      if (opts.integer && !Number.isInteger(raw)) {
        ctx.addIssue({ code: "custom", message: "integer" });
        return z.NEVER;
      }
      return raw;
    });

// -----------------------------------------------------------------------------
// Baterie
// -----------------------------------------------------------------------------

export const BATTERY_CHEMISTRIES = ["lipo", "lihv", "liion"] as const;
export type BatteryChemistry = (typeof BATTERY_CHEMISTRIES)[number];

/**
 * Napięcia ogniwa [V] używane w obliczeniach: nominalne, pełne naładowanie, przechowywanie
 * i orientacyjne minimum pod obciążeniem. Wartości typowe; zawsze obowiązuje karta producenta ogniwa.
 */
export const CELL_VOLTAGES: Record<BatteryChemistry, { nominal: number; full: number; storage: number; minLoaded: number }> = {
  lipo: { nominal: 3.7, full: 4.2, storage: 3.8, minLoaded: 3.5 },
  lihv: { nominal: 3.8, full: 4.35, storage: 3.85, minLoaded: 3.5 },
  liion: { nominal: 3.6, full: 4.2, storage: 3.7, minLoaded: 2.8 },
};

export const batteryInputSchema = z.object({
  chemistry: z.enum(BATTERY_CHEMISTRIES),
  cells: formNumber(1, 12, { integer: true }),
  capacityMah: formNumber(50, 50000),
  cRating: formNumber(1, 300).optional(),
  massG: formNumber(1, 5000).optional(),
});
export type BatteryInput = z.input<typeof batteryInputSchema>;

export type BatteryResult = {
  nominalV: number;
  fullV: number;
  storageV: number;
  minLoadedV: number;
  energyWh: number;
  /** Prąd ciągły wg deklaracji C producenta [A] (często zawyżonej). */
  maxContinuousA: number | null;
  /** Gęstość energii [Wh/kg], jeśli podano masę. */
  whPerKg: number | null;
};

export function calcBattery(input: z.output<typeof batteryInputSchema>): BatteryResult {
  const v = CELL_VOLTAGES[input.chemistry];
  const ah = input.capacityMah / 1000;
  const energyWh = input.cells * v.nominal * ah;
  return {
    nominalV: round(input.cells * v.nominal, 2),
    fullV: round(input.cells * v.full, 2),
    storageV: round(input.cells * v.storage, 2),
    minLoadedV: round(input.cells * v.minLoaded, 2),
    energyWh: round(energyWh, 2),
    maxContinuousA: input.cRating ? round(input.cRating * ah, 1) : null,
    whPerKg: input.massG ? round(energyWh / (input.massG / 1000), 0) : null,
  };
}

// -----------------------------------------------------------------------------
// Czas lotu
// -----------------------------------------------------------------------------

export const flightTimeInputSchema = z.object({
  capacityMah: formNumber(50, 50000),
  /** Część pojemności, którą planujesz zużyć (zapas na bezpieczne lądowanie i żywotność ogniw). */
  usablePercent: formNumber(30, 95),
  avgCurrentA: formNumber(0.1, 300),
});
export type FlightTimeInput = z.input<typeof flightTimeInputSchema>;

export type FlightTimeResult = {
  usableMah: number;
  minutes: number;
  /** Ten sam wynik w formacie m:ss. */
  formatted: string;
};

export function formatMinutes(minutes: number): string {
  const total = Math.max(0, Math.round(minutes * 60));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Czas lotu = użyteczna pojemność / średni prąd. Zakłada stały średni prąd przez cały lot. */
export function calcFlightTime(input: z.output<typeof flightTimeInputSchema>): FlightTimeResult {
  const usableMah = (input.capacityMah * input.usablePercent) / 100;
  const minutes = (usableMah / 1000 / input.avgCurrentA) * 60;
  return { usableMah: round(usableMah, 0), minutes: round(minutes, 2), formatted: formatMinutes(minutes) };
}

export const avgCurrentInputSchema = z.object({
  consumedMah: formNumber(1, 50000),
  flightSeconds: formNumber(5, 36000),
});

/** Średni prąd z poprzedniego lotu (zużyte mAh z OSD/logów i czas lotu). */
export function averageCurrentFromLog(input: z.output<typeof avgCurrentInputSchema>): number {
  return round(input.consumedMah / 1000 / (input.flightSeconds / 3600), 2);
}

// -----------------------------------------------------------------------------
// Masa i udziały
// -----------------------------------------------------------------------------

export const weightItemSchema = z.object({
  name: z.string().trim().min(1, "required").max(80),
  grams: formNumber(0.1, 20000),
  quantity: formNumber(1, 16, { integer: true }),
  isBattery: z.boolean().optional(),
});
export const weightInputSchema = z.object({
  items: z.array(weightItemSchema).min(1, "required").max(40),
  /** Ciąg pojedynczego silnika [g] (z danych producenta/testów) i liczba silników: opcjonalnie. */
  thrustPerMotorG: formNumber(1, 20000).optional(),
  motors: formNumber(1, 12, { integer: true }).optional(),
});
export type WeightInput = z.input<typeof weightInputSchema>;

export type WeightResult = {
  totalG: number;
  batteryG: number;
  dryG: number;
  items: { name: string; totalG: number; percent: number }[];
  /** Stosunek ciągu do masy (T/W), jeśli podano ciąg. */
  thrustToWeight: number | null;
};

export function calcWeight(input: z.output<typeof weightInputSchema>): WeightResult {
  const rows = input.items.map((i) => ({ name: i.name, totalG: i.grams * i.quantity, battery: !!i.isBattery }));
  const totalG = rows.reduce((s, r) => s + r.totalG, 0);
  const batteryG = rows.filter((r) => r.battery).reduce((s, r) => s + r.totalG, 0);
  const thrust = input.thrustPerMotorG && input.motors ? input.thrustPerMotorG * input.motors : null;
  return {
    totalG: round(totalG, 1),
    batteryG: round(batteryG, 1),
    dryG: round(totalG - batteryG, 1),
    items: rows
      .map((r) => ({ name: r.name, totalG: round(r.totalG, 1), percent: totalG ? round((r.totalG / totalG) * 100, 1) : 0 }))
      .sort((a, b) => b.totalG - a.totalG),
    thrustToWeight: thrust && totalG ? round(thrust / totalG, 2) : null,
  };
}

// -----------------------------------------------------------------------------
// Koszt (porównanie buildów)
// -----------------------------------------------------------------------------

export type CostPart = { slot: string; quantity: number; unitPrice: number | null };
export type CostBreakdown = {
  total: number;
  unpriced: number;
  bySlot: Record<string, number>;
};

/** Koszt buildu w podziale na miejsca (rama, silniki…); części bez ceny są liczone osobno. */
export function costBreakdown(parts: readonly CostPart[]): CostBreakdown {
  const bySlot: Record<string, number> = {};
  let total = 0;
  let unpriced = 0;
  for (const p of parts) {
    if (p.unitPrice === null) {
      unpriced++;
      continue;
    }
    const v = p.unitPrice * p.quantity;
    bySlot[p.slot] = round((bySlot[p.slot] ?? 0) + v, 2);
    total += v;
  }
  return { total: round(total, 2), unpriced, bySlot };
}

/** Różnica względem najtańszego (null = brak wyceny). */
export function costDeltas(totals: readonly (number | null)[]): (number | null)[] {
  const priced = totals.filter((t): t is number => t !== null);
  if (!priced.length) return totals.map(() => null);
  const min = Math.min(...priced);
  return totals.map((t) => (t === null ? null : round(t - min, 2)));
}

// -----------------------------------------------------------------------------
// KV i napęd
// -----------------------------------------------------------------------------

export const propulsionInputSchema = z.object({
  kv: formNumber(100, 60000),
  cells: formNumber(1, 12, { integer: true }),
  /** Napięcie ogniwa pod obciążeniem [V] (typowo ok. 3,5–3,8 V dla LiPo). */
  cellVoltage: formNumber(2.5, 4.4),
  /** Część obrotów bez obciążenia osiągana ze śmigłem (założenie, zależne od śmigła i silnika). */
  loadFactorPercent: formNumber(40, 100),
  propDiameterIn: formNumber(0.5, 30),
  propPitchIn: formNumber(0.5, 30),
});
export type PropulsionInput = z.input<typeof propulsionInputSchema>;

export type PropulsionResult = {
  voltage: number;
  noLoadRpm: number;
  loadedRpm: number;
  /** Prędkość końcówki łopaty [m/s] i jej stosunek do prędkości dźwięku (343 m/s, 20°C). */
  tipSpeedMs: number;
  tipMach: number;
  /** Teoretyczna „prędkość skoku” śmigła [km/h]: bez poślizgu, oporu i strat; realna prędkość jest niższa. */
  pitchSpeedKmh: number;
};

export const SPEED_OF_SOUND_MS = 343;

export function calcPropulsion(input: z.output<typeof propulsionInputSchema>): PropulsionResult {
  const voltage = input.cells * input.cellVoltage;
  const noLoadRpm = input.kv * voltage;
  const loadedRpm = (noLoadRpm * input.loadFactorPercent) / 100;
  const tipSpeedMs = (loadedRpm / 60) * Math.PI * input.propDiameterIn * 0.0254;
  const pitchSpeedKmh = (loadedRpm * input.propPitchIn * 0.0254 * 60) / 1000;
  return {
    voltage: round(voltage, 2),
    noLoadRpm: Math.round(noLoadRpm),
    loadedRpm: Math.round(loadedRpm),
    tipSpeedMs: round(tipSpeedMs, 1),
    tipMach: round(tipSpeedMs / SPEED_OF_SOUND_MS, 2),
    pitchSpeedKmh: round(pitchSpeedKmh, 0),
  };
}

// -----------------------------------------------------------------------------
// VTX: mW ↔ dBm
// -----------------------------------------------------------------------------

export const mwToDbm = (mw: number): number => round(10 * Math.log10(mw), 2);
export const dbmToMw = (dbm: number): number => round(10 ** (dbm / 10), 2);

export const vtxInputSchema = z.object({ mw: formNumber(0.01, 100000) });
export const vtxDbmSchema = z.object({ dbm: formNumber(-20, 50) });
export const vtxCompareSchema = z.object({ fromMw: formNumber(0.01, 100000), toMw: formNumber(0.01, 100000) });

/** Typowe poziomy mocy VTX [mW] do tabeli przeliczeń. */
export const VTX_POWER_LEVELS = [25, 100, 200, 400, 600, 800, 1000] as const;

/**
 * Zmiana mocy: różnica w dB i teoretyczny mnożnik zasięgu w wolnej przestrzeni (∝ √P).
 * W praktyce zasięg zależy głównie od anten, przeszkód, zakłóceń i odbiornika.
 */
export function compareVtxPower(fromMw: number, toMw: number): { deltaDb: number; rangeFactor: number } {
  return { deltaDb: round(10 * Math.log10(toMw / fromMw), 2), rangeFactor: round(Math.sqrt(toMw / fromMw), 2) };
}

// -----------------------------------------------------------------------------
// Porównanie systemów wideo (dane opisowe, orientacyjne)
// -----------------------------------------------------------------------------

export const VIDEO_SYSTEM_IDS = ["analog", "dji_o3", "dji_o4", "walksnail", "hdzero"] as const;
export type VideoSystemId = (typeof VIDEO_SYSTEM_IDS)[number];
export const VIDEO_ASPECTS = ["signal", "latency", "image", "cost", "weight", "degradation", "recording", "ecosystem"] as const;
export type VideoAspect = (typeof VIDEO_ASPECTS)[number];

/**
 * Ocena jakościowa: `low` / `medium` / `high` (dla opóźnienia, kosztu i masy niżej = lepiej),
 * opisy w plikach tłumaczeń. Dane ogólne i orientacyjne: generacje sprzętu i firmware zmieniają
 * parametry, więc przed zakupem sprawdź aktualne dane producenta.
 */
export type Level = "low" | "medium" | "high";
export const VIDEO_SYSTEM_TRAITS: Record<VideoSystemId, { digital: boolean } & Partial<Record<VideoAspect, Level>>> = {
  analog: { digital: false, latency: "low", image: "low", cost: "low", weight: "low" },
  dji_o3: { digital: true, latency: "medium", image: "high", cost: "high", weight: "medium" },
  dji_o4: { digital: true, latency: "medium", image: "high", cost: "high", weight: "medium" },
  walksnail: { digital: true, latency: "medium", image: "high", cost: "medium", weight: "medium" },
  hdzero: { digital: true, latency: "low", image: "medium", cost: "medium", weight: "medium" },
};
