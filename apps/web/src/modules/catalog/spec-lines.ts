import { formatSpecValue, parseSpecFields } from "@fpv/core";

/** Wiersze specyfikacji (etykieta z jednostką + sformatowana wartość) dla pól kategorii; puste pomijane. */
export function specLines(
  specFields: unknown,
  specs: unknown,
  locale: string,
  labels: { yes: string; no: string },
): { key: string; label: string; value: string }[] {
  const lang = locale === "en" ? "en" : "pl";
  const values = (specs && typeof specs === "object" ? specs : {}) as Record<string, unknown>;
  return parseSpecFields(specFields).flatMap((f) => {
    const value = formatSpecValue(f, values[f.key], locale, labels);
    return value === null ? [] : [{ key: f.key, label: f.label[lang], value }];
  });
}
