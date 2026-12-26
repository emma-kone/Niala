"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, BookmarkPlus, CheckCircle2, ExternalLink, FlaskConical, Loader2, MessageCircleQuestion, RefreshCw, RotateCcw, Sparkles, Timer } from "lucide-react";
import { api, errText } from "@/services/api";
import { routes } from "@/constants/routes";
import { cn } from "@/utils/cn";
import { numberQuestions, type QuestionNumber } from "@/server/domain/exercise-numbering";
import { TYPE_LABEL } from "@/server/domain/exercise-types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { AnswerText, ExpectedText, QuestionInput } from "./question-input";
import { TestOutcomes } from "@/views/student/Labs/test-outcomes";
import type { Diagnosis, TestOutcome, TestSummary } from "@/views/student/Labs/types";
import { VERDICT_LABEL, exercisesBase, fmtPoints, type AttemptDetail, type AttemptQuestion, type AttemptReview } from "./types";
import { confirmAction, notify } from "@/components/notifications";
import { useSettings } from "@/views/student/Settings/use-settings";
import { TutorPanel } from "./tutor-panel";
import { AttemptTimerBar, formatDuration, useAttemptTimer } from "./attempt-timer";

// Formules et tableaux : le rendu n'est chargé que pour les énoncés qui en ont besoin.
const RichText = dynamic(() => import("./rich-text"));

type SaveState = "saved" | "saving" | "error";
const isFilled = (v: unknown) =>
  v != null && v !== "" && !(Array.isArray(v) && v.length === 0) && !(typeof v === "object" && !Array.isArray(v) && Object.values(v as object).every((x) => !x));

/** Consigne générale et données communes d'un exercice importé, affichées au-dessus de ses questions. */
function ExerciseContext({ group }: { group: { title?: string; instructions?: string | null; context?: string | null } }) {
  return (
    <section aria-label="Consigne de l'exercice" className="mb-3 space-y-2 rounded-xl border bg-muted/30 p-4 text-sm">
      {group.title && <h2 className="font-semibold">{group.title}</h2>}
      {group.instructions && <RichText text={group.instructions} />}
      {group.context && <RichText text={group.context} />}
    </section>
  );
}

