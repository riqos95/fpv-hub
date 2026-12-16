/** Kalkulatory Tech Lab (identyfikatory stabilne; implementacje w Etapie 5). */
export const TECHLAB_CALCULATORS = [
  "flight_time",
  "battery",
  "weight",
  "cost",
  "kv_propulsion",
  "vtx_power",
  "video_systems",
] as const;
export type TechlabCalculator = (typeof TECHLAB_CALCULATORS)[number];
