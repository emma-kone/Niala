"use client";

import { isValidElement, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import { Check, Copy, CornerDownLeft } from "lucide-react";
import { confirmAction } from "@/components/notifications";
import { Button } from "@/components/ui/button";
import { ANSWER_CLASS, LabChat } from "@/components/lab-chat";

// Module d'assistant IA des laboratoires. Il ne dépend que de ses propriétés : le même composant sert
// à l'éditeur de code et au laboratoire SQL, et pourra servir à d'autres espaces de travail.

interface Props {
  endpoint: string;
  kind: "CODE" | "SQL";
  /** Code affiché dans l'éditeur au moment de la question. */
  getCode: () => string;
  /** L'exercice est en cours : l'assistant guide sans écrire la solution. */
  guided: boolean;
  /** Remplace le contenu de l'éditeur. */
  onInsert: (code: string) => void;
}

const QUICK_ACTIONS = {
  CODE: ["Explique mon code", "Pourquoi ai-je cette erreur ?", "Comment l'améliorer ?", "Quels cas limites tester ?"],
  SQL: ["Explique ma requête", "Pourquoi ai-je cette erreur ?", "Comment l'optimiser ?", "Explique-moi ce schéma"],
};

function textOf(node: ReactNode): string {
  if (typeof node === "string") return node;
  if (Array.isArray(node)) return node.map(textOf).join("");
  return isValidElement<{ children?: ReactNode }>(node) ? textOf(node.props.children) : "";
}

function CodeBlock({ children, onInsert }: { children: ReactNode; onInsert?: (code: string) => void }) {
  const [copied, setCopied] = useState(false);
  const code = textOf(children).replace(/\n$/, "");
  return (
    <div className="overflow-hidden rounded-lg border bg-background">
      <div className="flex justify-end gap-1 border-b px-1.5 py-1">
        <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px]" onClick={() => { void navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); }); }}>
          {copied ? <Check className="h-3 w-3" aria-hidden /> : <Copy className="h-3 w-3" aria-hidden />} {copied ? "Copié" : "Copier"}
        </Button>
        {onInsert && (
          <Button type="button" variant="ghost" size="sm" className="h-6 gap-1 px-2 text-[11px]" onClick={() => onInsert(code)}>
            <CornerDownLeft className="h-3 w-3" aria-hidden /> Insérer
          </Button>
        )}
      </div>
      <pre className="max-h-72 overflow-auto p-2 font-code text-xs">{children}</pre>
    </div>
  );
}

export function LabAssistantPanel({ endpoint, kind, getCode, guided, onInsert }: Props) {
  async function insert(code: string) {
    if (await confirmAction("Remplacer le contenu de l'éditeur par ce code ?", { confirmLabel: "Remplacer", danger: false })) onInsert(code);
  }

  return (
    <LabChat<{ text: string; guided: boolean }>
      endpoint={endpoint}
      context={() => ({ code: getCode() })}
      className="h-[480px]"
      title="Assistant IA du laboratoire"
      intro={guided ? "Exercice en cours : l'assistant vous guide sans écrire la solution." : "Il voit votre code et votre dernier résultat. Il peut expliquer, corriger et proposer du code."}
      quick={QUICK_ACTIONS[kind]}
      waiting="L'assistant lit votre code…"
      placeholder={kind === "SQL" ? "Posez une question sur votre requête…" : "Posez une question sur votre code…"}
      footnote="Ce que dit l'assistant reste à vérifier en exécutant votre code. Cette discussion n'est pas conservée."
      renderAnswer={(content, reply) => (
        <div className={ANSWER_CLASS}>
          <ReactMarkdown skipHtml components={{ pre: ({ children }) => <CodeBlock onInsert={reply && !reply.guided ? (c) => void insert(c) : undefined}>{children}</CodeBlock> }}>{content}</ReactMarkdown>
        </div>
      )}
    />
  );
}
