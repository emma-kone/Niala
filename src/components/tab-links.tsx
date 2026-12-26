import Link from "next/link";
import { routes } from "@/constants/routes";
import { cn } from "@/utils/cn";

interface Tab {
  id: string;
  label: string;
  href: string;
}

/** Onglets de navigation : chaque onglet est une vraie page. */
export function TabLinks({ label, tabs, active }: { label: string; tabs: Tab[]; active: string }) {
  return (
    <nav aria-label={label} className="mb-5 flex gap-1 overflow-x-auto border-b">
      {tabs.map((t) => (
        <Link
          key={t.id}
          href={t.href}
          aria-current={active === t.id ? "page" : undefined}
          className={cn("-mb-px whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium transition-colors", active === t.id ? "border-primary text-foreground" : "border-transparent text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

const PRACTICE_TABS: Tab[] = [
  { id: "exercises", label: "Exercices", href: routes.exercises },
  { id: "progress", label: "Progression", href: routes.progress },
  { id: "labs", label: "Labos", href: routes.code },
];

/** Les trois volets de « S'exercer ». */
export const PracticeTabs = ({ active }: { active: "exercises" | "progress" | "labs" }) => <TabLinks label="Sections de S'exercer" tabs={PRACTICE_TABS} active={active} />;

const LABS = [
  { id: "CODE", label: "Code", href: routes.code },
  { id: "SQL", label: "SQL", href: routes.sql },
  // « ?liste=1 » : la liste des diagrammes, sans rouvrir d'office le dernier.
  { id: "DIAGRAM", label: "Diagrammes", href: `${routes.diagrams}?liste=1` },
];

/** En-tête des labos : les volets de « S'exercer », puis le choix du labo. */
export function LabTabs({ active }: { active: "CODE" | "SQL" | "DIAGRAM" }) {
  return (
    <>
      <PracticeTabs active="labs" />
      <nav aria-label="Choix du labo" className="mb-5 inline-flex gap-1 rounded-full bg-muted/60 p-1">
        {LABS.map((l) => (
          <Link key={l.id} href={l.href} aria-current={active === l.id ? "page" : undefined} className={cn("rounded-full px-4 py-1.5 text-sm font-medium transition-colors", active === l.id ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground")}>{l.label}</Link>
        ))}
      </nav>
    </>
  );
}
