import type { z } from "zod";
import { AiQuotaError, AiUnavailableError } from "@/server/ai/provider";
import { UNTRUSTED_RULES, quoteInText, repairQuote, wrapUntrusted } from "@/server/ai/guard";
import { generateStructured } from "@/server/ai/structured";
import { WebSearchUnavailableError, searchWeb, type WebResult } from "@/server/ai/web-search";
import { buildQuestion, rawQuestionSchema, semanticProblem, type Slot } from "@/server/domain/exercise-model";
import { PRACTICE_TYPES, type QuestionType } from "@/server/domain/exercise-types";
import { runPool } from "@/utils/concurrency";
import { AI_CONCURRENCY, alreadyAsked, formatSpec, inCalls, isRepeat, missingSlots, responseSchema, type Accepted } from "./generation-common";

// ─────────────────────────────────────────────────────────────────────────────
// Complément : quand le cours ne suffit pas à atteindre le nombre de questions demandé, les questions manquantes sont
// écrites à partir de sources web et, à défaut, de connaissances établies, sans quitter le thème du cours.
// L'origine de chaque question reste visible : page web citée, ou aucune source.
// ─────────────────────────────────────────────────────────────────────────────

const PROMPT_VERSION = "exercise-complement-v1";
const ROUNDS = 4;
/** Premiers tours réservés aux sources web ; les connaissances générales ne servent qu'ensuite. */
const WEB_ROUNDS = 2;
/** Au-delà, aucun nouveau tour : la route doit répondre avant sa durée maximale (300 s). */
const TIME_BUDGET_MS = 150_000;
const CONTEXT_CHARS = 6_000;

const SYSTEM = `Tu es un enseignant qui complète un exercice : le cours de l'étudiant n'a pas suffi à écrire toutes les questions demandées.
${UNTRUSTED_RULES}

Règles :
1. Reste STRICTEMENT dans le thème, les notions et le niveau du cours : approfondis-les ou applique-les, sans passer à un autre sujet.
2. Appuie-toi d'abord sur les extraits web fournis. Une question tirée d'un extrait contient "source": {"quote": "<passage recopié VERBATIM de l'extrait, 15 à 300 caractères>"}.
3. Seulement si la consigne ne l'interdit pas et qu'aucun extrait web ne convient : écris la question à partir de connaissances établies dont tu es certain, SANS champ "source".
4. Écris une question pour CHAQUE créneau, du type et de la difficulté demandés, dans la langue indiquée. Varie les angles : application, exemple, comparaison, calcul, cas limite, erreur à repérer.
5. Énoncés autonomes et non ambigus, sans mention d'un document, d'un extrait ou d'un site. Mauvaises réponses plausibles mais clairement fausses.
6. "concepts" : 1 à 3 notions du cours. "explanation" : obligatoire, explique POURQUOI la bonne réponse est correcte.
7. Formules : notation LaTeX entre $…$.
Réponse : {"questions":[{"slot":<n>,"type":"...","statement":"...","source":{"quote":"..."},"concepts":["..."],"explanation":"...", ...champs du type}],"insufficient":[]}`;

/** Page web dont provient la citation, avec le passage réel si la copie est approximative. */
function sourceOf(quote: string, pages: WebResult[]) {
  const exact = pages.find((p) => quoteInText(quote, p.snippet));
  if (exact) return { page: exact, quote };
  for (const page of pages) {
    const passage = repairQuote(quote, page.snippet, 0.75);
    if (passage) return { page, quote: passage };
  }
  return null;
}

/** Le schéma commun exige une citation : valeur de remplacement pour une question sans source. */
export const NO_SOURCE = { quote: "Question sans document source." };

async function webExtracts(query: string): Promise<WebResult[]> {
  try {
    return (await searchWeb(query, AbortSignal.timeout(20_000))).results;
  } catch (e) {
    if (!(e instanceof WebSearchUnavailableError)) console.warn("[exercise] recherche web de complément", e instanceof Error ? e.message : e);
    return [];
  }
}

