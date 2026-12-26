import { z } from "zod";
import { db } from "@/server/core/db";
import { ApiHttpError } from "@/server/core/api-helpers";
import { isAiConfigured } from "@/server/ai/provider";
import { generateStructured } from "@/server/ai/structured";
import { UNTRUSTED_RULES, wrapUntrusted } from "@/server/ai/guard";
import { printedAnswer, type PrintedAnswer } from "@/server/domain/exercise-answer";
import type { QuestionType } from "@/server/domain/exercise-types";
import { languageLabel, type ContentLang } from "@/server/domain/language";
import type { QuestionRef } from "./generation-common";

// Sujet et corrigé imprimables (PDF). Le sujet ne contient jamais les réponses.

export interface PrintableQuestion {
  position: number;
  type: QuestionType;
  points: number;
  payload: Record<string, unknown>;
  correction?: PrintedAnswer & { explanation: string | null; refs: QuestionRef[] };
}
export interface PrintableExercise {
  title: string;
  subject: string | null;
  totalPoints: number;
  questions: PrintableQuestion[];
}

const explanationsSchema = z.object({ explanations: z.array(z.object({ position: z.number().int(), text: z.string().trim().min(10).max(1500) })).max(100) });
const EXPLAIN_SYSTEM = `Tu es un enseignant. Pour chaque question, la bonne réponse est déjà établie : explique en 2 à 4 phrases POURQUOI elle est correcte, sans la modifier.
${UNTRUSTED_RULES}
Formules : notation LaTeX entre $…$.
Réponse : {"explanations":[{"position":<n>,"text":"..."}]}`;

/** Rédige les explications absentes et les enregistre. Sans IA disponible, le corrigé est rendu avec ce qui existe. */
async function writeMissingExplanations(userId: string, language: string, missing: { id: string; position: number; statement: unknown; answer: PrintedAnswer }[]): Promise<Map<number, string>> {
  if (!missing.length || !isAiConfigured()) return new Map();
  try {
    const user = `Langue : ${language}.\n${wrapUntrusted("questions", JSON.stringify(missing.map(({ position, statement, answer }) => ({ position, statement, answer }))))}`;
    const { data } = await generateStructured({ userId, op: "exercise.explain", promptVersion: "exercise-explain-v1", system: EXPLAIN_SYSTEM, user, schema: explanationsSchema, maxTokens: 8000, temperature: 0.2, timeoutMs: 60_000 });
    const written = new Map(data.explanations.map((e) => [e.position, e.text]));
    await Promise.all(missing.flatMap((q) => (written.has(q.position) ? [db.question.updateMany({ where: { id: q.id, userId }, data: { explanation: written.get(q.position) } })] : [])));
    return written;
  } catch (e) {
    console.warn("[exercise.explain]", e instanceof Error ? e.message : e);
    return new Map();
  }
}

export async function getPrintable(userId: string, id: string, withCorrection: boolean): Promise<PrintableExercise> {
  const e = await db.exercise.findFirst({ where: { id, userId }, include: { questions: { orderBy: { position: "asc" } }, subject: { select: { name: true } } } });
  if (!e) throw new ApiHttpError("Exercice introuvable.", 404);
  const questions = e.questions.map((q) => ({ ...q, type: q.type as QuestionType, payload: q.payload as Record<string, unknown> }));
  const base = { title: e.title, subject: e.subject?.name ?? null, totalPoints: e.totalPoints };
  const statementOf = ({ position, type, points, payload }: (typeof questions)[number]) => ({ position, type, points, payload });
  if (!withCorrection) return { ...base, questions: questions.map(statementOf) };

  const answers = new Map(questions.map((q) => [q.position, printedAnswer(q.type, q.payload, q.answerKey as Record<string, unknown>)]));
  const missing = questions.filter((q) => !q.explanation).map((q) => ({ id: q.id, position: q.position, statement: q.payload.statement, answer: answers.get(q.position)! }));
  const written = await writeMissingExplanations(userId, languageLabel((e.language ?? "fr") as ContentLang), missing);
  return {
    ...base,
    questions: questions.map((q) => ({
      ...statementOf(q),
      correction: { ...answers.get(q.position), explanation: q.explanation ?? written.get(q.position) ?? null, refs: (q.sourceRefs ?? []) as unknown as QuestionRef[] },
    })),
  };
}
