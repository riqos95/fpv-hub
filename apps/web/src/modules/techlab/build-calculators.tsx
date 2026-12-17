"use client";

import { BUILD_SLOTS, calcWeight, costBreakdown, costDeltas, weightInputSchema } from "@fpv/core";
import { Loader2, Plus, Trash2, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Link } from "@/i18n/navigation";
import { formatPln } from "@/modules/builds/format";
import { type TechlabBuild, loadBuildAction } from "./actions";
import { BuildPicker } from "./build-picker";
import { Assumptions, CalcCard, NumField, Results, parseForm, useIssueText, useNum } from "./parts";

type Row = { key: string; name: string; grams: string; quantity: string; isBattery: boolean };
let seq = 0;
const row = (name = "", grams = "", quantity = "1", isBattery = false): Row => ({ key: `w${seq++}`, name, grams, quantity, isBattery });

export function WeightCalc() {
  const t = useTranslations("techlab");
  const issue = useIssueText();
  const num = useNum();
  const [rows, setRows] = useState<Row[]>([row(), row()]);
  const [thrust, setThrust] = useState({ thrustPerMotorG: "", motors: "4" });
  const [loaded, setLoaded] = useState<string | null>(null);
  const [pending, start] = useTransition();

  // Wiersze bez masy nie blokują wyniku: są pomijane i liczone osobno (wynik jest wtedy niepełny).
  const filled = rows.filter((r) => r.grams.trim());
  const missing = rows.filter((r) => r.name.trim() && !r.grams.trim()).length;
  const input = {
    items: filled.map((r) => ({ name: r.name.trim() || "?", grams: r.grams, quantity: r.quantity, isBattery: r.isBattery })),
    thrustPerMotorG: thrust.thrustPerMotorG.trim() ? thrust.thrustPerMotorG : undefined,
    motors: thrust.thrustPerMotorG.trim() ? thrust.motors : undefined,
  };
  const { data, issues } = parseForm(weightInputSchema, input);
  const r = data ? calcWeight(data) : null;
  const rowIssue = (r: Row, field: "grams" | "quantity") => {
    const i = filled.indexOf(r);
    return i < 0 ? null : issue(issues[`items.${i}.${field}`], r[field]);
  };
  const update = (key: string, patch: Partial<Row>) => setRows((s) => s.map((x) => (x.key === key ? { ...x, ...patch } : x)));

  function load(id: string) {
    start(async () => {
      const b = await loadBuildAction(id);
      if (!b) return;
      setLoaded(b.name);
      setRows(b.parts.map((p) => row(p.name, p.weightG !== null ? String(p.weightG) : "", String(p.quantity), p.slot === "battery")));
    });
  }

  return (
    <CalcCard id="weight" title={t("calculators.weight")} description={t("descriptions.weight")}>
      <BuildPicker testId="weight-build-picker" onPick={(b) => load(b.id)} />
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
      {loaded && (
        <p className="text-sm text-muted-foreground" data-testid="weight-loaded">
          {t("fromBuildLoaded", { name: loaded })} · {t("weight.fromBuildNote")}
        </p>
      )}
      <ul className="space-y-2" aria-label={t("weight.items")} data-testid="weight-rows">
        {rows.map((r) => (
          <li key={r.key} className="grid grid-cols-[minmax(0,1fr)_5.5rem_4rem_auto] items-start gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_5rem_auto_auto]">
            <Input aria-label={t("weight.name")} placeholder={t("weight.name")} value={r.name} onChange={(e) => update(r.key, { name: e.target.value })} maxLength={80} />
            <div>
              <Input aria-label={t("weight.grams")} placeholder="g" value={r.grams} onChange={(e) => update(r.key, { grams: e.target.value })} inputMode="decimal" aria-invalid={rowIssue(r, "grams") ? true : undefined} data-testid="weight-grams" />
              {rowIssue(r, "grams") && <p className="mt-1 text-xs text-danger">{rowIssue(r, "grams")}</p>}
            </div>
            <Input aria-label={t("weight.quantity")} value={r.quantity} onChange={(e) => update(r.key, { quantity: e.target.value })} inputMode="numeric" />
            <label className="col-span-3 flex items-center gap-2 text-xs text-muted-foreground sm:col-span-1 sm:h-10">
              <input type="checkbox" checked={r.isBattery} onChange={(e) => update(r.key, { isBattery: e.target.checked })} className="size-4 accent-[var(--color-accent)]" />
              {t("weight.isBattery")}
            </label>
            <Button type="button" variant="ghost" size="icon" aria-label={t("weight.remove")} onClick={() => setRows((s) => s.filter((x) => x.key !== r.key))} className="row-start-1 col-start-4 sm:col-start-auto sm:row-start-auto">
              <Trash2 aria-hidden />
            </Button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="secondary" onClick={() => setRows((s) => [...s, row()])} disabled={rows.length >= 40} data-testid="weight-add">
          <Plus aria-hidden />
          {t("weight.add")}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => { setRows([row(), row()]); setLoaded(null); }}>
          {t("reset")}
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <NumField label={t("weight.thrust")} value={thrust.thrustPerMotorG} onChange={(x) => setThrust((s) => ({ ...s, thrustPerMotorG: x }))} error={issue(issues.thrustPerMotorG, thrust.thrustPerMotorG)} testId="weight-thrust" />
        <NumField label={t("weight.motors")} value={thrust.motors} onChange={(x) => setThrust((s) => ({ ...s, motors: x }))} error={issue(issues.motors, thrust.motors)} inputMode="numeric" />
      </div>
      {missing > 0 && (
        <p className="text-sm text-warning" data-testid="weight-missing">
          {t("weight.missing", { count: missing })}
        </p>
      )}
      <Results
        testId="weight-result"
        rows={
          r && [
            [t("weight.total"), `${num(r.totalG, 1)} g`],
            [t("weight.dry"), `${num(r.dryG, 1)} g`],
            ...(r.batteryG > 0 ? [[t("weight.battery"), `${num(r.batteryG, 1)} g (${num((r.batteryG / r.totalG) * 100, 1)}%)`] as [string, string]] : []),
            ...(r.thrustToWeight !== null ? [[t("weight.ratio"), `${num(r.thrustToWeight)} : 1`] as [string, string]] : []),
          ]
        }
      />
      {r && (
        <ul className="space-y-1.5" aria-label={t("weight.share")} data-testid="weight-shares">
          {r.items.map((i, idx) => (
            <li key={`${i.name}-${idx}`} className="space-y-1 text-sm">
              <div className="flex justify-between gap-2">
                <span className="truncate">{i.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {`${num(i.totalG, 1)} g · ${num(i.percent, 1)}%`}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
                <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, i.percent)}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      <Assumptions items={[t("weight.a1"), t("weight.a2"), t("weight.a3")]} />
    </CalcCard>
  );
}

export function CostCalc() {
  const t = useTranslations("techlab");
  const tAll = useTranslations();
  const locale = useLocale();
  const [builds, setBuilds] = useState<TechlabBuild[]>([]);
  const [pending, start] = useTransition();

  function add(id: string) {
    if (builds.some((b) => b.id === id) || builds.length >= 3) return;
    start(async () => {
      const b = await loadBuildAction(id);
      if (b) setBuilds((s) => (s.some((x) => x.id === b.id) || s.length >= 3 ? s : [...s, b]));
    });
  }

  const breakdowns = builds.map((b) => costBreakdown(b.parts.map((p) => ({ slot: p.slot, quantity: p.quantity, unitPrice: p.unitPrice }))));
  const deltas = costDeltas(breakdowns.map((c) => (c.total > 0 ? c.total : null)));
  const slots = BUILD_SLOTS.filter((s) => breakdowns.some((c) => c.bySlot[s] !== undefined));
  const pln = (v: number | undefined) => (v === undefined ? "–" : (formatPln(v, locale) ?? "–"));

  return (
    <CalcCard id="cost" title={t("calculators.cost")} description={t("descriptions.cost")}>
      {builds.length < 3 && <BuildPicker testId="cost-build-picker" onPick={(b) => add(b.id)} />}
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden />}
      {builds.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t("cost.empty")}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[28rem] text-sm" data-testid="cost-table">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="p-2 text-left text-xs font-medium text-muted-foreground">
                  {t("cost.slot")}
                </th>
                {builds.map((b) => (
                  <th key={b.id} scope="col" className="p-2 text-left align-top">
                    <span className="flex items-start gap-1">
                      <Link href={`/builds/${b.id}`} className="font-semibold hover:text-accent">
                        {b.name}
                      </Link>
                      <button type="button" aria-label={t("cost.remove")} onClick={() => setBuilds((s) => s.filter((x) => x.id !== b.id))} className="rounded p-0.5 text-muted-foreground hover:text-foreground">
                        <X className="size-3.5" aria-hidden />
                      </button>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slots.map((s) => (
                <tr key={s} className="border-b border-border">
                  <th scope="row" className="p-2 text-left text-xs font-medium text-muted-foreground">
                    {tAll(`domain.slot.${s}`)}
                  </th>
                  {breakdowns.map((c, i) => (
                    <td key={builds[i]!.id} className="p-2 tabular-nums">
                      {pln(c.bySlot[s])}
                      {c.bySlot[s] !== undefined && c.total > 0 && (
                        <span className="ml-1 text-xs text-muted-foreground">({Math.round(((c.bySlot[s] ?? 0) / c.total) * 100)}%)</span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              <tr className="border-b border-border font-semibold">
                <th scope="row" className="p-2 text-left">
                  {t("cost.total")}
                </th>
                {breakdowns.map((c, i) => (
                  <td key={builds[i]!.id} className="p-2 tabular-nums" data-testid="cost-total">
                    {c.total > 0 ? pln(c.total) : "–"}
                    {c.unpriced > 0 && <span className="block text-xs font-normal text-muted-foreground">{t("cost.unpriced", { count: c.unpriced })}</span>}
                  </td>
                ))}
              </tr>
              {builds.length > 1 && (
                <tr>
                  <th scope="row" className="p-2 text-left text-xs font-medium text-muted-foreground">
                    {t("cost.delta")}
                  </th>
                  {deltas.map((d, i) => (
                    <td key={builds[i]!.id} className="p-2 tabular-nums" data-testid="cost-delta">
                      {d === null ? "–" : d === 0 ? "0" : `+${pln(d)}`}
                    </td>
                  ))}
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
      <Assumptions items={[t("cost.a1"), t("cost.a2"), t("cost.a3")]} />
    </CalcCard>
  );
}
