"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { notify } from "@/components/notifications";
import { api, errText } from "@/services/api";
import { MEMORY_KINDS, isMemoryKind } from "@/server/domain/memory";

interface Memory {
  id: string;
  kind: string;
  content: string;
}

const MEMORY_KEY = ["memory"] as const;

/** Tout ce que Niala a retenu de l'étudiant : relire, effacer un souvenir ou tout effacer. */
export function MemoryList() {
  const qc = useQueryClient();
  const { data, error } = useQuery({ queryKey: MEMORY_KEY, queryFn: () => api.get<{ memories: Memory[] }>("/api/memory").then((r) => r.memories), staleTime: 0 });

  async function forget(id?: string) {
    try {
      await api.del(id ? `/api/memory/${id}` : "/api/memory");
      qc.setQueryData<Memory[]>(MEMORY_KEY, (list) => (id ? list?.filter((m) => m.id !== id) : []));
      notify({ title: id ? "Souvenir effacé" : "Mémoire effacée", variant: "success", durationMs: 2500 });
    } catch (e) {
      notify({ title: "Effacement impossible", description: errText(e, ""), variant: "error" });
    }
  }

  if (error) return <p role="alert" className="py-3.5 text-sm text-destructive">{errText(error, "Mémoire indisponible pour le moment.")}</p>;
  if (!data) return <Skeleton className="my-3 h-16 w-full rounded-2xl" />;
  if (!data.length) return <p className="typo-meta py-3.5">Niala n&apos;a encore rien retenu. Discutez avec l&apos;assistant : l&apos;essentiel apparaîtra ici.</p>;
  return (
    <div className="py-3.5">
      <ul className="space-y-1">
        {data.map((m) => (
          <li key={m.id} className="flex items-start justify-between gap-3 rounded-xl px-2 py-1.5 hover:bg-muted">
            <div className="min-w-0">
              <p className="text-sm break-words">{m.content}</p>
              {isMemoryKind(m.kind) && <p className="typo-meta">{MEMORY_KINDS[m.kind]}</p>}
            </div>
            <Button type="button" variant="ghost" size="icon" className="shrink-0" aria-label={`Effacer : ${m.content}`} onClick={() => void forget(m.id)}><Trash2 className="h-4 w-4" aria-hidden /></Button>
          </li>
        ))}
      </ul>
      <AlertDialog>
        <AlertDialogTrigger asChild><Button type="button" variant="outline" size="sm" className="mt-3">Tout effacer</Button></AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Effacer toute la mémoire de Niala ?</AlertDialogTitle>
            <AlertDialogDescription>Niala oubliera tout ce qui figure dans cette liste. Vos conversations et votre profil ne changent pas. Cette action est irréversible.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={() => void forget()}>Tout effacer</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
