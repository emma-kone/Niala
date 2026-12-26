import { OTHER_LEVEL } from "@/constants/academic";
import { MAX_SOURCE_DOCUMENTS, POINT_STEP, PROGRAMMING_TYPES, PRACTICE_TYPES, type CorrectionMode, type DIFFICULTIES, type ExerciseMode, type QuestionType } from "@/server/domain/exercise-types";
import type { ExerciseOptions } from "./types";

// Logique du formulaire « Créer un exercice », sans affichage : valeurs par défaut, contrôles et requête envoyée.

/** Ce que l'étudiant veut obtenir : tout le formulaire en découle. */
export type Goal = "course" | "similar" | "reproduce" | "free";
export type Scale = "10" | "20" | "100" | "custom";
export type Coverage = "all" | "sections" | "concepts" | "hard";
/** « same » : le niveau des anciens exercices. */
export type DifficultyChoice = (typeof DIFFICULTIES)[number] | "same";

export interface Source {
  id: string;
  name: string;
  ready: boolean;
  /** Sujet d'exercices (TD, examen) ou cours : détecté à l'ajout du document. */
  kind: "sheet" | "course";
}

/** null : l'étudiant n'a rien choisi, la valeur vient de ses réglages ou de l'objectif. */
export interface ExerciseForm {
  goal: Goal;
  request: string;
  sources: Source[];
  extras: Source[];
  title: string;
  count: string;
  difficulty: DifficultyChoice | null;
  asPdf: boolean;
  types: QuestionType[] | null;
  practice: number;
  coverage: Coverage | null;
  sectionIds: string[];
  conceptIds: string[];
  mode: ExerciseMode | null;
  scale: Scale;
  customScale: string;
  correction: CorrectionMode | null;
  keep: boolean;
}

const DEFAULT_TYPES: QuestionType[] = ["qcm_single", "true_false", "short_answer"];
/** Un TD joint au cours sert de modèle : ses questions rédigées et ses problèmes ne tiendraient pas dans un vrai ou faux. */
const TYPES_WITH_SHEET: QuestionType[] = ["qcm_single", "short_answer", "open", "practical"];

export const EMPTY_FORM: ExerciseForm = {
  goal: "course",
  request: "",
  sources: [],
  extras: [],
  title: "",
  count: "10",
  difficulty: null,
  asPdf: false,
  types: null,
  practice: 50,
  coverage: null,
  sectionIds: [],
  conceptIds: [],
  mode: null,
  scale: "20",
  customScale: "15",
  correction: null,
  keep: true,
};

export interface FormContext {
  defaultMode?: ExerciseMode;
  defaultCorrection?: CorrectionMode;
  maxQuestions: number;
  /** Analyse du cours, quand il est seul : ses sections et ses notions peuvent être choisies. */
  analysis: ExerciseOptions | null;
  /** Classe ou filière du profil : tient lieu de niveau d'études. */
  field?: string | null;
  uploading: boolean;
}

/** Valeurs effectives : choix de l'étudiant, sinon réglages, dans les limites de l'objectif. */
export function resolveForm(f: ExerciseForm, ctx: FormContext) {
  const mode = f.mode ?? ctx.defaultMode ?? "personnalise";
  const wanted = f.coverage ?? (mode === "revision" ? "hard" : "all");
  const coverage: Coverage = f.sources.length === 1 && (wanted !== "hard" || ctx.analysis?.concepts.length) ? wanted : "all";
  const types = f.types ?? (f.goal === "course" && f.extras.some((s) => s.kind === "sheet") ? TYPES_WITH_SHEET : DEFAULT_TYPES);
  const hasTheory = types.some((t) => !PRACTICE_TYPES.includes(t));
  return {
    mode,
    coverage,
    types,
    hasTheory,
    difficulty: f.goal === "similar" ? (f.difficulty ?? "same") : f.difficulty === "same" || !f.difficulty ? "progressive" : f.difficulty,
    correction: mode === "examen" ? "final" : (f.correction ?? ctx.defaultCorrection ?? "final"),
    total: Number(f.scale === "custom" ? f.customScale.replace(",", ".") : f.scale),
    count: Number(f.count),
    practicePercent: hasTheory ? f.practice : 100,
    /** Types au choix : seulement quand l'IA invente la forme des questions. */
    choosesTypes: f.goal === "course" || f.goal === "free",
  } as const;
}

