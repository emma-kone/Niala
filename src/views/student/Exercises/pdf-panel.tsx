"use client";

import { useState } from "react";
import { FileCheck2, FileDown, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { api, errText } from "@/services/api";
import type { PrintableExercise } from "@/server/services/exercises/printable";
import { cn } from "@/utils/cn";

/** Export de l'exercice en deux PDF : le sujet à compléter et le corrigé expliqué. */
export function PdfPanel({ exerciseId, highlight }: { exerciseId: string; highlight: boolean }) {
  const [busy, setBusy] = useState<"sujet" | "corrige" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function download(kind: "sujet" | "corrige") {
    setBusy(kind);
    setError(null);
    try {
      const [exercise, { printExercise }] = await Promise.all([api.get<PrintableExercise>(`/api/exercises/${exerciseId}/print${kind === "corrige" ? "?corrige=1" : ""}`), import("./exercise-sheet")]);
      printExercise(exercise);
    } catch (e) {
      setError(errText(e, "Le PDF n'a pas pu être préparé."));
    }
    setBusy(null);
  }

  return (
    <section aria-label="Version PDF" className={cn("mt-4 rounded-xl border bg-card p-4", highlight && "border-primary bg-primary/5")}>
      <h2 className="font-semibold">{highlight ? "Vos PDF sont prêts" : "Version PDF"}</h2>
      <p className="typo-meta mt-0.5">Dans la fenêtre qui s&apos;ouvre, choisissez « Enregistrer au format PDF ». Le corrigé contient les réponses et leurs explications.</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {([["sujet", "Sujet en PDF", FileDown], ["corrige", "Corrigé en PDF", FileCheck2]] as const).map(([kind, label, Icon]) => (
          <Button key={kind} variant={highlight && kind === "sujet" ? "default" : "outline"} className="gap-2" disabled={busy !== null} onClick={() => void download(kind)}>
            {busy === kind ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Icon className="h-4 w-4" aria-hidden />} {label}
          </Button>
        ))}
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
    </section>
  );
}
