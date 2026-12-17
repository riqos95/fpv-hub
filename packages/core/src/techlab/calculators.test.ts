import { describe, expect, it } from "vitest";
import {
  averageCurrentFromLog,
  avgCurrentInputSchema,
  batteryInputSchema,
  calcBattery,
  calcFlightTime,
  calcPropulsion,
  calcWeight,
  compareVtxPower,
  costBreakdown,
  costDeltas,
  dbmToMw,
  flightTimeInputSchema,
  formatMinutes,
  mwToDbm,
  propulsionInputSchema,
  weightInputSchema,
} from "./calculators";

describe("battery", () => {
  it("computes voltages, energy, current and density", () => {
    const input = batteryInputSchema.parse({ chemistry: "lipo", cells: "6", capacityMah: "1100", cRating: "100", massG: "180" });
    expect(calcBattery(input)).toEqual({
      nominalV: 22.2,
      fullV: 25.2,
      storageV: 22.8,
      minLoadedV: 21,
      energyWh: 24.42,
      maxContinuousA: 110,
      whPerKg: 136,
    });
  });
  it("uses chemistry-specific cell voltages", () => {
    const r = calcBattery(batteryInputSchema.parse({ chemistry: "lihv", cells: 1, capacityMah: 300 }));
    expect(r.fullV).toBe(4.35);
    expect(r.maxContinuousA).toBeNull();
    expect(r.whPerKg).toBeNull();
  });
  it("rejects invalid input", () => {
    expect(batteryInputSchema.safeParse({ chemistry: "lipo", cells: "1.5", capacityMah: 1000 }).success).toBe(false);
    expect(batteryInputSchema.safeParse({ chemistry: "lipo", cells: "", capacityMah: 1000 }).success).toBe(false);
    expect(batteryInputSchema.safeParse({ chemistry: "nimh", cells: 4, capacityMah: 1000 }).success).toBe(false);
    expect(batteryInputSchema.safeParse({ chemistry: "lipo", cells: 13, capacityMah: 1000 }).success).toBe(false);
  });
});

describe("flight time", () => {
  it("divides usable capacity by average current", () => {
    const r = calcFlightTime(flightTimeInputSchema.parse({ capacityMah: "1500", usablePercent: "80", avgCurrentA: "20" }));
    expect(r).toEqual({ usableMah: 1200, minutes: 3.6, formatted: "3:36" });
  });
  it("accepts decimal commas", () => {
    expect(flightTimeInputSchema.parse({ capacityMah: "450", usablePercent: "80", avgCurrentA: "4,5" }).avgCurrentA).toBe(4.5);
  });
  it("derives average current from a log", () => {
    expect(averageCurrentFromLog(avgCurrentInputSchema.parse({ consumedMah: 1200, flightSeconds: 240 }))).toBe(18);
  });
  it("formats minutes", () => {
    expect(formatMinutes(0)).toBe("0:00");
    expect(formatMinutes(12.5)).toBe("12:30");
  });
});

describe("weight", () => {
  it("sums items, shares, battery share and thrust-to-weight", () => {
    const r = calcWeight(
      weightInputSchema.parse({
        items: [
          { name: "Rama", grams: "120", quantity: 1 },
          { name: "Silnik", grams: "32", quantity: "4" },
          { name: "Bateria", grams: "200", quantity: 1, isBattery: true },
        ],
        thrustPerMotorG: "1500",
        motors: "4",
      }),
    );
    expect(r.totalG).toBe(448);
    expect(r.batteryG).toBe(200);
    expect(r.dryG).toBe(248);
    expect(r.items[0]).toEqual({ name: "Bateria", totalG: 200, percent: 44.6 });
    expect(r.thrustToWeight).toBe(13.39);
  });
  it("requires at least one item", () => {
    expect(weightInputSchema.safeParse({ items: [] }).success).toBe(false);
  });
});

describe("cost", () => {
  it("groups by slot and counts unpriced parts", () => {
    expect(
      costBreakdown([
        { slot: "motors", quantity: 4, unitPrice: 85 },
        { slot: "frame", quantity: 1, unitPrice: 180 },
        { slot: "other", quantity: 1, unitPrice: null },
      ]),
    ).toEqual({ total: 520, unpriced: 1, bySlot: { motors: 340, frame: 180 } });
  });
  it("computes deltas against the cheapest", () => {
    expect(costDeltas([1500, 1200, null])).toEqual([300, 0, null]);
    expect(costDeltas([null])).toEqual([null]);
  });
});

describe("propulsion", () => {
  it("computes rpm, tip speed and pitch speed", () => {
    const r = calcPropulsion(
      propulsionInputSchema.parse({ kv: 1950, cells: 6, cellVoltage: "3.7", loadFactorPercent: 80, propDiameterIn: "5.1", propPitchIn: 3 }),
    );
    expect(r.voltage).toBe(22.2);
    expect(r.noLoadRpm).toBe(43290);
    expect(r.loadedRpm).toBe(34632);
    expect(r.tipSpeedMs).toBe(234.9);
    expect(r.tipMach).toBe(0.68);
    expect(r.pitchSpeedKmh).toBe(158);
  });
});

describe("vtx", () => {
  it("converts mW and dBm both ways", () => {
    expect(mwToDbm(25)).toBe(13.98);
    expect(mwToDbm(1000)).toBe(30);
    expect(dbmToMw(30)).toBe(1000);
    expect(dbmToMw(26)).toBe(398.11);
  });
  it("compares power levels", () => {
    expect(compareVtxPower(200, 800)).toEqual({ deltaDb: 6.02, rangeFactor: 2 });
  });
});
