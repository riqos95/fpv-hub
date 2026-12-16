import type { ReactNode } from "react";
import { Label } from "./input";

/** Pole formularza: etykieta, kontrolka, podpowiedź i błąd (powiązane przez aria-describedby). */
export function Field({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/** Atrybuty ARIA dla kontrolki w polu z możliwym błędem. */
export function fieldAria(id: string, error?: string | null, hasHint = false) {
  const describedBy = error ? `${id}-error` : hasHint ? `${id}-hint` : undefined;
  return { id, name: id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy } as const;
}
