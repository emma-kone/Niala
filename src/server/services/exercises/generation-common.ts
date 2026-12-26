import { z } from "zod";
import { foldText } from "@/server/ai/guard";
import type { BuiltQuestion, Slot } from "@/server/domain/exercise-model";
import { TYPE_LABEL } from "@/server/domain/exercise-types";

// Éléments communs aux trois façons de créer des questions : depuis un cours, librement, ou en complément.

/** Appels simultanés au service d'IA : plusieurs extraits sont traités en parallèle sans saturer le quota par minute. */
export const AI_CONCURRENCY = 4;
const MAX_SLOTS_PER_CALL = 8;

/** Source d'une question : passage d'un document de l'étudiant, ou page web (url). */
export interface QuestionRef {
  quote: string;
  page: number | null;
  documentId?: string;
  documentName?: string;
  subjectId?: string | null;
  url?: string;
}

export interface Accepted {
  slot: Slot;
  built: BuiltQuestion;
  explanation: string | null;
  refs: QuestionRef[];
  concepts: string[];
}

export const responseSchema = z.object({ questions: z.array(z.unknown()).max(40), insufficient: z.array(z.number().int()).max(40).catch([]) });

const FORMAT: Record<string, string> = {
  qcm_single: `{"type":"qcm_single","options":["…","…","…","…"],"correctIndex":0}  (3 à 5 propositions plausibles, UNE seule correcte)`,
  qcm_multiple: `{"type":"qcm_multiple","options":["…","…","…","…"],"correctIndexes":[0,2]}  (4 à 6 propositions, au moins une fausse)`,
  true_false: `{"type":"true_false","answer":true}  (énoncé = une affirmation)`,
  fill_choices: `{"type":"fill_choices","statement":"… ___ …","blanks":[{"options":["…","…","…"],"correctIndex":1}]}  (un "___" par trou, autant d'éléments dans blanks)`,
  fill_blank: `{"type":"fill_blank","statement":"… ___ …","blanks":[{"accepted":["réponse","variante"]}]}  (un "___" par trou)`,
  short_answer: `{"type":"short_answer","accepted":["réponse","variante acceptée"]}`,
  definition: `{"type":"definition","reference":"définition de référence","keyPoints":["point clé 1","point clé 2"]}  (statement = « Définissez … »)`,
  open: `{"type":"open","reference":"réponse modèle","criteria":["critère 1","critère 2"]}`,
  matching: `{"type":"matching","pairs":[{"left":"…","right":"…"},{"left":"…","right":"…"},{"left":"…","right":"…"}]}`,
  practical: `{"type":"practical","reference":"résolution modèle","criteria":["critère 1","critère 2"]}`,
  code: `{"type":"code","language":"python","starterCode":"…","referenceSolution":"…","criteria":["critère 1","critère 2"],"tests":[{"name":"cas simple","call":{"fn":"nom_de_la_fonction","args":[3,4]},"expected":7},{"name":"cas limite : liste vide","call":{"fn":"nom_de_la_fonction","args":[[]]},"expected":0,"edge":true}]}  (langage : python, javascript ou typescript ; la solution DÉFINIT la fonction appelée par les tests ; 3 à 6 tests dont au moins un cas limite ; "expected" = valeur JSON retournée. Alternative sans fonction : {"name":"…","stdin":"entrée","expected":"sortie exacte du programme
"}. Chaque "expected" doit être EXACTEMENT ce que produit la solution de référence.)`,
  sql: `{"type":"sql","setupSql":"CREATE TABLE … ; INSERT … (au moins 5 lignes réalistes)","referenceSql":"SELECT …","criteria":["critère 1","critère 2"],"ordered":false,"checks":[],"variants":[{"name":"table vide ou valeurs NULL","extraSql":"DELETE FROM … ;"}]}  (SQLite ; "ordered":true seulement si l'énoncé impose un ORDER BY ; "checks" = requêtes SELECT de contrôle de l'état final, seulement pour INSERT/UPDATE/DELETE/DDL ; "variants" = 1 à 2 jeux de données limites ajoutés après setupSql)`,
};

export const formatSpec = (slots: Slot[]) => [...new Set(slots.map((s) => s.type))].map((t) => `- ${t} (${TYPE_LABEL[t]}) : ${FORMAT[t]}`).join("\n");

/** Découpe une liste de créneaux en appels de taille raisonnable. */
export const inCalls = <T,>(list: T[]): T[][] => Array.from({ length: Math.ceil(list.length / MAX_SLOTS_PER_CALL) }, (_, n) => list.slice(n * MAX_SLOTS_PER_CALL, (n + 1) * MAX_SLOTS_PER_CALL));

export const missingSlots = (slots: Slot[], accepted: Accepted[]) => slots.filter((s) => !accepted.some((a) => a.slot.slot === s.slot));

/** Mots interrogatifs et de liaison : ils ne disent rien du sujet de la question. */
const COMMON_WORDS = /^(quel(le)?s?|comment|pourquoi|lorsque?|dans|pour|avec|cette|entre|selon|expliquez|decrivez|definissez)$/;
const words = (statement: string) => new Set((foldText(statement).match(/[a-z]{4,}|\d+/g) ?? []).filter((w) => !COMMON_WORDS.test(w)));
const digits = (w: Set<string>) => [...w].filter((x) => /^\d/.test(x)).sort().join();
/** Part de mots communs à partir de laquelle deux énoncés posent la même question. */
const SAME_QUESTION = 0.7;

/** Question déjà posée, à l'identique ou à peine reformulée. Deux énoncés aux nombres différents restent distincts (calculs). */
export const isRepeat = (statement: string, accepted: Pick<Accepted, "built">[], exactOnly = false) => accepted.some((a) => sameQuestion(statement, String(a.built.payload.statement), exactOnly));

export function sameQuestion(statement: string, other: string, exactOnly = false) {
  if (foldText(other) === foldText(statement)) return true;
  const [mine, theirs] = [words(statement), words(other)];
  if (exactOnly || digits(mine) !== digits(theirs)) return false;
  const shared = [...mine].filter((w) => theirs.has(w)).length;
  return shared / (mine.size + theirs.size - shared) >= SAME_QUESTION;
}

/** Énoncés déjà retenus, rappelés à l'IA pour qu'elle ne repose pas les mêmes questions. */
export const alreadyAsked = (accepted: Accepted[]) =>
  accepted.length ? `Questions déjà posées, à ne pas refaire ni reformuler :\n${accepted.map((a) => `- ${String(a.built.payload.statement).slice(0, 140)}`).join("\n")}\n\n` : "";
