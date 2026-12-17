"use client";

import {
  BATTERY_CHEMISTRIES,
  type BatteryChemistry,
  VTX_POWER_LEVELS,
  averageCurrentFromLog,
  avgCurrentInputSchema,
  batteryInputSchema,
  calcBattery,
  calcFlightTime,
  calcPropulsion,
  compareVtxPower,
  dbmToMw,
  flightTimeInputSchema,
  mwToDbm,
  propulsionInputSchema,
  vtxCompareSchema,
  vtxDbmSchema,
  vtxInputSchema,
} from "@fpv/core";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label, Select } from "@/components/ui/input";
import { Assumptions, CalcCard, NumField, Results, parseForm, useIssueText, useNum } from "./parts";

const opt = (v: string) => (v.trim() === "" ? undefined : v);

export function FlightTimeCalc() {
  const t = useTranslations("techlab");
  const issue = useIssueText();
  const num = useNum();
  const [v, setV] = useState({ capacityMah: "1300", usablePercent: "80", avgCurrentA: "" });
  const [log, setLog] = useState({ consumedMah: "", flightSeconds: "" });
  const set = (k: keyof typeof v) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const { data, issues } = parseForm(flightTimeInputSchema, v);
  const r = data ? calcFlightTime(data) : null;
  const logParsed = parseForm(avgCurrentInputSchema, log);
  const logCurrent = logParsed.data ? averageCurrentFromLog(logParsed.data) : null;

  return (
    <CalcCard id="flight_time" title={t("calculators.flight_time")} description={t("descriptions.flight_time")}>
      <div className="grid gap-4 sm:grid-cols-3">
        <NumField label={t("flight.capacity")} value={v.capacityMah} onChange={set("capacityMah")} error={issue(issues.capacityMah, v.capacityMah)} testId="ft-capacity" />
        <NumField label={t("flight.usable")} value={v.usablePercent} onChange={set("usablePercent")} error={issue(issues.usablePercent, v.usablePercent)} hint={t("flight.usableHint")} />
        <NumField label={t("flight.current")} value={v.avgCurrentA} onChange={set("avgCurrentA")} error={issue(issues.avgCurrentA, v.avgCurrentA)} hint={t("flight.currentHint")} testId="ft-current" />
      </div>
      <fieldset className="space-y-3 rounded-lg border border-dashed border-border p-3">
        <legend className="px-1 text-sm font-medium">{t("flight.fromLog")}</legend>
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <NumField label={t("flight.consumed")} value={log.consumedMah} onChange={(x) => setLog((s) => ({ ...s, consumedMah: x }))} error={issue(logParsed.issues.consumedMah, log.consumedMah)} testId="ft-consumed" />
          <NumField label={t("flight.seconds")} value={log.flightSeconds} onChange={(x) => setLog((s) => ({ ...s, flightSeconds: x }))} error={issue(logParsed.issues.flightSeconds, log.flightSeconds)} inputMode="numeric" testId="ft-seconds" />
          <Button type="button" variant="secondary" disabled={logCurrent === null} onClick={() => logCurrent !== null && setV((s) => ({ ...s, avgCurrentA: String(logCurrent) }))} data-testid="ft-use-current">
            {t("flight.useCurrent", { value: logCurrent !== null ? num(logCurrent) : "–" })}
          </Button>
        </div>
      </fieldset>
      <Results
        testId="ft-result"
        rows={r && [
          [t("flight.minutes"), `${r.formatted} (${t("flight.minutesValue", { value: num(r.minutes, 1) })})`],
          [t("flight.usableMah"), `${num(r.usableMah, 0)} mAh`],
        ]}
      />
      <Assumptions items={[t("flight.a1"), t("flight.a2"), t("flight.a3")]} />
    </CalcCard>
  );
}

