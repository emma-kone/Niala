"use client";

import ReactMarkdown from "react-markdown";
import { Check, Wand2 } from "lucide-react";
import type { Diagram } from "@/server/domain/diagram";
import { Button } from "@/components/ui/button";
import { ANSWER_CLASS, LabChat } from "@/features/lab-assistant/lab-chat";

// Discussion avec l'assistant du laboratoire de diagrammes. À chaque question, il reçoit le diagramme tel qu'il est
// affiché et la sélection en cours ; il peut répondre par une proposition de diagramme que l'étudiant applique d'un clic
// (et annule avec Ctrl+Z).

interface Reply {
  text: string;
  proposal: Diagram | null;
  applied?: boolean;
}

interface Props {
  workspaceId: string;
  /** Clé de session : la discussion est retrouvée en revenant au diagramme après avoir changé de module. */
  storageKey?: string;
  kind: Diagram["kind"];
  getDiagram: () => Diagram;
  getSelection: () => string[];
  hasSubject: boolean;
  onApply: (d: Diagram) => void;
}

const QUICK = {
  mcd: ["Construis le MCD à partir du sujet", "Vérifie mon MCD", "Explique les cardinalités de mon schéma", "Donne-moi un indice sans la solution"],
  uml: ["Construis le diagramme à partir du sujet", "Vérifie mon diagramme de classes", "Héritage, composition ou association ici ?", "Donne-moi un indice sans la solution"],
};

function summary(before: Diagram, after: Diagram) {
  const ids = new Set(before.nodes.map((n) => n.id));
  const afterIds = new Set(after.nodes.map((n) => n.id));
  const added = after.nodes.filter((n) => !ids.has(n.id)).length;
  const removed = before.nodes.filter((n) => !afterIds.has(n.id)).length;
  const parts = [`${after.nodes.length} élément(s), ${after.links.length} lien(s)`];
  if (added) parts.push(`${added} ajouté(s)`);
  if (removed) parts.push(`${removed} retiré(s)`);
  return parts.join(" · ");
}

function Proposal({ proposal, applied, getDiagram, onApply }: { proposal: Diagram; applied?: boolean; getDiagram: () => Diagram; onApply: () => void }) {
  return (
    <div className="mt-2 rounded-lg border bg-background p-2">
      <p className="text-xs font-medium">Proposition de diagramme</p>
      <p className="text-[11px] text-muted-foreground">{summary(getDiagram(), proposal)}</p>
      <Button size="sm" className="mt-2 h-7 gap-1 text-xs" disabled={applied} onClick={onApply}>
        {applied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Wand2 className="h-3.5 w-3.5" aria-hidden />} {applied ? "Appliquée (Ctrl+Z pour annuler)" : "Appliquer au diagramme"}
      </Button>
    </div>
  );
}

export function DiagramAssistant({ workspaceId, storageKey, kind, getDiagram, getSelection, hasSubject, onApply }: Props) {
  return (
    <LabChat<Reply>
      endpoint={`/api/labs/${workspaceId}/diagram-assistant`}
      context={() => ({ diagram: getDiagram(), selection: getSelection() })}
      storageKey={storageKey}
      className="h-full min-h-[420px]"
      title="Assistant de modélisation"
      intro={`Il voit votre diagramme, ce que vous avez sélectionné${hasSubject ? " et le sujet de l'exercice" : ""}. Il explique, vérifie, et peut proposer des modifications que vous appliquez d'un clic.`}
      quick={QUICK[kind].filter((q) => hasSubject || !q.includes("sujet"))}
      waiting="L'assistant regarde votre diagramme…"
      placeholder="Ex. : ajoute une entité Professeur, ou pourquoi 1,n ici ?"
      footnote="Une modélisation se discute : vérifiez les propositions avant de les garder. Cette discussion est gardée jusqu'à la fermeture de l'onglet."
      renderAnswer={(content, reply, update) => (
        <>
          <div className={`${ANSWER_CLASS} [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:bg-background [&_pre]:p-2 [&_pre]:text-xs [&_table]:text-xs`}><ReactMarkdown skipHtml>{content}</ReactMarkdown></div>
          {reply?.proposal && <Proposal proposal={reply.proposal} applied={reply.applied} getDiagram={getDiagram} onApply={() => { onApply(reply.proposal!); update?.({ applied: true }); }} />}
        </>
      )}
    />
  );
}