/** Type de repli du dernier tour : celui qui a donné le plus de questions, parmi les types choisis par l'étudiant. */
function easiestType(types: QuestionType[], accepted: Accepted[]): QuestionType {
  const made = (t: QuestionType) => accepted.filter((a) => a.built.type === t).length - (PRACTICE_TYPES.includes(t) ? 0.5 : 0);
  return [...types].sort((a, b) => made(b) - made(a))[0];
}

export interface ComplementRequest {
  userId: string;
  slots: Slot[];
  types: QuestionType[];
  /** Questions déjà retenues : complétée sur place. */
  accepted: Accepted[];
  language: string;
  /** Thème : matière, précision de l'étudiant, notions. Sert aussi de requête web. */
  topic: string;
  /** Extrait du cours, pour que le complément reste dans son contexte. */
  courseText?: string;
  startedAt: number;
}

export async function completeMissing(r: ComplementRequest): Promise<{ web: number; general: number }> {
  const added = { web: 0, general: 0 };
  const inTime = () => Date.now() - r.startedAt < TIME_BUDGET_MS;
  if (!missingSlots(r.slots, r.accepted).length || !inTime()) return added;
  const pages = await webExtracts(r.topic.slice(0, 300));
  const webText = pages.map((p) => `[${p.title}]\n${p.snippet}`).join("\n\n");
  let stopped = false;

  for (let round = 1; round <= ROUNDS && !stopped && inTime(); round++) {
    const missing = missingSlots(r.slots, r.accepted).map((s) => (round === ROUNDS ? { ...s, type: easiestType(r.types, r.accepted) } : s));
    if (!missing.length) break;
    const avoid = alreadyAsked(r.accepted);
    const webOnly = round <= WEB_ROUNDS && pages.length > 0;
    await runPool(inCalls(missing), AI_CONCURRENCY, async (group) => {
      if (stopped) return;
      const wanted = group.map((s) => ({ slot: s.slot, type: s.type, difficulty: s.difficulty }));
      const user = `Langue des exercices : ${r.language}.\nThème : ${wrapUntrusted("thème", r.topic)}\n\nCréneaux à remplir :\n${JSON.stringify(wanted)}\n\nFormat des champs spécifiques :\n${formatSpec(group)}\n\n${avoid}${
        r.courseText ? `Extrait du cours, pour rester dans son contexte :\n${wrapUntrusted("cours", r.courseText.slice(0, CONTEXT_CHARS))}\n\n` : ""
      }${webOnly ? "Chaque question DOIT citer un passage des extraits web dans \"source\". Aucune question sans source.\n" : ""}Extraits web :\n${webText ? wrapUntrusted("web", webText) : "aucun"}`;
      let result: z.infer<typeof responseSchema>;
      try {
        result = (await generateStructured({ userId: r.userId, op: "exercise.generate_complement", promptVersion: PROMPT_VERSION, system: SYSTEM, user, schema: responseSchema, maxTokens: 7000, temperature: 0.5, timeoutMs: 60_000 })).data;
      } catch (e) {
        if (e instanceof AiQuotaError || e instanceof AiUnavailableError) stopped = true;
        return; // les autres échecs sont repris au tour suivant
      }
      for (const raw of result.questions) {
        const source = sourceOf(String((raw as { source?: { quote?: unknown } } | null)?.source?.quote ?? ""), pages);
        if (webOnly && !source) continue;
        const p = rawQuestionSchema.safeParse({ ...(raw as object), source: source ? { quote: source.quote } : NO_SOURCE });
        const slot = p.success ? group.find((s) => s.slot === p.data.slot) : undefined;
        if (!p.success || !slot || p.data.type !== slot.type || semanticProblem(p.data)) continue;
        // Au dernier tour, seule une question identique est refusée : tenir le nombre demandé passe avant la variété.
        if (r.accepted.some((a) => a.slot.slot === slot.slot) || isRepeat(p.data.statement, r.accepted, round === ROUNDS)) continue;
        const built = buildQuestion(p.data);
        built.payload.rich = true;
        r.accepted.push({ slot, built, explanation: p.data.explanation ?? null, refs: source ? [{ quote: source.quote, page: null, documentName: source.page.title, url: source.page.url }] : [], concepts: p.data.concepts });
        added[source ? "web" : "general"]++;
      }
    });
  }
  return added;
}
