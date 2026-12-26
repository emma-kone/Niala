"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, BookOpen, ChevronDown, CopyPlus, FileDown, Loader2, MonitorPlay, PenLine, Repeat2, Sparkles, type LucideIcon } from "lucide-react";
import { api, errText } from "@/services/api";
import { routes } from "@/constants/routes";
import { cn } from "@/utils/cn";
import { DIFFICULTIES, DIFFICULTY_LABEL, MODE_META } from "@/server/domain/exercise-types";
import { PROFILE_KEY, fetchProfile } from "@/views/student/Profile/types";
import { useSettings } from "@/views/student/Settings/use-settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { EMPTY_FORM, exerciseRequest, formProblems, resolveForm, type DifficultyChoice, type ExerciseForm, type FormContext, type Goal, type Source } from "./create-form";
import { CORRECTION_META, CreateOptions, Pills } from "./create-options";
import { SourcesPicker, optionsOf, sourceOf } from "./sources-picker";
import { exercisesBase, fmtPoints, type ExerciseOptions } from "./types";

interface GoalMeta {
  goal: Goal;
  title: string;
  text: string;
  icon: LucideIcon;
  /** Zone de documents principale, absente quand aucun document n'est nécessaire. */
  documents?: { title: string; hint: string };
  submit: string;
  busy: string;
}
const GOALS: GoalMeta[] = [
  { goal: "course", title: "À partir d'un cours", text: "Des questions inédites sur vos cours.", icon: BookOpen, documents: { title: "Votre cours", hint: "PDF, Word, PowerPoint ou texte." }, submit: "Créer l'exercice", busy: "Création en cours…" },
  { goal: "similar", title: "D'après d'anciens exercices", text: "D'autres énoncés, du même genre.", icon: CopyPlus, documents: { title: "Vos anciens exercices", hint: "TD, devoirs, examens : Niala garde la forme et le niveau, et change les énoncés." }, submit: "Créer de nouveaux exercices", busy: "Création en cours…" },
  { goal: "reproduce", title: "Refaire un exercice ici", text: "Votre sujet repris tel quel dans Niala.", icon: Repeat2, documents: { title: "Le sujet à refaire", hint: "Consignes et questions sont reprises sans changement, avec un corrigé." }, submit: "Reprendre le sujet", busy: "Lecture du sujet…" },
  { goal: "free", title: "Sur un simple thème", text: "Sans document : décrivez le sujet.", icon: PenLine, submit: "Créer l'exercice", busy: "Création en cours…" },
];

/** Le document ne correspond pas à l'objectif choisi : on propose ceux qui lui conviennent. */
function GoalHint({ goal, sources, onPick }: { goal: Goal; sources: Source[]; onPick: (goal: Goal) => void }) {
  const expected = goal === "course" ? "course" : "sheet";
  if (!sources.length || sources.some((s) => s.kind === expected)) return null;
  const several = sources.length > 1;
  const suggestions: [Goal, string][] = goal === "course" ? [["similar", "En créer d'autres du même genre"], ["reproduce", "Le refaire ici"]] : [["course", "Créer des questions sur ce cours"]];
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-muted/50 px-3 py-2 text-sm">
      <span>{several ? "Ces fichiers ressemblent" : "Ce fichier ressemble"} plutôt à {goal === "course" ? (several ? "des sujets d'exercices" : "un sujet d'exercices") : "un cours"}.</span>
      {suggestions.map(([value, label]) => <button key={value} type="button" className="font-medium underline underline-offset-4 hover:no-underline" onClick={() => onPick(value)}>{label}</button>)}
    </div>
  );
}

