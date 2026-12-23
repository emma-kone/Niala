import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { SubjectIcon } from "@/components/subject-icon";
import { TabLinks } from "@/components/tab-links";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes } from "@/constants/routes";

/** Onglets d'une matière. Chaque onglet n'apparaît que lorsque sa fonctionnalité existe réellement. */
export function SubjectTabs({ subjectId, active }: { subjectId: string; active: "files" | "notes" | "maps" | "exercises" }) {
  const tabs = [
    { id: "files", label: "Fichiers", href: routes.subject(subjectId) },
    { id: "notes", label: "Notes", href: `${routes.subject(subjectId)}/notes` },
    { id: "maps", label: "Cartes", href: `${routes.subject(subjectId)}/cartes` },
    { id: "exercises", label: "Exercices", href: `${routes.subject(subjectId)}/exercices` },
  ];
  return <TabLinks label="Sections de la matière" tabs={tabs} active={active} />;
}

export interface SubjectHead {
  name: string;
  color: string;
  icon?: string | null;
}

/** Haut des pages d'une matière : fil d'Ariane, nom et onglets. */
export function SubjectHeader({ subjectId, subject, active }: { subjectId: string; subject: SubjectHead | null; active: "notes" | "maps" | "exercises" }) {
  return (
    <>
      <nav aria-label="Fil d'Ariane" className="mb-1 flex items-center gap-1 text-sm text-muted-foreground">
        <Link href={routes.subjects} className="hover:text-foreground">Mes matières</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden />
        <Link href={routes.subject(subjectId)} className="hover:text-foreground">{subject?.name ?? "…"}</Link>
      </nav>
      <h1 className="typo-h1 mb-5 flex items-center gap-3">
        {subject && <SubjectIcon icon={subject.icon} name={subject.name} color={subject.color} />}
        {subject?.name ?? <Skeleton className="h-8 w-48" />}
      </h1>
      <SubjectTabs subjectId={subjectId} active={active} />
    </>
  );
}

export function SubjectNotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-16 text-center">
      <h1 className="typo-h2">Matière introuvable</h1>
      <Button asChild variant="outline" className="mt-6"><Link href={routes.subjects}>Mes matières</Link></Button>
    </div>
  );
}