export default function AttemptView({ subjectId, exerciseId, attemptId }: { subjectId: string | null; exerciseId: string; attemptId: string }) {
  const router = useRouter();
  const { settings } = useSettings();
  const [reviewPosition, setReviewPosition] = useState<number | null>(null);
  const [saved, setSaved] = useState(true);
  const base = exercisesBase(subjectId);
  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const [current, setCurrent] = useState(1);
  const [answers, setAnswers] = useState<Record<number, unknown>>({});
  const [save, setSave] = useState<SaveState>("saved");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const timers = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const pending = useRef<Map<number, unknown>>(new Map());
  const inFlight = useRef(0);
  // Chronomètre au choix de l'étudiant : chrono (temps passé) ou minuteur (temps imparti). À zéro, il décide de terminer ou non.
  const timer = useAttemptTimer(attemptId, attempt?.status === "IN_PROGRESS", () => void timeUp());

  const load = useCallback(async () => {
    try {
      const r = await api.get<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}`);
      setAttempt(r.attempt);
      setSaved(r.attempt.saved);
      setAnswers(Object.fromEntries(r.attempt.questions.map((q) => [q.position, q.answer])));
      setCurrent(r.attempt.status === "IN_PROGRESS" ? Math.min(Math.max(1, r.attempt.lastPosition || 1), r.attempt.questions.length) : 1);
      setError(null);
    } catch (e) {
      setError({ message: errText(e, "Chargement impossible."), status: (e as { status?: number }).status });
    }
  }, [attemptId]);

  useEffect(() => {
    void load();
  }, [load]);

  // ── Enregistrement automatique des réponses ──
  const flushOne = useCallback(
    async (position: number) => {
      const t = timers.current.get(position);
      if (t) clearTimeout(t);
      timers.current.delete(position);
      if (!pending.current.has(position)) return;
      const value = pending.current.get(position);
      pending.current.delete(position);
      inFlight.current++;
      setSave("saving");
      try {
        await api.put(`/api/attempts/${attemptId}/answers/${position}`, { value });
        setSaveError(null);
        if (inFlight.current === 1 && pending.current.size === 0) setSave("saved");
      } catch (e) {
        pending.current.set(position, value); // rien n'est perdu : on retentera
        setSave("error");
        setSaveError(errText(e, "Enregistrement impossible."));
      } finally {
        inFlight.current--;
      }
    },
    [attemptId]
  );
  const flushAll = useCallback(async () => {
    await Promise.all([...pending.current.keys()].map((p) => flushOne(p)));
  }, [flushOne]);

  const change = (position: number, value: unknown) => {
    setAnswers((a) => ({ ...a, [position]: value }));
    pending.current.set(position, value);
    setSave("saving");
    const old = timers.current.get(position);
    if (old) clearTimeout(old);
    timers.current.set(position, setTimeout(() => void flushOne(position), 600));
  };

  useEffect(() => {
    const onHide = () => {
      for (const [position, value] of pending.current) {
        void api.request("PUT", `/api/attempts/${attemptId}/answers/${position}`, { value }, true).catch(() => undefined);
      }
      pending.current.clear();
    };
    window.addEventListener("pagehide", onHide);
    return () => {
      window.removeEventListener("pagehide", onHide);
      onHide();
    };
  }, [attemptId]);

  async function go(position: number) {
    await flushAll();
    setCurrent(position);
    document.querySelector("main")?.scrollTo({ top: 0 });
  }

  /** Temps imparti écoulé : rien n'est coupé sans l'accord de l'étudiant. */
  async function timeUp() {
    const finish = await confirmAction("Le temps imparti est écoulé. Voulez-vous terminer l'exercice et voir la correction, ou continuer encore un peu ?", { title: "Temps écoulé", confirmLabel: "Terminer", cancelLabel: "Continuer", danger: true });
    if (finish) await submit(true);
  }

  async function submit(skipConfirm = false) {
    if (!attempt) return;
    const missing = attempt.questions.filter((q) => !isFilled(answers[q.position])).length;
    if (!skipConfirm && missing > 0 && !(await confirmAction(`${missing} question(s) sans réponse. Terminer et corriger quand même ?`, { confirmLabel: "Terminer", danger: false }))) return;
    setSubmitting(true);
    setActionError(null);
    const spent = timer.freeze();
    try {
      await flushAll();
      if (pending.current.size > 0) throw new Error("Certaines réponses n'ont pas pu être enregistrées. Réessayez.");
      const r = await api.post<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}/submit`, spent ? { durationSec: spent } : undefined);
      setAttempt(r.attempt);
      if (settings?.notifyProgress) notify({ title: "Exercice corrigé", description: `Résultat : ${fmtPoints(r.attempt.score)} / ${fmtPoints(r.attempt.maxScore)}. Votre progression est à jour.`, variant: "success" });
      void requestReview();
    } catch (e) {
      if (spent) timer.resume();
      setActionError(errText(e, "La correction a échoué. Vos réponses sont conservées."));
    } finally {
      setSubmitting(false);
    }
  }

  /** Le bilan arrive après la note : un échec de l'IA ne retarde ni n'empêche la correction. */
  async function requestReview() {
    setReviewing(true);
    setReviewError(null);
    try {
      const r = await api.post<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}/review`);
      setAttempt(r.attempt);
    } catch (e) {
      setReviewError(errText(e, "Le bilan n'a pas pu être rédigé."));
    } finally {
      setReviewing(false);
    }
  }

  /** Correction immédiate : la réponse en attente part avec la demande de correction. */
  async function check(position: number) {
    const timer = timers.current.get(position);
    if (timer) clearTimeout(timer);
    timers.current.delete(position);
    pending.current.delete(position);
    setChecking(true);
    setActionError(null);
    try {
      const r = await api.post<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}/answers/${position}/check`, { value: answers[position] ?? null });
      setAttempt(r.attempt);
      setSave("saved");
    } catch (e) {
      setActionError(errText(e, "La correction de cette question a échoué. Votre réponse est conservée."));
    } finally {
      setChecking(false);
    }
  }

  async function regrade() {
    setSubmitting(true);
    setActionError(null);
    try {
      const r = await api.post<{ attempt: AttemptDetail }>(`/api/attempts/${attemptId}/regrade`);
      setAttempt(r.attempt);
      if (r.attempt.ungraded > 0) setActionError("Le service d'IA n'a pas pu corriger ces questions pour l'instant.");
    } catch (e) {
      setActionError(errText(e, "Correction impossible."));
    } finally {
      setSubmitting(false);
    }
  }

  async function again() {
    try {
      const r = await api.post<{ id: string }>(`/api/exercises/${exerciseId}/attempts`, { fresh: true });
      router.push(`${base}/${exerciseId}/tentatives/${r.id}`);
    } catch (e) {
      setActionError(errText(e, "Impossible de démarrer une nouvelle tentative (l'exercice a peut-être été supprimé)."));
    }
  }

  async function keep() {
    try {
      await api.patch(`/api/exercises/${exerciseId}`, { saved: true });
      setSaved(true);
      notify({ title: "Exercice conservé", description: "Retrouvez-le dans Mes exercices.", variant: "success" });
    } catch (e) {
      setActionError(errText(e, "Impossible de conserver cet exercice."));
    }
  }

  const keepButton = !saved && <Button variant="outline" size="sm" className="gap-1.5" onClick={() => void keep()}><BookmarkPlus className="h-4 w-4" aria-hidden /> Conserver</Button>;

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="typo-h2">{error.status === 404 ? "Tentative introuvable" : "Chargement impossible"}</h1>
        <p className="typo-subtitle mt-2">{error.message}</p>
        <Button asChild variant="outline" className="mt-6"><Link href={base}>Retour aux exercices</Link></Button>
      </div>
    );
  }
  if (!attempt) return <div className="mx-auto max-w-3xl space-y-3 px-4 py-8" aria-busy><Skeleton className="h-8 w-64" /><Skeleton className="h-64 rounded-xl" /></div>;

  const back = `${base}/${exerciseId}`;
  const total = attempt.questions.length;
  const numbers = numberQuestions(attempt.questions);
  const graded = attempt.status === "GRADED";

  // ───────────────────────── Correction ─────────────────────────
  if (graded) {
    const pct = attempt.gradedMax ? Math.round(((attempt.score ?? 0) / attempt.gradedMax) * 100) : 0;
    return (
      <div className={cn("mx-auto w-full px-4 py-6 sm:px-6", reviewPosition ? "grid max-w-6xl items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]" : "max-w-3xl")}>
        <div className="min-w-0">
        <Link href={back} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden /> Retour à l&apos;exercice</Link>
        <h1 className="typo-h1">{attempt.exercise.title}</h1>
        <p className="typo-subtitle mt-1">Correction de votre tentative du {new Date(attempt.startedAt).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" })}</p>

        <section aria-label="Résultat" className="my-5 rounded-xl border bg-card p-5">
          <p className="text-3xl font-bold">
            {fmtPoints(attempt.score)} <span className="text-lg font-medium text-muted-foreground">/ {fmtPoints(attempt.ungraded ? attempt.gradedMax : attempt.maxScore)}</span>
          </p>
          <Progress value={pct} className="mt-3 h-2" aria-label={`${pct} %`} />
          {attempt.durationSec ? (
            <p className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
              <Timer className="h-4 w-4" aria-hidden /> Temps passé : <strong className="text-foreground">{formatDuration(attempt.durationSec)}</strong>
              {timer.mode === "countdown" && timer.limitSec > 0 && <span>sur {formatDuration(timer.limitSec)} imparties{attempt.durationSec > timer.limitSec ? " (dépassé)" : ""}</span>}
            </p>
          ) : null}
          {attempt.ungraded > 0 && (
            <div role="note" className="mt-3 rounded-md border border-violet-300 bg-violet-50 p-3 text-sm text-violet-900 dark:bg-violet-950/30 dark:text-violet-200">
              <p><strong>{attempt.ungraded} question(s) non corrigée(s)</strong> : le score ci-dessus ne porte que sur les {fmtPoints(attempt.gradedMax)} points corrigés sur {fmtPoints(attempt.maxScore)}. Les réponses rédigées nécessitent le service d&apos;IA.</p>
              <Button size="sm" variant="outline" className="mt-2 gap-1.5 bg-background" onClick={() => void regrade()} disabled={submitting}>
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <RefreshCw className="h-4 w-4" aria-hidden />} Corriger maintenant
              </Button>
            </div>
          )}
          {actionError && <p role="alert" className="mt-2 text-sm text-destructive">{actionError}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            <Button className="gap-2" onClick={() => void again()}><RotateCcw className="h-4 w-4" aria-hidden /> Refaire l&apos;exercice</Button>
            <Button asChild variant="outline"><Link href={back}>Voir l&apos;historique</Link></Button>
            {keepButton}
          </div>
        </section>

        <ReviewPanel review={attempt.review} busy={reviewing} error={reviewError} onRequest={() => void requestReview()} />

        <ol className="space-y-4">
          {attempt.questions.map((q) => (
            <ResultCard key={q.position} q={q} number={numbers.get(q.position)!} subjectId={subjectId} exerciseId={exerciseId} documentId={attempt.exercise.documentId} comment={attempt.review?.questions.find((c) => c.position === q.position)?.comment} onAskTutor={() => setReviewPosition(q.position)} />
          ))}
        </ol>
        </div>
        {reviewPosition && <TutorPanel key={reviewPosition} attemptId={attemptId} position={reviewPosition} label={numbers.get(reviewPosition)!.label} answer={answers[reviewPosition] ?? null} className="lg:sticky lg:top-4" />}
      </div>
    );
  }

  // ───────────────────────── Passage ─────────────────────────
  const q = attempt.questions[current - 1];
  const answered = attempt.questions.filter((x) => isFilled(answers[x.position])).length;
  const immediate = attempt.correctionMode === "immediate";
  const corrected = immediate && !!q.result && q.result.verdict !== "ungraded";
  // Couleurs de la navigation des questions :
  //  - correction après chaque réponse : vert = juste, rouge = fausse, orange = partielle, gris = sans réponse, bleu = répondue mais pas encore validée ;
  //  - correction à la fin : rien ne dit si c'est juste, donc jamais de vert ni de rouge : bleu = répondue, neutre = sans réponse.
  const ANSWERED = "border-sky-400 bg-sky-50 text-sky-800 dark:bg-sky-950/30 dark:text-sky-300";
  const navClass = (x: AttemptQuestion) => {
    if (current === x.position) return "border-primary bg-primary text-primary-foreground";
    if (immediate && x.result) return VERDICT_LABEL[x.result.verdict].className;
    return isFilled(answers[x.position]) ? ANSWERED : immediate ? "border-dashed border-slate-400 bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-900 dark:text-slate-300" : "hover:bg-muted";
  };
  const group = q.payload.group as { index?: number; title?: string; instructions?: string | null; context?: string | null } | undefined;
  const rich = q.payload.rich === true;
  const label = q.payload.label ? String(q.payload.label) : null;
  const blanks = q.type === "fill_choices" || q.type === "fill_blank";
  return (
    <div className="mx-auto grid w-full max-w-6xl items-start gap-5 px-4 py-6 sm:px-6 lg:grid-cols-[minmax(0,1fr)_380px]">
    <div className="min-w-0">
      <div className="mb-1 flex items-center justify-between gap-3">
        <Link href={back} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden /> Quitter (vos réponses sont enregistrées)</Link>
        <span role="status" aria-live="polite" className={cn("flex items-center gap-1.5 text-xs", save === "error" ? "text-destructive" : "text-muted-foreground")} title={saveError ?? undefined}>
          {save === "saving" && <Loader2 className="h-3 w-3 animate-spin" aria-hidden />}
          {save === "saved" ? "Enregistré" : save === "saving" ? "Enregistrement…" : "Échec de l'enregistrement"}
          {save === "error" && <button className="underline" onClick={() => void flushAll()}>Réessayer</button>}
        </span>
      </div>
      <div className="flex items-start justify-between gap-3"><h1 className="typo-h2">{attempt.exercise.title}</h1>{keepButton}</div>
      <p className="typo-meta mt-0.5">{immediate ? "Correction expliquée après chaque réponse" : "Correction détaillée à la fin de l'exercice"}</p>
      <div className="mt-3 flex items-center gap-3">
        <Progress value={(answered / total) * 100} className="h-2 flex-1" aria-label="Progression" />
        <span className="typo-meta whitespace-nowrap">{answered} / {total} répondues</span>
      </div>

      <div className="mt-3"><AttemptTimerBar timer={timer} /></div>

      <nav aria-label="Questions" className="my-4 flex flex-wrap gap-1.5">
        {attempt.questions.map((x, i) => {
          const { number, group: exercise, label: name } = numbers.get(x.position)!;
          return (
          <Fragment key={x.position}>
          {exercise && exercise.index !== numbers.get(attempt.questions[i - 1]?.position)?.group?.index && <span className="mt-1 w-full truncate text-xs font-medium text-muted-foreground first:mt-0">{exercise.title}</span>}
          <button
            type="button"
            onClick={() => void go(x.position)}
            aria-label={`${name[0].toUpperCase()}${name.slice(1)}${immediate && x.result ? ` (${VERDICT_LABEL[x.result.verdict].label.toLowerCase()})` : isFilled(answers[x.position]) ? " (répondue)" : " (sans réponse)"}`}
            aria-current={current === x.position ? "step" : undefined}
            className={cn("h-8 min-w-8 rounded-md border px-2 text-xs font-medium", navClass(x))}
          >
            {number}
          </button>
          </Fragment>
          );
        })}
      </nav>
      <ul aria-label="Légende des couleurs" className="-mt-2 mb-4 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
        {(immediate
          ? [["bg-emerald-400", "Juste"], ["bg-red-400", "Fausse"], ["bg-amber-400", "Partielle"], ["bg-sky-400", "Répondue, à valider"], ["bg-slate-400", "Sans réponse"]]
          : [["bg-sky-400", "Répondue"], ["bg-slate-300", "Sans réponse"]]
        ).map(([dot, text]) => (
          <li key={text} className="inline-flex items-center gap-1"><span className={cn("h-2 w-2 rounded-full", dot)} aria-hidden /> {text}</li>
        ))}
      </ul>

      {group && <ExerciseContext group={group} />}
      <section aria-labelledby="question-title" className="rounded-xl border bg-card p-5">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">Question {numbers.get(q.position)!.number}</span>
          {label && /\D/.test(label) && <span>(« {label} » dans le document)</span>}
          <Badge variant="outline">{TYPE_LABEL[q.type]}</Badge>
          <span>{fmtPoints(q.points)} point{q.points > 1 ? "s" : ""}</span>
          <span>· {q.difficulty}</span>
        </div>
        <h2 id="question-title" className="mb-4 text-base font-semibold leading-relaxed">
          {blanks ? "Complétez la phrase :" : rich ? <RichText text={String(q.payload.statement)} /> : String(q.payload.statement)}
        </h2>
        <QuestionInput key={q.position} q={q} value={answers[q.position]} onChange={(v) => change(q.position, v)} disabled={corrected || checking} />
        {immediate && !corrected && (
          <Button className="mt-4 gap-1.5" onClick={() => void check(q.position)} disabled={checking || !isFilled(answers[q.position])}>
            {checking ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />} {checking ? "Correction en cours…" : "Valider ma réponse"}
          </Button>
        )}
      </section>

      {immediate && q.result && (
        <ol className="mt-4" aria-label="Correction de la question">
          <ResultCard q={q} number={numbers.get(q.position)!} subjectId={subjectId} exerciseId={exerciseId} documentId={attempt.exercise.documentId} hideStatement />
        </ol>
      )}

      {actionError && <p role="alert" className="mt-3 text-sm text-destructive">{actionError}</p>}
      <div className="mt-4 flex items-center justify-between">
        <Button variant="outline" className="gap-1.5" onClick={() => void go(current - 1)} disabled={current <= 1}><ArrowLeft className="h-4 w-4" aria-hidden /> Précédente</Button>
        {current < total ? (
          <Button className="gap-1.5" onClick={() => void go(current + 1)}>Suivante <ArrowRight className="h-4 w-4" aria-hidden /></Button>
        ) : (
          <Button variant="destructive" className="gap-1.5" onClick={() => void submit()} disabled={submitting}>
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CheckCircle2 className="h-4 w-4" aria-hidden />} {immediate ? "Terminer et voir le bilan" : "Valider et voir la correction"}
          </Button>
        )}
      </div>
      {current < total && (
        <div className="mt-6 text-center">
          <Button variant="destructive" size="sm" onClick={() => void submit()} disabled={submitting}>Terminer maintenant</Button>
        </div>
      )}
    </div>
    <TutorPanel key={current} attemptId={attemptId} position={q.position} label={numbers.get(q.position)!.label} answer={answers[q.position] ?? null} className="lg:sticky lg:top-4" />
    </div>
  );
}

