import { ApiHttpError } from "@/server/core/api-helpers";
import { runPool } from "@/utils/concurrency";
import { UNTRUSTED_RULES, quoteInText, repairQuote, wrapUntrusted } from "@/server/ai/guard";
import { AiCallError, AiQuotaError, AiUnavailableError, isAiConfigured } from "@/server/ai/provider";
import { generateStructured } from "@/server/ai/structured";
import { DIFFICULTY_LABEL } from "@/server/domain/exercise-types";
import { allocatePoints, similarExerciseConfigSchema } from "@/server/domain/exercise-model";
import { detectLanguage, languageLabel } from "@/server/domain/language";
import { purgeOccasionalExercises } from "./attempts";
import { AI_CONCURRENCY, alreadyAsked, isRepeat, sameQuestion } from "./generation-common";
import { incompleteNotice, saveExercise, verifyPractical } from "./generation";
import { SHEET_FORMATS, loadSheets, parseSheetQuestion, sheetResponseSchema, sheetsTitle, toSheetQuestion, type SheetQuestion } from "./sheets";

// ─────────────────────────────────────────────────────────────────────────────
// Nouveaux exercices d'après d'anciens : l'étudiant fournit des TD ou des examens, l'IA en écrit d'autres de même forme
// et de même niveau, avec des énoncés et des données inédits. Le serveur vérifie que chaque question se rattache à un
// passage réel des sujets, et refuse celles qui ne font que les recopier.
// ─────────────────────────────────────────────────────────────────────────────

const PROMPT_VERSION = "exercise-similar-v1";
const QUESTIONS_PER_CALL = 8;
/** Premier passage, puis tours de remplacement des questions refusées. */
const ROUNDS = 3;
/** Au-delà, aucun nouveau tour : la route doit répondre avant sa durée maximale (300 s). */
const TIME_BUDGET_MS = 150_000;
const CALL_TIMEOUT_MS = 110_000;

const SYSTEM = `Tu es un enseignant qui écrit de NOUVEAUX exercices sur le modèle d'anciens sujets (TD, devoirs, examens) fournis par un étudiant.
${UNTRUSTED_RULES}
Règles :
1. Repère dans les anciens exercices les notions, les méthodes, la forme des consignes, l'enchaînement des questions et le niveau. Tes exercices font travailler les mêmes compétences sous la même forme.
2. Énoncés INÉDITS : invente une autre situation et d'autres données, ET demande autre chose avec la même méthode (autre condition, autre calcul, autre angle, erreur à repérer, cas limite). Remplacer seulement les noms ou les valeurs d'une question d'origine, la recopier ou la reformuler ne suffit pas.
   Exemple. Origine : « Expliquer pourquoi id est un meilleur choix de clé primaire que titre. » Mauvais : « Expliquer pourquoi id est un meilleur choix de clé primaire que nom. » Bon : « La table Patient n'a pas d'identifiant. Proposer une clé primaire et montrer par un exemple pourquoi le couple (nom, date de naissance) ne convient pas. »
3. Reste dans les notions des anciens exercices : n'ajoute pas de chapitre qu'ils n'abordent pas.
4. Chaque exercice est complet et cohérent : vérifie que ses données permettent de répondre et que les calculs tombent juste. "title" : le thème seul, sans numéro. "instructions" : consigne générale. "context" : données communes en Markdown ; tableaux en Markdown, formules en LaTeX entre $…$. N'évoque jamais les anciens sujets dans les énoncés.
5. Chaque question : "statement" (900 caractères au plus ; compréhensible sans renvoyer à une autre question), "source":{"quote":"<passage recopié VERBATIM de l'ancienne question qui sert de modèle, 15 à 300 caractères>"}, "type", "points" (importance relative), "explanation" (pourquoi la réponse est correcte), "concepts":[…1 à 3 notions…].
6. Type : celui de la question modèle. Une requête à écrire est "sql", un programme à écrire est "code". Une question rédigée, un calcul ou une démonstration est "open" ou "practical".
7. Résous toi-même chaque question avec rigueur pour fournir le corrigé. Écarte celles que tu ne peux pas résoudre avec certitude.
8. Écris exactement le nombre de questions demandé, sous-questions comprises. Si le document ne contient aucun exercice, réponds {"found":false,"exercises":[]}.
Format de réponse : {"found":true,"exercises":[{"title":"…","instructions":"…","context":"…","questions":[{"type":"…","statement":"…","source":{"quote":"…"},"points":1,"explanation":"…","concepts":["…"], …champs du type}]}]}
Champs par type :
${SHEET_FORMATS}`;