export default function CreateExerciseView({ subjectId, documentId, presetConcepts = [] }: { subjectId: string | null; documentId: string | null; presetConcepts?: string[] }) {
  const router = useRouter();
  const { settings } = useSettings();
  const { data: profile } = useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile });
  const [form, setForm] = useState<ExerciseForm>(EMPTY_FORM);
  const [setup, setSetup] = useState<{ aiConfigured: boolean; maxQuestions: number } | null>(null);
  const [analysis, setAnalysis] = useState<ExerciseOptions | null>(null);
  const [uploading, setUploading] = useState(0);
  const [showOptions, setShowOptions] = useState(false);
  /** Les manques ne s'affichent qu'après un premier essai : la page ne s'ouvre pas sur une erreur. */
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [error, setError] = useState<{ message: string; status?: number } | null>(null);
  const set = (patch: Partial<ExerciseForm>) => setForm((f) => ({ ...f, ...patch }));

  useEffect(() => {
    const fail = (e: unknown) => setError({ message: errText(e, "Chargement impossible."), status: (e as { status?: number }).status });
    api.get<{ aiConfigured: boolean; maxQuestions: number }>("/api/exercises/setup").then(setSetup).catch(fail);
    if (!documentId) return;
    optionsOf(documentId)
      .then((o) => {
        if (subjectId && o.document.subjectId !== subjectId) throw Object.assign(new Error("Document introuvable."), { status: 404 });
        const source = sourceOf(o);
        // Suggestion de la progression : notions préchoisies (uniquement celles réellement présentes dans l'analyse).
        const conceptIds = presetConcepts.filter((id) => o.concepts.some((c) => c.id === id));
        setForm((f) => ({ ...f, sources: [source], ...(conceptIds.length ? { coverage: "concepts", conceptIds, count: "5" } : { goal: source.kind === "sheet" ? "reproduce" : "course" }) }));
      })
      .catch(fail);
  }, [documentId, subjectId]);

  // Sections et notions n'ont de sens que pour un cours unique.
  const singleId = form.goal === "course" && form.sources.length === 1 ? form.sources[0].id : null;
  useEffect(() => {
    if (!singleId) return;
    let cancelled = false;
    optionsOf(singleId).then((o) => !cancelled && setAnalysis(o)).catch(() => undefined);
    return () => {
      cancelled = true;
      setAnalysis(null);
    };
  }, [singleId]);

  if (error) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <h1 className="typo-h2">{error.status === 404 ? "Document introuvable" : "Création impossible"}</h1>
        <p className="typo-subtitle mt-2">{error.message}</p>
        <Button asChild variant="outline" className="mt-6"><Link href={subjectId ? routes.subject(subjectId) : routes.exercises}>Retour</Link></Button>
      </div>
    );
  }
  if (!setup) return <div className="mx-auto max-w-3xl space-y-3 px-4 py-8" aria-busy><Skeleton className="h-8 w-72" /><Skeleton className="h-96 rounded-3xl" /></div>;

  const context: FormContext = { defaultMode: settings?.defaultMode, defaultCorrection: settings?.correctionPref, maxQuestions: setup.maxQuestions, analysis, field: profile?.field, uploading: uploading > 0 };
  const values = resolveForm(form, context);
  const problems = formProblems(form, context);
  const meta = GOALS.find((g) => g.goal === form.goal)!;
  const back = subjectId ? (documentId ? `${routes.subject(subjectId)}/documents/${documentId}` : routes.subject(subjectId)) : routes.exercises;
  const summary = [Number.isFinite(values.total) && `Sur ${fmtPoints(values.total)}`, `Correction ${CORRECTION_META[values.correction].label.toLowerCase()}`, `Mode ${MODE_META[values.mode].label.toLowerCase()}`, values.choosesTypes && `${values.types.length} type(s) de questions`].filter(Boolean).join(" · ");

  /** Une liste modifiée remet à zéro les sections et notions choisies : elles appartenaient à l'ancien cours. */
  const changeSources = (update: (list: Source[]) => Source[]) => setForm((f) => ({ ...f, sources: update(f.sources), coverage: null, sectionIds: [], conceptIds: [] }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (problems.length) {
      setAttempted(true);
      if (problems.some((p) => p.option)) setShowOptions(true);
      return;
    }
    setBusy(true);
    setSubmitError(null);
    try {
      const { url, body } = exerciseRequest(form, context);
      const r = await api.post<{ id: string; subjectId: string | null }>(url, body);
      router.push(`${exercisesBase(r.subjectId)}/${r.id}${form.asPdf ? "?pdf=1" : ""}`);
    } catch (err) {
      setSubmitError(errText(err, "La création a échoué."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6">
      <Link href={back} className="mb-3 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="h-4 w-4" aria-hidden /> Retour</Link>
      <h1 className="typo-h1">Créer un exercice</h1>

      {!setup.aiConfigured && <p role="alert" className="mt-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">Le service d&apos;IA n&apos;est pas configuré : la génération d&apos;exercices est indisponible.</p>}

      <fieldset className="mt-5">
        <legend className="sr-only">Que voulez-vous faire ?</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {GOALS.map(({ goal, title, text, icon: Icon }) => (
            <label key={goal} className={cn("flex cursor-pointer items-start gap-3 rounded-2xl border bg-card p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", form.goal === goal ? "border-primary bg-primary/5" : "hover:bg-muted/40")}>
              <input type="radio" name="goal" className="sr-only" checked={form.goal === goal} onChange={() => set({ goal })} />
              <Icon className={cn("mt-0.5 h-5 w-5 shrink-0", form.goal === goal ? "text-primary" : "text-muted-foreground")} aria-hidden />
              <span><span className="block text-sm font-semibold">{title}</span><span className="typo-meta">{text}</span></span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="mt-4 space-y-6 rounded-3xl border bg-card p-5">
        {meta.documents && (
          <div className="space-y-3">
            <SourcesPicker key="sources" {...meta.documents} subjectId={subjectId} sources={form.sources} taken={form.goal === "course" ? form.extras.length : 0} onChange={changeSources} onUploading={(delta) => setUploading((n) => n + delta)} />
            <GoalHint goal={form.goal} sources={form.sources} onPick={(goal) => set({ goal })} />
          </div>
        )}
        {form.goal === "course" && (
          <SourcesPicker key="extras" title={<>Fichiers en plus <span className="font-normal text-muted-foreground">(facultatif)</span></>} hint="Un TD sert de modèle de questions ; un autre document complète le cours." subjectId={subjectId} sources={form.extras} taken={form.sources.length} onChange={(update) => setForm((f) => ({ ...f, extras: update(f.extras).filter((x) => !f.sources.some((s) => s.id === x.id)) }))} onUploading={(delta) => setUploading((n) => n + delta)} />
        )}

        {form.goal !== "reproduce" && (
          <div className="space-y-1.5">
            <Label htmlFor="ex-request">{form.goal === "free" ? "Que voulez-vous travailler ?" : <>Une précision ? <span className="font-normal text-muted-foreground">(facultatif)</span></>}</Label>
            {form.goal === "free" ? (
              <Textarea id="ex-request" rows={3} maxLength={300} value={form.request} onChange={(e) => set({ request: e.target.value })} placeholder="Ex. : Bases de données, jointures et sous-requêtes" />
            ) : (
              <Input id="ex-request" maxLength={300} value={form.request} onChange={(e) => set({ request: e.target.value })} placeholder="Ex. : insister sur les jointures" />
            )}
          </div>
        )}

        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          {form.goal !== "reproduce" && (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="ex-count">Questions</Label>
                <Input id="ex-count" type="number" min={1} max={setup.maxQuestions} value={form.count} onChange={(e) => set({ count: e.target.value })} className="w-24" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ex-difficulty">Difficulté</Label>
                <Select value={values.difficulty} onValueChange={(v) => set({ difficulty: v as DifficultyChoice })}>
                  <SelectTrigger id="ex-difficulty" className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {form.goal === "similar" && <SelectItem value="same">Comme les anciens</SelectItem>}
                    {DIFFICULTIES.map((d) => <SelectItem key={d} value={d}>{DIFFICULTY_LABEL[d]}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </>
          )}
          <Pills name="format" legend="Format" value={form.asPdf ? "pdf" : "app"} options={[{ value: "app", label: "Dans Niala", icon: MonitorPlay }, { value: "pdf", label: "En PDF", icon: FileDown }]} onChange={(v) => set({ asPdf: v === "pdf" })} />
        </div>

        <div className="border-t pt-4">
          <button type="button" aria-expanded={showOptions} aria-controls="ex-options" onClick={() => setShowOptions((open) => !open)} className="flex w-full items-center justify-between gap-3 text-left">
            <span className="min-w-0"><span className="block text-sm font-medium">Plus d&apos;options</span>{!showOptions && <span className="typo-meta">{summary}</span>}</span>
            <ChevronDown className={cn("h-4 w-4 shrink-0 text-muted-foreground transition-transform", showOptions && "rotate-180")} aria-hidden />
          </button>
          {showOptions && <div id="ex-options" className="mt-5"><CreateOptions form={form} values={values} analysis={analysis} set={set} /></div>}
        </div>
      </div>

      <div className="mt-4">
        {attempted && problems.length > 0 && <ul role="alert" className="mb-3 text-sm text-destructive">{problems.map((p) => <li key={p.message}>{p.message}</li>)}</ul>}
        {submitError && <p role="alert" className="mb-3 text-sm font-medium text-destructive">{submitError}</p>}
        <Button type="submit" size="lg" disabled={busy || !setup.aiConfigured} className="w-full gap-2 sm:w-auto">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Sparkles className="h-4 w-4" aria-hidden />}
          {busy ? meta.busy : meta.submit}
        </Button>
      </div>
    </form>
  );
}
