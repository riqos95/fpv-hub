import {
  BookOpen,
  ClipboardCheck,
  Cpu,
  FlaskConical,
  GraduationCap,
  Handshake,
  ListChecks,
  LayoutDashboard,
  MapPin,
  Shield,
  User,
  Users,
  Wrench,
} from "lucide-react";
import type { ModuleDefinition, ModuleId } from "./types";

/**
 * Jedno miejsce rejestracji modułów. Dodanie modułu = wpis tutaj + folder z trasą
 * `app/[locale]/<moduł>` + klucze `modules.<id>` w plikach tłumaczeń.
 */
export const MODULES: readonly ModuleDefinition[] = [
  { id: "dashboard", href: "/", icon: LayoutDashboard, stage: 1, ready: true, mobilePrimary: true, audience: "everyone" },
  { id: "community", href: "/community", icon: Users, stage: 3, ready: true, mobilePrimary: true, audience: "everyone" },
  { id: "builds", href: "/builds", icon: Wrench, stage: 4, ready: true, mobilePrimary: true, audience: "everyone" },
  { id: "techlab", href: "/techlab", icon: FlaskConical, stage: 5, ready: true, mobilePrimary: true, audience: "everyone" },
  { id: "components", href: "/components", icon: Cpu, stage: 4, ready: true, audience: "everyone" },
  { id: "knowledge", href: "/knowledge", icon: BookOpen, stage: 6, ready: true, audience: "everyone" },
  { id: "cheatsheet", href: "/cheatsheet", icon: ClipboardCheck, stage: 6, ready: true, audience: "everyone" },
  { id: "checklist", href: "/checklist", icon: ListChecks, stage: 6, ready: true, audience: "everyone" },
  { id: "quiz", href: "/quiz", icon: GraduationCap, stage: 6, ready: true, audience: "everyone" },
  { id: "spots", href: "/spots", icon: MapPin, stage: 6, ready: true, audience: "everyone" },
  { id: "crew", href: "/crew", icon: Handshake, stage: 6, ready: true, audience: "everyone" },
  { id: "profile", href: "/profile", icon: User, stage: 2, ready: true, audience: "authenticated" },
  { id: "admin", href: "/admin", icon: Shield, stage: 7, ready: true, audience: "staff" },
] as const;

export function getModule(id: ModuleId): ModuleDefinition {
  const mod = MODULES.find((m) => m.id === id);
  if (!mod) throw new Error(`Unknown module: ${id}`);
  return mod;
}

/** Pozycje widoczne w nawigacji dla bieżącej sesji (do Etapu 2 brak logowania = tylko publiczne). */
export function getNavModules(session: { isAuthenticated: boolean; isStaff: boolean }) {
  return MODULES.filter(
    (m) =>
      m.audience === "everyone" ||
      (m.audience === "authenticated" && session.isAuthenticated) ||
      (m.audience === "staff" && session.isStaff),
  );
}

export function isActivePath(pathname: string, href: string): boolean {
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}
