/** Wynik akcji formularza. Komunikaty to klucze tłumaczeń (namespace "validation" / "auth.errors"). */
export type FormState =
  | { status: "idle" }
  | {
      status: "error";
      fieldErrors?: Record<string, string>;
      formError?: string;
      values?: Record<string, string>;
    }
  | { status: "success"; message: string };

export const IDLE: FormState = { status: "idle" };

export function str(form: FormData, key: string): string {
  const v = form.get(key);
  return typeof v === "string" ? v : "";
}