/** Bilan global rédigé par l'IA, à partir des résultats déjà établis. */
function ReviewPanel({ review, busy, error, onRequest }: { review: AttemptReview | null; busy: boolean; error: string | null; onRequest: () => void }) {
  if (!review) {
    return (
      <section aria-label="Bilan de l'IA" className="mb-5 flex flex-wrap items-center gap-3 rounded-xl border bg-card p-4 text-sm">
        <Sparkles className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        <p role={error ? "alert" : "status"} className={cn("min-w-0 flex-1", error ? "text-destructive" : "text-muted-foreground")}>{error ?? (busy ? "L'IA rédige le bilan détaillé de votre copie…" : "Obtenez un bilan global et une explication de vos erreurs.")}</p>
        {busy ? <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden /> : <Button size="sm" variant="outline" onClick={onRequest}>{error ? "Réessayer" : "Rédiger le bilan"}</Button>}
      </section>
    );
  }
  return (
    <section aria-label="Bilan de l'IA" className="mb-5 space-y-3 rounded-xl border bg-card p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4" aria-hidden /> Bilan de votre copie</h2>
      <p className="text-sm leading-relaxed">{review.overview}</p>
      {review.strengths.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Points réussis</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm">{review.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul>
        </div>
      )}
      {review.priorities.length > 0 && (
        <div>
          <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">À retravailler</h3>
          <ul className="mt-1 space-y-1.5 text-sm">{review.priorities.map((p, i) => <li key={i}><span className="font-medium">{p.topic} : </span>{p.advice}</li>)}</ul>
        </div>
      )}
    </section>
  );
}

