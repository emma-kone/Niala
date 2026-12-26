"use client";

import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/cn";
import { CORRECTION_MODES, EXERCISE_MODES, MODE_META, PROGRAMMING_TYPES, QUESTION_TYPES, TYPE_LABEL, type CorrectionMode, type ExerciseMode, type QuestionType } from "@/server/domain/exercise-types";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import type { Coverage, ExerciseForm, resolveForm, Scale } from "./create-form";
import type { ExerciseOptions } from "./types";

const TYPE_HINT: Partial<Record<QuestionType, string>> = {
  code: "Corrigé par tests exécutés quand la solution de référence est vérifiable.",
  sql: "Corrigé par comparaison à la requête de référence.",
  practical: "À proposer seulement si le cours contient des exercices ou des procédures.",
};
export const CORRECTION_META: Record<CorrectionMode, { label: string; text: string }> = {
  immediate: { label: "En temps réel", text: "L'explication s'affiche après chaque réponse." },
  final: { label: "À la fin", text: "Vous validez tout, puis l'IA détaille la correction." },
};
const SCALES: { value: Scale; label: string }[] = [{ value: "10", label: "Sur 10" }, { value: "20", label: "Sur 20" }, { value: "100", label: "Sur 100" }, { value: "custom", label: "Autre" }];

/** Choix unique entre quelques valeurs courtes. */
export function Pills<T extends string>({ name, legend, value, options, disabled, onChange, children }: {
  name: string;
  legend: string;
  value: T;
  options: { value: T; label: string; icon?: LucideIcon }[];
  disabled?: boolean;
  onChange: (value: T) => void;
  children?: React.ReactNode;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="mb-1.5 text-sm font-medium leading-none">{legend}</legend>
      <div className={cn("flex flex-wrap items-center gap-1.5", disabled && "opacity-60")}>
        {options.map(({ value: v, label, icon: Icon }) => (
          <label key={v} className={cn("flex h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring", disabled ? "cursor-not-allowed" : "cursor-pointer", value === v ? "border-primary bg-primary/5 font-medium" : "hover:bg-muted/40")}>
            <input type="radio" name={name} className="sr-only" checked={value === v} onChange={() => onChange(v)} />
            {Icon && <Icon className="h-3.5 w-3.5" aria-hidden />} {label}
          </label>
        ))}
        {children}
      </div>
    </fieldset>
  );
}

const toggle = <T,>(list: T[], value: T, on: boolean) => (on ? [...list, value] : list.filter((x) => x !== value));

interface OptionsProps {
  form: ExerciseForm;
  values: ReturnType<typeof resolveForm>;
  analysis: ExerciseOptions | null;
  set: (patch: Partial<ExerciseForm>) => void;
}

function CoverageOptions({ form, values, analysis, set }: OptionsProps) {
  const sections = analysis?.analysis ? analysis.sections : [];
  const concepts = analysis?.analysis ? analysis.concepts : [];
  const reason = form.sources.length !== 1 ? "un seul cours requis" : analysis?.analysis ? "rien de tel dans l'analyse" : "analysez d'abord le document";
  const choices: [Coverage, string, boolean][] = [
    ["all", "Tout le contenu", true],
    ["sections", "Certaines sections", sections.length > 0],
    ["concepts", "Certaines notions", concepts.length > 0],
    ["hard", "Les notions difficiles ou principales", concepts.length > 0],
  ];
  return (
    <fieldset>
      <legend className="text-sm font-medium">Couverture du cours</legend>
      <div className="mt-2 grid gap-x-4 gap-y-1.5 sm:grid-cols-2">
        {choices.map(([value, label, available]) => (
          <label key={value} className={cn("flex items-center gap-2 text-sm", !available && "opacity-50")}>
            <input type="radio" name="coverage" checked={values.coverage === value} disabled={!available} onChange={() => set({ coverage: value })} />
            <span>{label}{!available && <span className="typo-meta"> ({reason})</span>}</span>
          </label>
        ))}
      </div>
      {values.coverage === "sections" && (
        <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-2xl border p-2" aria-label="Sections">
          {sections.map((s) => (
            <li key={s.id} style={{ paddingLeft: s.level * 14 }}>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.sectionIds.includes(s.id)} onCheckedChange={(c) => set({ sectionIds: toggle(form.sectionIds, s.id, c === true) })} />
                {s.numbering && <span className="text-xs font-semibold text-muted-foreground">{s.numbering}</span>} {s.label}
              </label>
            </li>
          ))}
        </ul>
      )}
      {values.coverage === "concepts" && (
        <ul className="mt-3 max-h-56 space-y-1 overflow-y-auto rounded-2xl border p-2" aria-label="Notions">
          {concepts.map((c) => (
            <li key={c.id}>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={form.conceptIds.includes(c.id)} onCheckedChange={(on) => set({ conceptIds: toggle(form.conceptIds, c.id, on === true) })} />
                {c.name}{c.importance === 3 && <span className="typo-meta">principale</span>}
              </label>
            </li>
          ))}
        </ul>
      )}
      {values.coverage === "hard" && <p className="typo-meta mt-2">Notions que vous maîtrisez le moins ; à défaut d&apos;historique, notions principales du cours.</p>}
    </fieldset>
  );
}