const NO_SOURCE: Record<Exclude<Goal, "free">, string> = {
  course: "Ajoutez au moins un cours.",
  similar: "Ajoutez au moins un fichier contenant d'anciens exercices.",
  reproduce: "Ajoutez le fichier de l'exercice à refaire.",
};

/** Ce qui manque ou ne va pas ; `option` : le champ concerné se trouve dans « Plus d'options ». */
export function formProblems(f: ExerciseForm, ctx: FormContext): { message: string; option?: boolean }[] {
  const v = resolveForm(f, ctx);
  const documents = f.goal === "free" ? [] : [...f.sources, ...(f.goal === "course" ? f.extras : [])];
  const p: { message: string; option?: boolean }[] = [];
  if (ctx.uploading) p.push({ message: "Un fichier est encore en cours de lecture : patientez un instant." });
  else if (f.goal !== "free" && !f.sources.length) p.push({ message: NO_SOURCE[f.goal] });
  if (f.goal === "free" && f.request.trim().length < 3) p.push({ message: "Décrivez ce que vous voulez travailler." });
  if (documents.some((s) => !s.ready)) p.push({ message: "Retirez les documents dont le texte n'a pas pu être extrait." });
  if (documents.length > MAX_SOURCE_DOCUMENTS) p.push({ message: `${MAX_SOURCE_DOCUMENTS} documents maximum en tout.` });

  const countOk = Number.isInteger(v.count) && v.count >= 1;
  if (f.goal !== "reproduce") {
    if (!countOk) p.push({ message: "Indiquez un nombre de questions." });
    else if (v.count > ctx.maxQuestions) p.push({ message: `Maximum ${ctx.maxQuestions} questions.` });
  }
  if (!Number.isFinite(v.total) || v.total <= 0 || v.total > 100) p.push({ message: "Indiquez un barème entre 0,25 et 100 points.", option: true });
  else if (Math.abs(v.total / POINT_STEP - Math.round(v.total / POINT_STEP)) > 1e-9) p.push({ message: "Le barème doit être un multiple de 0,25.", option: true });
  else if (f.goal !== "reproduce" && countOk && v.total / POINT_STEP < v.count) p.push({ message: "Barème trop petit : 0,25 point minimum par question.", option: true });

  if (v.choosesTypes && !v.types.length) p.push({ message: "Choisissez au moins un type de question.", option: true });
  if (f.goal === "course" && v.coverage === "sections" && !f.sectionIds.length) p.push({ message: "Choisissez au moins une section.", option: true });
  if (f.goal === "course" && v.coverage === "concepts" && !f.conceptIds.length) p.push({ message: "Choisissez au moins une notion.", option: true });
  return p;
}

/** Adresse et contenu de la requête de création, selon l'objectif. */
export function exerciseRequest(f: ExerciseForm, ctx: FormContext): { url: string; body: Record<string, unknown> } {
  const v = resolveForm(f, ctx);
  const request = f.request.trim();
  const ids = f.sources.map((s) => s.id);
  const common = { title: f.title.trim() || undefined, totalPoints: v.total, correctionMode: v.correction, mode: v.mode, saved: f.keep };
  const focus = request ? { focus: request.slice(0, 300) } : {};
  const generation = { ...common, questionCount: v.count, types: v.types, difficulty: v.difficulty, ...(v.types.some((t) => PROGRAMMING_TYPES.includes(t)) ? { practicePercent: v.practicePercent } : {}) };
  switch (f.goal) {
    case "reproduce":
      return { url: "/api/exercises/import", body: { ...common, documentId: ids[0], documentIds: ids } };
    case "similar":
      return { url: "/api/exercises", body: { ...common, ...focus, source: "similar", documentIds: ids, questionCount: v.count, ...(v.difficulty === "same" ? {} : { difficulty: v.difficulty }) } };
    case "free":
      return { url: "/api/exercises", body: { ...generation, source: "free", subject: request.slice(0, 120), chapter: request.slice(0, 200), level: OTHER_LEVEL, levelOther: ctx.field?.trim() || "Non précisé" } };
    case "course":
      return {
        url: "/api/exercises",
        body: {
          ...generation,
          ...focus,
          documentId: ids[0],
          documentIds: ids,
          ...(f.extras.length ? { extraIds: f.extras.map((s) => s.id) } : {}),
          coverage: { mode: v.coverage, ...(v.coverage === "sections" ? { sectionIds: f.sectionIds } : {}), ...(v.coverage === "concepts" ? { conceptIds: f.conceptIds } : {}) },
        },
      };
  }
}