/** Répartit les questions entre les appels, en faisant contribuer chaque sujet tant que leur nombre le permet. */
export function shareOut(questions: number, parts: number): number[] {
  const calls = Math.min(questions, Math.max(Math.ceil(questions / QUESTIONS_PER_CALL), parts));
  return Array.from({ length: calls }, (_, i) => Math.floor(questions / calls) + (i < questions % calls ? 1 : 0));
}

export async function generateSimilarExercise(userId: string, raw: unknown) {
  const parsed = similarExerciseConfigSchema.safeParse(raw);
  if (!parsed.success) throw new ApiHttpError(parsed.error.issues[0]?.message ?? "Configuration invalide.", 422);
  const config = parsed.data;
  const startedAt = Date.now();
  if (!isAiConfigured()) throw new ApiHttpError("La génération d'exercices nécessite le service d'IA, qui n'est pas configuré (GEMINI_API_KEY).", 503);
  await purgeOccasionalExercises(userId);

  const documentIds = [...new Set(config.documentIds)];
  const sources = await loadSheets(userId, documentIds);
  const contentLang = detectLanguage(sources.map((s) => s.fullText).join("\n").slice(0, 60_000));
  // Première partie de chaque sujet, puis les suivantes : tous les sujets servent, même longs.
  const longest = Math.max(...sources.map((s) => s.windows.length));
  const parts = Array.from({ length: longest }, (_, i) => sources.flatMap((source) => (source.windows[i] === undefined ? [] : [{ source, text: source.windows[i] }]))).flat();
  const difficulty = config.difficulty ? `${DIFFICULTY_LABEL[config.difficulty]} (par rapport au niveau des anciens exercices)` : "la même que celle des anciens exercices";
  const level = config.difficulty === "facile" || config.difficulty === "difficile" ? config.difficulty : "moyenne";

  const accepted: SheetQuestion[] = [];
  const dropped = { invalid: 0, ungrounded: 0, copied: 0 };
  let group = 0;
  let calls = 0;
  let failures = 0;
  let fatal = null as Error | null;
  let lastFailure = null as AiCallError | null;

  for (let round = 0; round < ROUNDS && !fatal && accepted.length < config.questionCount && Date.now() - startedAt < TIME_BUDGET_MS; round++) {
    const shares = shareOut(config.questionCount - accepted.length, round ? 1 : parts.length);
    const avoid = alreadyAsked(accepted);
    await runPool(shares.map((count, i) => ({ count, i, ...parts[(i + round) % parts.length] })), AI_CONCURRENCY, async ({ count, i, source, text }) => {
      if (fatal) return;
      calls++;
      const user = `Langue des exercices : ${languageLabel(contentLang)}.\nNombre de questions à écrire : ${count}.\nDifficulté : ${difficulty}.\n${config.focus ? `Précision de l'étudiant : ${wrapUntrusted("précision", config.focus)}\n` : ""}${shares.length > 1 ? `Série ${i + 1} sur ${shares.length} : prends pour modèles des questions différentes de celles des autres séries, en commençant à la ${i + 1}e partie du sujet.\n` : ""}${avoid}${text.trim() ? `Anciens exercices :\n${wrapUntrusted("document", text)}` : "Les anciens exercices sont joints à ce message : lis-les directement."}`;
      try {
        const { exercises } = (await generateStructured({ userId, op: "exercise.generate_similar", promptVersion: PROMPT_VERSION, system: SYSTEM, user, schema: sheetResponseSchema, maxTokens: 12_000, temperature: 0.6, timeoutMs: CALL_TIMEOUT_MS, attachment: source.attachment })).data;
        for (const exercise of exercises) {
          let index = 0;
          let label = 0;
          const theme = (exercise.title ?? "").replace(/^exerci[cs]e\s*(?:n°\s*)?\d*\s*[:.–—-]?\s*/i, "");
          for (const rawQ of exercise.questions) {
            if (accepted.length >= config.questionCount) return;
            const q = parseSheetQuestion(rawQ, accepted.length + 1);
            if (!q) {
              dropped.invalid++;
              continue;
            }
            // Scan lu par le modèle : son texte n'est pas disponible, ni le rattachement ni la recopie ne sont contrôlables.
            if (!source.attachment) {
              const quote = quoteInText(q.source.quote, source.fullText) ? q.source.quote : repairQuote(q.source.quote, source.fullText);
              if (!quote) {
                dropped.ungrounded++;
                continue;
              }
              q.source.quote = quote;
            }
            // Simple changement de noms : refusé, sauf au dernier tour où tenir le nombre demandé passe avant la variété.
            const renamed = round < ROUNDS - 1 && sameQuestion(q.statement, q.source.quote);
            if (renamed || sources.some((s) => quoteInText(q.statement, s.fullText)) || isRepeat(q.statement, accepted)) {
              dropped.copied++;
              continue;
            }
            index ||= ++group;
            // Numérotation refaite ici : des questions ont pu être écartées, et plusieurs appels se succèdent.
            const title = `${contentLang === "en" ? "Exercise" : "Exercice"} ${index}${theme && ` : ${theme}`}`;
            accepted.push(toSheetQuestion(q, { ...(rawQ as object), label: `${++label}` }, { ...exercise, title }, index, source, level));
          }
        }
      } catch (e) {
        failures++;
        if (e instanceof AiQuotaError || e instanceof AiUnavailableError) fatal = e;
        else if (e instanceof AiCallError) lastFailure = e;
        else console.error("[exercise.similar]", e);
      }
    });
    // Aucune proposition, sans échec : ce ne sont pas des exercices, insister ne servirait à rien.
    if (!accepted.length && !failures && !(dropped.invalid + dropped.ungrounded + dropped.copied)) break;
  }
  if (dropped.invalid + dropped.ungrounded + dropped.copied) console.info("[exercise.similar] propositions remplacées après validation", { ...dropped, kept: accepted.length, requested: config.questionCount });

  if (accepted.length === 0) {
    if (fatal) throw new ApiHttpError(fatal instanceof AiQuotaError ? fatal.message : "Le service d'IA n'est pas configuré.", fatal instanceof AiQuotaError ? 429 : 503);
    if (failures === calls) throw new ApiHttpError(lastFailure?.message || "Le service d'IA est momentanément indisponible. Réessayez dans un instant.", 502);
    throw new ApiHttpError(`Aucun exercice n'a été trouvé dans ${sources.length > 1 ? "ces fichiers" : "ce fichier"} pour servir de modèle. Si c'est un cours, choisissez « À partir d'un cours ».`, 422);
  }

  const unverified = await verifyPractical(accepted);
  const notes = ["Énoncés et corrigés écrits par l'IA sur le modèle de vos anciens exercices : en cas de doute, comparez avec votre cours."];
  if (accepted.length < config.questionCount) notes.push(incompleteNotice(accepted.length, config.questionCount));
  if (sources.some((s) => s.attachment)) notes.push("Un fichier est en partie scanné : la ressemblance avec ses questions n'a pas pu être contrôlée automatiquement.");
  if (unverified) notes.push(`${unverified} question(s) de programmation ou SQL seront corrigées par lecture, sans tests.`);
  const notice = notes.join(" ");

  const { doc, version } = sources[0];
  const id = await saveExercise(userId, {
    subjectId: doc.subjectId,
    documentId: doc.id,
    versionId: version.id,
    origin: "SIMILAR",
    language: contentLang,
    saved: config.saved,
    title: config.title?.trim() || `Nouveaux exercices — ${sheetsTitle(sources)}`.slice(0, 160),
    totalPoints: config.totalPoints,
    config: { ...config, documentIds, sources: sources.map((s) => ({ id: s.doc.id, name: s.doc.name })), types: [...new Set(accepted.map((a) => a.built.type))], coverage: { mode: "all" }, generated: accepted.length, exercisesFound: group, notice, promptVersion: PROMPT_VERSION },
    accepted,
    points: allocatePoints(config.totalPoints, accepted.map((a) => a.weight)),
  });
  return { id, subjectId: doc.subjectId, created: accepted.length, requested: config.questionCount, notice };
}
