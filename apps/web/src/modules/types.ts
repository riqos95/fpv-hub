import type { LucideIcon } from "lucide-react";

export type ModuleId =
  | "dashboard"
  | "community"
  | "builds"
  | "components"
  | "techlab"
  | "knowledge"
  | "cheatsheet"
  | "checklist"
  | "quiz"
  | "spots"
  | "crew"
  | "profile"
  | "admin";

export type ModuleDefinition = {
  id: ModuleId;
  /** Ścieżka bez prefiksu języka. */
  href: `/${string}`;
  icon: LucideIcon;
  /** Etap realizacji wg planu projektu. */
  stage: number;
  /** Czy moduł ma już działającą implementację (false = strona „w przygotowaniu”). */
  ready: boolean;
  /** Pozycja w dolnej nawigacji mobilnej (max 4 + „Więcej”). */
  mobilePrimary?: boolean;
  /** Kto widzi pozycję w nawigacji. Autoryzacja i tak odbywa się po stronie serwera/bazy. */
  audience: "everyone" | "authenticated" | "staff";
};
