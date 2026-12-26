import type { QuestionType } from "./exercise-types";

/** Réponse d'une question mise en forme pour le corrigé imprimable. */
export interface PrintedAnswer {
  text?: string;
  code?: string;
  /** Points clés ou critères de notation. */
  points?: string[];
}

type Opt = { id: string; label: string };
const list = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const optional = (v: unknown) => (typeof v === "string" && v.trim() ? v : undefined);

/** Lettre d'une proposition : A, B, C… (même repère sur le sujet et sur le corrigé). */
export const letterOf = (i: number) => String.fromCharCode(65 + i);

export function printedAnswer(type: QuestionType, payload: Record<string, unknown>, key: Record<string, unknown>): PrintedAnswer {
  switch (type) {
    case "qcm_single":
    case "qcm_multiple":
      return { text: list<Opt>(payload.options).flatMap((o, i) => (list<string>(key.correct).includes(o.id) ? [`${letterOf(i)}. ${o.label}`] : [])).join("\n") };
    case "true_false":
      return { text: key.answer ? "Vrai" : "Faux" };
    case "fill_choices":
    case "fill_blank": {
      const answers = (key.answers ?? {}) as Record<string, string | string[]>;
      const blanks = list<{ id: string }>(payload.blanks);
      return { text: blanks.map((b, i) => `${blanks.length > 1 ? `Trou ${i + 1} : ` : ""}${[answers[b.id] ?? []].flat().join(" ou ")}`).join("\n") };
    }
    case "short_answer":
      return { text: list<string>(key.accepted).join(" ou ") };
    case "matching": {
      const pairs = (key.pairs ?? {}) as Record<string, string>;
      const right = list<Opt>(payload.right);
      return { text: list<Opt>(payload.left).map((l, i) => { const j = right.findIndex((r) => r.id === pairs[l.id]); return `${i + 1} → ${letterOf(j)} : ${l.label} — ${right[j]?.label ?? ""}`; }).join("\n") };
    }
    case "code":
    case "sql":
      return { code: optional(key.reference), points: list<string>(key.criteria) };
    default: // définition, question ouverte, exercice pratique
      return { text: optional(key.reference), points: list<string>(key.keyPoints ?? key.criteria) };
  }
}