/** Réglages secondaires : chacun a une valeur par défaut, l'étudiant peut ne jamais les ouvrir. */
export function CreateOptions({ form, values, analysis, set }: OptionsProps) {
  const { count, types, practicePercent, hasTheory } = values;
  const practiceCount = Number.isInteger(count) && count > 0 ? Math.round((count * practicePercent) / 100) : 0;
  return (
    <div className="space-y-6">
      {values.choosesTypes && (
        <fieldset>
          <legend className="text-sm font-medium">Types de questions</legend>
          <div className="mt-2 grid gap-x-4 gap-y-2 sm:grid-cols-2">
            {QUESTION_TYPES.map((t) => (
              <label key={t} className="flex cursor-pointer items-start gap-2 text-sm">
                <Checkbox checked={types.includes(t)} onCheckedChange={(c) => set({ types: toggle(types, t, c === true) })} className="mt-0.5" />
                <span>{TYPE_LABEL[t]}{TYPE_HINT[t] && types.includes(t) && <span className="typo-meta block">{TYPE_HINT[t]}</span>}</span>
              </label>
            ))}
          </div>
          {PROGRAMMING_TYPES.some((t) => types.includes(t)) && (
            <div className="mt-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-medium">Théorie et pratique</span>
                <span className="tnum text-xs font-medium">{100 - practicePercent} % théorie · {practicePercent} % pratique</span>
              </div>
              <Slider min={0} max={100} step={10} value={[practicePercent]} disabled={!hasTheory} onValueChange={([v]) => set({ practice: v })} aria-label="Part de pratique en pourcentage" />
              <p className="typo-meta">{hasTheory ? (count > 0 && Number.isInteger(count) ? `Environ ${count - practiceCount} question(s) de théorie et ${practiceCount} de pratique.` : "") : "Cochez un type théorique (QCM, définition…) pour répartir l'exercice."}</p>
            </div>
          )}
        </fieldset>
      )}

      {form.goal === "course" && <CoverageOptions form={form} values={values} analysis={analysis} set={set} />}

      <div className="grid gap-6 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="ex-mode">Mode</Label>
          <Select value={values.mode} onValueChange={(v) => set({ mode: v as ExerciseMode })}>
            <SelectTrigger id="ex-mode" className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>{EXERCISE_MODES.map((m) => <SelectItem key={m} value={m}>{MODE_META[m].label}</SelectItem>)}</SelectContent>
          </Select>
          <p className="typo-meta">{MODE_META[values.mode].text}</p>
        </div>
        <div className="space-y-1.5">
          <Pills name="correction" legend="Correction" value={values.correction} disabled={values.mode === "examen"} options={CORRECTION_MODES.map((m) => ({ value: m, label: CORRECTION_META[m].label }))} onChange={(correction) => set({ correction })} />
          <p className="typo-meta">{CORRECTION_META[values.correction].text}</p>
        </div>
        <Pills name="scale" legend="Barème" value={form.scale} options={SCALES} onChange={(scale) => set({ scale })}>
          {form.scale === "custom" && <Input aria-label="Barème personnalisé (maximum 100)" inputMode="decimal" value={form.customScale} onChange={(e) => set({ customScale: e.target.value })} className="h-9 w-20" />}
        </Pills>
        <div className="space-y-1.5">
          <Label htmlFor="ex-title">Titre</Label>
          <Input id="ex-title" value={form.title} onChange={(e) => set({ title: e.target.value })} maxLength={160} placeholder="Titre automatique" />
        </div>
      </div>

      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <Label htmlFor="ex-keep">Conserver dans Mes exercices</Label>
          <p className="typo-meta mt-0.5">{form.keep ? "Vous le retrouverez avec ses corrections." : "Exercice ponctuel : retiré après 24 h."}</p>
        </div>
        <Switch id="ex-keep" checked={form.keep} onCheckedChange={(keep) => set({ keep })} />
      </div>
    </div>
  );
}