export function BatteryCalc() {
  const t = useTranslations("techlab");
  const issue = useIssueText();
  const num = useNum();
  const [v, setV] = useState({ chemistry: "lipo" as BatteryChemistry, cells: "6", capacityMah: "1100", cRating: "", massG: "" });
  const set = (k: keyof typeof v) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const { data, issues } = parseForm(batteryInputSchema, { ...v, cRating: opt(v.cRating), massG: opt(v.massG) });
  const r = data ? calcBattery(data) : null;
  const V = (x: number) => `${num(x)} V`;

  return (
    <CalcCard id="battery" title={t("calculators.battery")} description={t("descriptions.battery")}>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="bat-chem">{t("battery.chemistry")}</Label>
          <Select id="bat-chem" value={v.chemistry} onChange={(e) => setV((s) => ({ ...s, chemistry: e.target.value as BatteryChemistry }))}>
            {BATTERY_CHEMISTRIES.map((c) => (
              <option key={c} value={c}>
                {t(`battery.chemistries.${c}`)}
              </option>
            ))}
          </Select>
        </div>
        <NumField label={t("battery.cells")} value={v.cells} onChange={set("cells")} error={issue(issues.cells, v.cells)} inputMode="numeric" testId="bat-cells" />
        <NumField label={t("battery.capacity")} value={v.capacityMah} onChange={set("capacityMah")} error={issue(issues.capacityMah, v.capacityMah)} testId="bat-capacity" />
        <NumField label={t("battery.cRating")} value={v.cRating} onChange={set("cRating")} error={issue(issues.cRating, v.cRating)} testId="bat-c" />
        <NumField label={t("battery.mass")} value={v.massG} onChange={set("massG")} error={issue(issues.massG, v.massG)} />
      </div>
      <Results
        testId="bat-result"
        rows={
          r && [
            [t("battery.nominal"), V(r.nominalV)],
            [t("battery.full"), V(r.fullV)],
            [t("battery.storage"), V(r.storageV)],
            [t("battery.minLoaded"), V(r.minLoadedV)],
            [t("battery.energy"), `${num(r.energyWh)} Wh`],
            ...(r.maxContinuousA !== null ? [[t("battery.maxCurrent"), `${num(r.maxContinuousA, 1)} A`] as [string, string]] : []),
            ...(r.whPerKg !== null ? [[t("battery.density"), `${num(r.whPerKg, 0)} Wh/kg`] as [string, string]] : []),
          ]
        }
      />
      <Assumptions items={[t("battery.a1"), t("battery.a2"), t("battery.a3")]} />
    </CalcCard>
  );
}

export function PropulsionCalc() {
  const t = useTranslations("techlab");
  const issue = useIssueText();
  const num = useNum();
  const [v, setV] = useState({ kv: "1950", cells: "6", cellVoltage: "3.7", loadFactorPercent: "80", propDiameterIn: "5.1", propPitchIn: "3" });
  const set = (k: keyof typeof v) => (x: string) => setV((s) => ({ ...s, [k]: x }));
  const { data, issues } = parseForm(propulsionInputSchema, v);
  const r = data ? calcPropulsion(data) : null;
  const field = (k: keyof typeof v, label: string, hint?: string, testId?: string) => (
    <NumField label={label} value={v[k]} onChange={set(k)} error={issue(issues[k], v[k])} hint={hint} testId={testId} />
  );

  return (
    <CalcCard id="kv_propulsion" title={t("calculators.kv_propulsion")} description={t("descriptions.kv_propulsion")}>
      <div className="grid gap-4 sm:grid-cols-3">
        {field("kv", t("propulsion.kv"), undefined, "prop-kv")}
        {field("cells", t("propulsion.cells"))}
        {field("cellVoltage", t("propulsion.cellVoltage"), t("propulsion.cellVoltageHint"))}
        {field("loadFactorPercent", t("propulsion.load"), t("propulsion.loadHint"))}
        {field("propDiameterIn", t("propulsion.diameter"))}
        {field("propPitchIn", t("propulsion.pitch"))}
      </div>
      <Results
        testId="prop-result"
        rows={
          r && [
            [t("propulsion.voltage"), t("propulsion.vValue", { value: num(r.voltage) })],
            [t("propulsion.noLoad"), t("propulsion.rpmValue", { value: num(r.noLoadRpm, 0) })],
            [t("propulsion.loaded"), t("propulsion.rpmValue", { value: num(r.loadedRpm, 0) })],
            [t("propulsion.tip"), t("propulsion.msValue", { value: num(r.tipSpeedMs, 1) })],
            [t("propulsion.mach"), num(r.tipMach)],
            [t("propulsion.pitchSpeed"), t("propulsion.kmhValue", { value: num(r.pitchSpeedKmh, 0) })],
          ]
        }
      />
      {r && r.tipMach >= 0.8 && (
        <Alert variant="warning">
          {t("propulsion.machWarning")}
        </Alert>
      )}
      <Assumptions items={[t("propulsion.a1"), t("propulsion.a2"), t("propulsion.a3")]} />
    </CalcCard>
  );
}

