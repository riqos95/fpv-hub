"use client";

import { Info } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { type ReactNode, useId } from "react";
import type { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

export type FieldIssue = { code: string; params?: Record<string, unknown> };

/** Wynik walidacji: dane albo błędy przypisane do pól (pierwszy element ścieżki). */
export function parseForm<S extends z.ZodType>(schema: S, values: unknown) {
  const r = schema.safeParse(values);
  if (r.success) return { data: r.data as z.output<S>, issues: {} as Record<string, FieldIssue> };
  const issues: Record<string, FieldIssue> = {};
  for (const i of r.error.issues) {
    const key = i.path.join(".");
    if (!(key in issues)) issues[key] = { code: i.message, params: (i as { params?: Record<string, unknown> }).params };
  }
  return { data: null, issues };
}

export function useIssueText() {
  const t = useTranslations("techlab.errors");
  return (issue: FieldIssue | undefined, value: string) => {
    // Puste pole to jeszcze nie błąd: wynik pojawi się po uzupełnieniu.
    if (!issue || value.trim() === "") return null;
    if (issue.code === "range") return t("range", { min: String(issue.params?.min), max: String(issue.params?.max) });
    if (issue.code === "integer" || issue.code === "number" || issue.code === "required") return t(issue.code);
    return t("number");
  };
}

export function NumField({
  label,
  value,
  onChange,
  error,
  hint,
  inputMode = "decimal",
  testId,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
  hint?: string;
  inputMode?: "decimal" | "numeric";
  testId?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <Input
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        inputMode={inputMode}
        autoComplete="off"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${id}-e` : hint ? `${id}-h` : undefined}
        data-testid={testId}
      />
      {error ? (
        <p id={`${id}-e`} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-h`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function useNum() {
  const f = useFormatter();
  return (value: number, digits = 2) => f.number(value, { maximumFractionDigits: digits });
}

/** Siatka wyników (etykieta → wartość); null = brak danych do obliczeń. */
export function Results({ rows, testId }: { rows: [string, ReactNode][] | null; testId: string }) {
  const t = useTranslations("techlab");
  return (
    <section aria-live="polite" className="rounded-lg border border-border bg-background/40 p-4" data-testid={testId}>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{t("result")}</h3>
      {rows ? (
        <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-3 sm:block">
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="text-lg font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-sm text-muted-foreground">{t("fillToCalculate")}</p>
      )}
    </section>
  );
}

/** Założenia i ograniczenia: zawsze widoczne (nie chowane w rozwijanym panelu). */
export function Assumptions({ items }: { items: string[] }) {
  const t = useTranslations("techlab");
  return (
    <aside className="rounded-lg border border-warning/30 bg-warning/5 p-4 text-sm" data-testid="assumptions">
      <h3 className="mb-2 flex items-center gap-2 font-medium">
        <Info className="size-4 text-warning" aria-hidden />
        {t("assumptions")}
      </h3>
      <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </aside>
  );
}

export function CalcCard({ id, title, description, children, className }: { id: string; title: string; description: string; children: ReactNode; className?: string }) {
  return (
    <Card id={id} className={cn("scroll-mt-20", className)} data-testid={`calc-${id}`}>
      <CardHeader className="flex-col items-start gap-1">
        <CardTitle>{title}</CardTitle>
        <p className="text-sm text-muted-foreground">{description}</p>
      </CardHeader>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}
