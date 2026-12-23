import { BookOpen, CalendarDays, FilePlus2, Home, MessageSquare, type LucideIcon } from "lucide-react";
import { FEATURES } from "@/config/features";
import { routes } from "@/config/routes";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  match: "exact" | "prefix";
  alsoActiveFor?: string[];
}

/** Le menu suit la boucle d'étude. Paramètres et suggestions sont dans le menu du compte. */
export const NAV_ITEMS: NavItem[] = [
  { href: routes.home, label: "Accueil", icon: Home, match: "exact" },
  { href: routes.subjects, label: "Matières", icon: BookOpen, match: "prefix", alsoActiveFor: [routes.notes] },
  ...(FEATURES.agenda ? [{ href: routes.agenda, label: "Agenda", icon: CalendarDays, match: "prefix" as const }] : []),
  { href: routes.exercises, label: "S'exercer", icon: FilePlus2, match: "prefix", alsoActiveFor: [routes.progress, routes.code, routes.sql, routes.diagrams] },
  { href: routes.assistant, label: "Assistant", icon: MessageSquare, match: "prefix" },
];

/** Un exercice rangé dans une matière (/matieres/<id>/exercices/…) appartient à « S'exercer », pas à la liste des matières. */
const SUBJECT_EXERCISE_PATH = /^\/matieres\/[^/]+\/exercices(\/|$)/;

export function isNavActive(pathname: string, item: NavItem): boolean {
  const inExercises = SUBJECT_EXERCISE_PATH.test(pathname);
  if (inExercises && item.href === routes.exercises) return true;
  if (inExercises && item.href === routes.subjects) return false;
  if (item.match === "exact") {
    if (pathname === item.href) return true;
  } else if (pathname === item.href || pathname.startsWith(`${item.href}/`)) {
    return true;
  }
  return (item.alsoActiveFor ?? []).some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