export function VtxCalc() {
  const t = useTranslations("techlab");
  const issue = useIssueText();
  const num = useNum();
  const [mw, setMw] = useState("400");
  const [dbm, setDbm] = useState(String(mwToDbm(400)));
  const [cmp, setCmp] = useState({ fromMw: "200", toMw: "800" });
  const mwIssues = parseForm(vtxInputSchema, { mw }).issues;
  const dbmIssues = parseForm(vtxDbmSchema, { dbm }).issues;
  const c = parseForm(vtxCompareSchema, cmp);
  const cr = c.data ? compareVtxPower(c.data.fromMw, c.data.toMw) : null;

  // Dwa sprzężone pola: zmiana jednego przelicza drugie.
  function onMw(x: string) {
    setMw(x);
    const p = parseForm(vtxInputSchema, { mw: x });
    if (p.data) setDbm(String(mwToDbm(p.data.mw)));
  }
  function onDbm(x: string) {
    setDbm(x);
    const p = parseForm(vtxDbmSchema, { dbm: x });
    if (p.data) setMw(String(dbmToMw(p.data.dbm)));
  }

  return (
    <CalcCard id="vtx_power" title={t("calculators.vtx_power")} description={t("descriptions.vtx_power")}>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumField label={t("vtx.mw")} value={mw} onChange={onMw} error={issue(mwIssues.mw, mw)} testId="vtx-mw" />
        <NumField label={t("vtx.dbm")} value={dbm} onChange={onDbm} error={issue(dbmIssues.dbm, dbm)} testId="vtx-dbm" />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-testid="vtx-table">
          <caption className="mb-2 text-left text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("vtx.table")}</caption>
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th scope="col" className="py-1.5 pr-4 font-medium">{t("vtx.mw")}</th>
              <th scope="col" className="py-1.5 font-medium">{t("vtx.dbm")}</th>
            </tr>
          </thead>
          <tbody>
            {VTX_POWER_LEVELS.map((p) => (
              <tr key={p} className="border-b border-border last:border-0">
                <td className="py-1.5 pr-4 tabular-nums">{num(p, 0)}</td>
                <td className="py-1.5 tabular-nums">{num(mwToDbm(p), 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <fieldset className="space-y-3 rounded-lg border border-dashed border-border p-3">
        <legend className="px-1 text-sm font-medium">{t("vtx.compare")}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <NumField label={t("vtx.from")} value={cmp.fromMw} onChange={(x) => setCmp((s) => ({ ...s, fromMw: x }))} error={issue(c.issues.fromMw, cmp.fromMw)} />
          <NumField label={t("vtx.to")} value={cmp.toMw} onChange={(x) => setCmp((s) => ({ ...s, toMw: x }))} error={issue(c.issues.toMw, cmp.toMw)} testId="vtx-to" />
        </div>
        <Results
          testId="vtx-result"
          rows={
            cr && [
              [t("vtx.delta"), t("vtx.dbValue", { value: `${cr.deltaDb > 0 ? "+" : ""}${num(cr.deltaDb)}` })],
              [t("vtx.range"), t("vtx.factor", { value: num(cr.rangeFactor) })],
            ]
          }
        />
      </fieldset>
      <Alert variant="warning">{t("vtx.legal")}</Alert>
      <Assumptions items={[t("vtx.a1"), t("vtx.a2"), t("vtx.a3")]} />
    </CalcCard>
  );
}
