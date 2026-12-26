"use client";

import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { letterOf } from "@/server/domain/exercise-answer";
import { TYPE_LABEL, type QuestionType } from "@/server/domain/exercise-types";
import type { PrintableExercise, PrintableQuestion } from "@/server/services/exercises/printable";
import { numberQuestions } from "@/server/domain/exercise-numbering";
import { htmlToPdf } from "@/utils/html-to-pdf";
import type { GeneratedPdf } from "@/components/pdf/pdf-dialog";
import RichText from "./rich-text";
import { fmtPoints } from "./types";

// Sujet et corrigé au format PDF. Chargé à la demande : le rendu des formules reste hors du paquet commun.

type Opt = { id: string; label: string };
type Group = { index: number; title: string; instructions: string | null; context: string | null };

/** Lignes laissées sur le sujet pour écrire la réponse. */
const ANSWER_LINES: Partial<Record<QuestionType, number>> = { short_answer: 1, definition: 3, open: 6, practical: 8, code: 10, sql: 6 };
const BLANK = "……………………";

const Text = ({ rich, text }: { rich: boolean; text: string }) => (rich ? <RichText text={text} /> : <p style={{ whiteSpace: "pre-wrap" }}>{text}</p>);
const Code = ({ children }: { children: string }) => <pre><code>{children}</code></pre>;

function Statement({ q }: { q: PrintableQuestion }) {
  const p = q.payload;
  const options = q.type === "true_false" ? [{ id: "v", label: "Vrai" }, { id: "f", label: "Faux" }] : ((p.options ?? []) as Opt[]);
  const choices = ((p.blanks ?? []) as { options?: string[] }[]).filter((b) => b.options);
  const left = (p.left ?? []) as Opt[];
  const right = (p.right ?? []) as Opt[];
  return (
    <>
      <Text rich={p.rich === true} text={String(p.statement ?? "").replace(/_{3,}/g, BLANK)} />
      {options.map((o, i) => <p key={o.id}>☐ {q.type === "true_false" ? "" : `${letterOf(i)}. `}{o.label}</p>)}
      {choices.map((b, i) => <p key={i}>Propositions{choices.length > 1 ? ` (trou ${i + 1})` : ""} : {b.options!.join(" / ")}</p>)}
      {left.length > 0 && (
        <table>
          <tbody>{left.map((l, i) => <tr key={l.id}><td>{i + 1}. {l.label}</td><td>{right[i] && `${letterOf(i)}. ${right[i].label}`}</td></tr>)}</tbody>
        </table>
      )}
      {typeof p.setupSql === "string" && p.setupSql && <Code>{p.setupSql}</Code>}
      {typeof p.starterCode === "string" && p.starterCode && <Code>{p.starterCode}</Code>}
    </>
  );
}

function Correction({ q }: { q: PrintableQuestion }) {
  const c = q.correction!;
  const rich = q.payload.rich === true;
  return (
    <blockquote>
      <p><strong>Réponse</strong></p>
      {c.text && <div style={{ whiteSpace: "pre-line" }}><Text rich={rich && !c.text.includes("\n")} text={c.text} /></div>}
      {c.code && <Code>{c.code}</Code>}
      {!!c.points?.length && <><p><strong>Éléments attendus</strong></p><ul>{c.points.map((x) => <li key={x}>{x}</li>)}</ul></>}
      {c.explanation && <><p><strong>Explication</strong></p><Text rich={rich} text={c.explanation} /></>}
      {c.refs.map((r, i) => <p key={i}><em>Source : « {r.quote} » {[r.documentName, r.page && `p. ${r.page}`, r.url].filter(Boolean).join(", ")}</em></p>)}
    </blockquote>
  );
}

function Sheet({ exercise }: { exercise: PrintableExercise }) {
  const corrected = exercise.questions.some((q) => q.correction);
  const numbers = numberQuestions(exercise.questions);
  return (
    <>
      <p>{[exercise.subject, `${exercise.questions.length} question${exercise.questions.length > 1 ? "s" : ""}`, `${fmtPoints(exercise.totalPoints)} points`].filter(Boolean).join(" · ")}</p>
      {!corrected && <p>Nom : {BLANK}{BLANK} Date : {BLANK}</p>}
      {exercise.questions.map((q, i) => {
        const group = q.payload.group as Group | undefined;
        const opens = group && group.index !== (exercise.questions[i - 1]?.payload.group as Group | undefined)?.index;
        return (
          <section key={q.position}>
            {opens && <><h2>{group.title}</h2>{group.instructions && <RichText text={group.instructions} />}{group.context && <RichText text={group.context} />}</>}
            <h3>Question {numbers.get(q.position)!.number} <small>({TYPE_LABEL[q.type]}, {fmtPoints(q.points)} pt{q.points > 1 ? "s" : ""})</small></h3>
            <Statement q={q} />
            {q.correction ? <Correction q={q} /> : Array.from({ length: ANSWER_LINES[q.type] ?? 0 }, (_, n) => <div key={n} className="niala-answer-line" />)}
          </section>
        );
      })}
    </>
  );
}

/** Fabrique le PDF du sujet ou du corrigé. */
export async function exercisePdf(exercise: PrintableExercise): Promise<GeneratedPdf> {
  const host = document.createElement("div");
  const root = createRoot(host);
  flushSync(() => root.render(<Sheet exercise={exercise} />));
  const corrected = exercise.questions.some((q) => q.correction);
  const html = host.innerHTML;
  root.unmount();
  const title = `${exercise.title} — ${corrected ? "Corrigé" : "Sujet"}`;
  return { title, blob: await htmlToPdf(title, html) };
}
