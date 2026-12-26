import { z } from "zod";
import { db } from "@/server/core/db";
import { ApiHttpError } from "@/server/core/api-helpers";
import { quoteInText } from "@/server/ai/guard";
import type { QuestionType } from "@/server/domain/exercise-types";
import { buildQuestion, rawQuestionSchema, semanticProblem, type BuiltQuestion, type RawQuestion } from "@/server/domain/exercise-model";
import { loadVersionPages } from "@/server/services/analysis/analysis-service";
import { getStorage } from "@/server/storage";

// ─────────────────────────────────────────────────────────────────────────────
// Lecture des sujets d'exercices (TD, devoirs, examens), commune à leur reproduction (import.ts) et à la création de
// nouveaux exercices sur leur modèle (similar.ts). Un PDF scanné est transmis tel quel au modèle, qui le lit directement.
// ─────────────────────────────────────────────────────────────────────────────

const WINDOW_CHARS = 30_000;
const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const MIN_TEXT_CHARS = 200;

/** Champs attendus de l'IA pour chaque type de question d'un sujet. */
export const SHEET_FORMATS = `- qcm_single : "options":[…3 à 5…],"correctIndex":0
- qcm_multiple : "options":[…4 à 6…],"correctIndexes":[0,2]
- true_false : "answer":true
- fill_blank : statement avec "___" pour chaque trou, "blanks":[{"accepted":["réponse"]}]
- short_answer : "accepted":["réponse","variante"]
- open : "reference":"réponse modèle","criteria":["critère 1","critère 2"]
- practical : "reference":"résolution modèle (calcul, démonstration, étapes)","criteria":["critère 1","critère 2"]
- code : "language":"python|javascript|typescript","starterCode":"","referenceSolution":"…","criteria":["…","…"],"tests":[]
- sql : "setupSql":"CREATE TABLE … ; INSERT …","referenceSql":"SELECT …","criteria":["…","…"],"ordered":false,"checks":[],"variants":[]`;

const questionMeta = z.object({ label: z.string().trim().max(24).optional().catch(undefined), points: z.number().positive().max(100).optional().catch(undefined), fromDocument: z.boolean().catch(false) });
const exerciseSchema = z.object({ title: z.string().trim().max(200).optional().catch(undefined), instructions: z.string().trim().max(4000).optional().catch(undefined), context: z.string().trim().max(12000).optional().catch(undefined), questions: z.array(z.unknown()).max(60) });
export const sheetResponseSchema = z.object({ found: z.boolean().catch(true), exercises: z.array(exerciseSchema).max(30) });
export type SheetExercise = z.infer<typeof exerciseSchema>;

export interface SheetQuestion {
  slot: { slot: number; type: QuestionType; difficulty: "facile" | "moyenne" | "difficile" };
  built: BuiltQuestion;
  explanation: string | null;
  refs: { quote: string; page: number | null; documentId: string; documentName: string; subjectId: string | null }[];
  concepts: string[];
  weight: number;
  fromDocument: boolean;
}

/** Charge les sujets choisis, découpés en parties lisibles en un appel, dans l'ordre des documents. */
export async function loadSheets(userId: string, documentIds: string[]) {
  const found = await db.document.findMany({ where: { id: { in: documentIds }, userId }, include: { currentVersion: true } });
  if (found.length !== documentIds.length) throw new ApiHttpError("Document introuvable.", 404);
  const several = documentIds.length > 1;
  return Promise.all(
    documentIds.map(async (id) => {
      const doc = found.find((d) => d.id === id)!;
      const version = doc.currentVersion;
      const label = several ? `« ${doc.name} »` : "ce document";
      if (!version) throw new ApiHttpError(`Le contenu de ${label} est indisponible.`, 409);
      const pages = ["READY", "PARTIAL"].includes(version.extractStatus) ? await loadVersionPages(userId, version.id) : [];
      const fullText = pages.map((p) => p.text).join("\n");
      const compact = fullText.replace(/\s/g, "").length;
      const scanned = doc.type === "pdf" && (compact < MIN_TEXT_CHARS || version.extractStatus === "PARTIAL");
      if (compact < MIN_TEXT_CHARS && !scanned) throw new ApiHttpError(`${several ? label : "Ce document"} ne contient pas assez de texte lisible pour y retrouver des exercices.`, 409);

      let attachment: { mime: string; data: string } | undefined;
      if (scanned) {
        if (!version.storageKey) throw new ApiHttpError("Le fichier d'origine est indisponible.", 409);
        const file = await getStorage().read(version.storageKey);
        if (file.length > MAX_ATTACHMENT_BYTES) throw new ApiHttpError(`${several ? label : "Ce PDF scanné"} est trop volumineux pour être lu (15 Mo maximum).`, 413);
        attachment = { mime: "application/pdf", data: file.toString("base64") };
      }

      const windows: string[] = [];
      if (attachment) windows.push(fullText.slice(0, WINDOW_CHARS));
      else {
        let current = "";
        for (const p of pages) {
          if (current && current.length + p.text.length > WINDOW_CHARS) {
            windows.push(current);
            current = "";
          }
          current += `${p.page ? `\n[Page ${p.page}]\n` : "\n"}${p.text}`;
        }
        if (current.trim()) windows.push(current);
      }
      return { doc, version, pages, fullText, attachment, windows };
    })
  );
}
export type SheetSource = Awaited<ReturnType<typeof loadSheets>>[number];

/** Titre par défaut : nom du sujet, et nombre d'autres documents. */
export const sheetsTitle = (sources: SheetSource[]) => {
  const others = sources.length - 1;
  return others ? `${sources[0].doc.name.slice(0, 120)} et ${others} autre${others > 1 ? "s" : ""}` : sources[0].doc.name;
};

/** Question proposée par l'IA, ou null si elle est mal formée ou incohérente. */
export function parseSheetQuestion(raw: unknown, slot: number): RawQuestion | null {
  const p = rawQuestionSchema.safeParse({ ...(raw as object), slot, concepts: (raw as { concepts?: unknown } | null)?.concepts ?? [] });
  const problem = p.success ? semanticProblem(p.data) : p.error.issues.map((i) => `${i.path.join(".")} : ${i.message}`).join(" ; ");
  if (!problem) return p.data!;
  console.info("[exercise.sheet] question refusée", (raw as { type?: unknown } | null)?.type, problem);
  return null;
}

/** Question validée, rattachée à son exercice (consigne et données communes) et au passage du sujet dont elle vient. */
export function toSheetQuestion(q: RawQuestion, raw: unknown, exercise: SheetExercise, group: number, source: SheetSource, difficulty: SheetQuestion["slot"]["difficulty"] = "moyenne"): SheetQuestion {
  const meta = questionMeta.parse(raw);
  const built = buildQuestion(q);
  Object.assign(built.payload, { rich: true, label: meta.label ?? null, group: { index: group, title: exercise.title ?? `Exercice ${group}`, instructions: exercise.instructions ?? null, context: exercise.context ?? null } });
  const { quote } = q.source;
  return {
    slot: { slot: q.slot, type: q.type, difficulty },
    built,
    explanation: q.explanation ?? null,
    refs: [{ quote, page: source.pages.find((p) => quoteInText(quote, p.text))?.page ?? null, documentId: source.doc.id, documentName: source.doc.name, subjectId: source.doc.subjectId }],
    concepts: q.concepts,
    weight: meta.points ?? 1,
    fromDocument: meta.fromDocument,
  };
}