function LabLink({ exerciseId, position, kind }: { exerciseId: string; position: number; kind: "code" | "sql" }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  async function open() {
    setBusy(true);
    setErr(null);
    try {
      const r = await api.post<{ workspace: { id: string } }>("/api/labs", { from: "question", exerciseId, position });
      router.push(`${kind === "sql" ? routes.sql : routes.code}/${r.workspace.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Ouverture impossible.");
      setBusy(false);
    }
  }
  return (
    <div className="mt-3">
      <Button variant="outline" size="sm" className="gap-2" onClick={() => void open()} disabled={busy}>{busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <FlaskConical className="h-4 w-4" aria-hidden />} Retravailler dans le laboratoire</Button>
      {err && <p role="alert" className="mt-1 text-xs text-destructive">{err}</p>}
    </div>
  );
}

function ResultCard({ q, number, subjectId, exerciseId, documentId, comment, hideStatement, onAskTutor }: { q: AttemptQuestion; number: QuestionNumber; subjectId: string | null; exerciseId: string; documentId: string | null; comment?: string; hideStatement?: boolean; onAskTutor?: () => void }) {
  const r = q.result;
  const tests = (r?.detail as { tests?: TestOutcome[]; summary?: TestSummary; diagnoses?: Diagnosis[] } | undefined);
  const v = VERDICT_LABEL[r?.verdict ?? "ungraded"];
  const statement = q.type === "fill_choices" || q.type === "fill_blank" ? String(q.payload.statement) : String(q.payload.statement);
  return (
    <li className={cn("rounded-xl border-l-4 border bg-card p-4", v.className.split(" ")[0])}>
      <div className="mb-2 flex flex-wrap items-center gap-2 text-xs">
        <span className="font-semibold text-muted-foreground first-letter:uppercase">{number.label}</span>
        <Badge variant="outline">{TYPE_LABEL[q.type]}</Badge>
        <Badge variant="outline" className={cn("ml-auto font-medium", v.className)}>{v.label}</Badge>
        <span className="font-semibold">{fmtPoints(r?.points)} / {fmtPoints(q.points)}</span>
      </div>
      {!hideStatement && (q.payload.rich === true && q.type !== "fill_blank" && q.type !== "fill_choices" ? <RichText text={statement} className="font-medium" /> : <p className="font-medium">{statement}</p>)}
      <dl className="mt-3 space-y-2 text-sm">
        <div>
          <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Votre réponse</dt>
          <dd className="mt-0.5"><AnswerText q={q} /></dd>
        </div>
        {r && r.verdict !== "correct" && (
          <div>
            <dt className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Réponse attendue</dt>
            <dd className="mt-0.5"><ExpectedText q={q} /></dd>
          </div>
        )}
      </dl>
      {r?.method === "tests" && tests?.tests && tests.summary && (
        <div className="mt-3"><p className="mb-1 text-xs text-muted-foreground">Correction par tests exécutés dans un environnement isolé (objective, sans IA).</p><TestOutcomes outcomes={tests.tests} summary={tests.summary} diagnoses={tests.diagnoses} /></div>
      )}
      {(q.type === "code" || q.type === "sql") && <LabLink exerciseId={exerciseId} position={q.position} kind={q.type} />}
      {r?.method === "keywords" && <p className="mt-2 text-xs text-muted-foreground">Correction automatique par mots-clés (le service d&apos;IA n&apos;était pas disponible) : à relire avec la réponse de référence.</p>}
      {r?.method === "ai" && <p className="mt-2 text-xs text-muted-foreground">Correction assistée par IA selon les critères de l&apos;exercice, dont la référence provient de votre cours : à relire en cas de doute.</p>}
      {r?.verdict === "ungraded" && <p className="mt-2 text-xs text-violet-800 dark:text-violet-300">Cette réponse n&apos;a pas été corrigée. Comparez-la à la réponse de référence ci-dessus.</p>}
      {Array.isArray((r?.detail as { missing?: string[] } | undefined)?.missing) && (r!.detail as { missing: string[] }).missing.length > 0 && (
        <div className="mt-2 text-sm"><p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Ce qui manque</p><ul className="list-disc pl-5">{(r!.detail as { missing: string[] }).missing.map((m, i) => <li key={i}>{m}</li>)}</ul></div>
      )}
      {r?.explanation && <div className="mt-3 rounded-md bg-muted/60 p-3 text-sm"><span className="font-semibold">Explication : </span>{q.payload.rich === true ? <RichText text={r.explanation} className="mt-1" /> : r.explanation}</div>}
      {comment && <p className="mt-2 rounded-md bg-muted/60 p-3 text-sm"><span className="font-semibold">Analyse de votre réponse : </span>{comment}</p>}
      {q.sourceRefs?.map((s, i) => (
        <p key={i} className="mt-2 border-l-2 border-emerald-500 pl-2 text-xs italic text-muted-foreground">
          « {s.quote} »{" "}
          {s.url ? (
            <a href={s.url} target="_blank" rel="noopener noreferrer" className="not-italic text-primary hover:underline">{s.documentName} <ExternalLink className="inline h-3 w-3" aria-hidden /></a>
          ) : s.documentName && <span className="not-italic">{s.documentName}{s.page ? " · " : ""}</span>}
          {(s.documentId ?? documentId) && s.page && (s.subjectId ?? subjectId) && (
            <Link href={`${routes.subject((s.subjectId ?? subjectId)!)}/documents/${s.documentId ?? documentId}?page=${s.page}`} className="not-italic text-primary hover:underline">
              Relire p. {s.page} <ExternalLink className="inline h-3 w-3" aria-hidden />
            </Link>
          )}
        </p>
      ))}
      {q.concepts && q.concepts.length > 0 && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">Notions : {q.concepts.map((c) => <span key={c.id} className="rounded-full bg-muted px-2 py-0.5">{c.name}</span>)}</p>
      )}
      {onAskTutor && <Button variant="ghost" size="sm" className="mt-2 gap-1.5" onClick={onAskTutor}><MessageCircleQuestion className="h-4 w-4" aria-hidden /> Comprendre avec le tuteur</Button>}
    </li>
  );
}
