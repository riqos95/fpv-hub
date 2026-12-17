import { describe, expect, it } from "vitest";
import { partKeySpec } from "./key-spec";

const L = { compass: "kompas", analog: "Analog" };
const k = (slug: string, specs: unknown, locale = "pl") => partKeySpec(slug, specs, locale, L);

describe("partKeySpec", () => {
  it("summarises each category from stored specs", () => {
    expect(k("frames", { prop_size_in: 7.5 })).toBe('7,5"');
    expect(k("frames", { prop_size_in: 7.5 }, "en")).toBe('7.5"');
    expect(k("motors", { stator: "2207", kv: 1950 })).toBe("2207 · 1950KV");
    expect(k("flight-controllers", { mcu: "STM32F405", aio: true })).toBe("F405 · AIO");
    expect(k("flight-controllers", { mcu: "STM32H743", aio: false })).toBe("H743");
    expect(k("esc", { current_a: 55 })).toBe("55 A");
    expect(k("props", { size_in: 5.1, pitch_in: 4.66, blades: 3 })).toBe("5,1×4,66×3");
    expect(k("props", { size_in: 1.8, blades: 3 })).toBe('1,8"');
    expect(k("cameras", { size: "micro (19 mm)", fov_deg: 165 })).toBe("micro · 165°");
    expect(k("vtx", { max_power_mw: 2500 })).toBe("2,5 W");
    expect(k("vtx", { max_power_mw: 200 })).toBe("200 mW");
    expect(k("vtx", { video_system: "DJI (cyfrowy)" })).toBe("DJI");
    expect(k("receivers", { protocol: "ExpressLRS", frequency: "2,4 GHz" })).toBe("ELRS · 2,4 GHz");
    expect(k("antennas", { frequency: "5,8 GHz (5,5–6 GHz)", gain_dbi: 2.6 })).toBe("5,8 GHz · 2,6 dBi");
    expect(k("gps", { compass: true })).toBe("GPS + kompas");
    expect(k("batteries", { cells: 6, capacity_mah: 1200 })).toBe("6S 1200 mAh");
    expect(k("goggles", { video_system: "analogowy" })).toBe("Analog");
    expect(k("radios", { protocol: "Crossfire 868/915 MHz (wbudowany)" })).toBe("Crossfire");
    expect(k("chargers", { max_power_w: 1000 })).toBe("1000 W");
  });
  it("returns null without data instead of guessing", () => {
    expect(k("frames", {})).toBeNull();
    expect(k("motors", null)).toBeNull();
    expect(k("unknown", { a: 1 })).toBeNull();
    expect(k("esc", { current_a: "55" })).toBeNull();
  });
});
