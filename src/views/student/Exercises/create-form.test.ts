import { describe, expect, it } from "vitest";
import { exerciseConfigSchema, freeExerciseConfigSchema, similarExerciseConfigSchema } from "@/server/domain/exercise-model";
import { importConfigSchema } from "@/server/services/exercises/import";
import { EMPTY_FORM, exerciseRequest, formProblems, resolveForm, type ExerciseForm, type FormContext, type Source } from "./create-form";

const doc = (id: string, patch: Partial<Source> = {}): Source => ({ id, name: `${id}.pdf`, ready: true, kind: "course", ...patch });
const ctx: FormContext = { maxQuestions: 40, analysis: null, uploading: false, field: "DASI 3" };
const form = (patch: Partial<ExerciseForm>): ExerciseForm => ({ ...EMPTY_FORM, ...patch });
const messages = (patch: Partial<ExerciseForm>, c = ctx) => formProblems(form(patch), c).map((p) => p.message).join(" ");

describe("requête envoyée : acceptée par le serveur pour chaque objectif", () => {
  it("cours et fichiers en plus", () => {
    const { url, body } = exerciseRequest(form({ goal: "course", sources: [doc("a")], extras: [doc("b")], request: " jointures " }), ctx);
    expect(url).toBe("/api/exercises");
    expect(exerciseConfigSchema.parse(body)).toMatchObject({ documentId: "a", documentIds: ["a"], extraIds: ["b"], focus: "jointures", difficulty: "progressive", coverage: { mode: "all" } });
  });
  it("anciens exercices : même niveau par défaut, sinon celui choisi", () => {
    const f = form({ goal: "similar", sources: [doc("a")], extras: [doc("b")] });
    const { body } = exerciseRequest(f, ctx);
    expect(similarExerciseConfigSchema.parse(body)).toMatchObject({ documentIds: ["a"], questionCount: 10 });
    expect(body).not.toHaveProperty("difficulty");
    expect(exerciseRequest({ ...f, difficulty: "difficile" }, ctx).body).toMatchObject({ difficulty: "difficile" });
  });
  it("reproduction", () => {
    const { url, body } = exerciseRequest(form({ goal: "reproduce", sources: [doc("a"), doc("b")] }), ctx);
    expect(url).toBe("/api/exercises/import");
    expect(importConfigSchema.parse(body)).toMatchObject({ documentId: "a", documentIds: ["a", "b"] });
  });
  it("simple thème, avec la filière du profil", () => {
    const { body } = exerciseRequest(form({ goal: "free", request: "Jointures SQL", difficulty: "same" }), ctx);
    expect(freeExerciseConfigSchema.parse(body)).toMatchObject({ subject: "Jointures SQL", levelOther: "DASI 3", difficulty: "progressive" });
  });
});

describe("contrôles", () => {
  it("demande ce dont l'objectif a besoin, et rien d'autre", () => {
    expect(messages({ goal: "course" })).toContain("un cours");
    expect(messages({ goal: "similar" })).toContain("anciens exercices");
    expect(messages({ goal: "free" })).toContain("Décrivez");
    expect(messages({ goal: "reproduce", sources: [doc("a")], count: "", types: [] })).toBe("");
    expect(messages({ goal: "similar", sources: [doc("a")], types: [] })).toBe("");
    expect(messages({ goal: "free", request: "Jointures", sources: [doc("a", { ready: false })] })).toBe("");
  });
  it("attend la fin de la lecture des fichiers", () => {
    expect(messages({ goal: "course", sources: [doc("a")] }, { ...ctx, uploading: true })).toContain("patientez");
  });
  it("signale un barème ou un nombre de questions impossible", () => {
    const base = { goal: "course" as const, sources: [doc("a")] };
    expect(messages({ ...base, count: "41" })).toContain("Maximum 40");
    expect(messages({ ...base, scale: "custom", customScale: "2" })).toContain("trop petit");
    expect(messages({ ...base, scale: "custom", customScale: "12,3" })).toContain("multiple");
    expect(messages({ ...base, scale: "custom", customScale: "12,5" })).toBe("");
  });
});

describe("valeurs effectives", () => {
  it("un TD en plus fait proposer des questions rédigées, sauf si l'étudiant a choisi ses types", () => {
    const f = form({ sources: [doc("a")], extras: [doc("td", { kind: "sheet" })] });
    expect(resolveForm(f, ctx).types).toContain("practical");
    expect(resolveForm({ ...f, extras: [doc("b")] }, ctx).types).not.toContain("practical");
    expect(resolveForm({ ...f, types: ["true_false"] }, ctx).types).toEqual(["true_false"]);
  });
  it("impose la correction finale en mode examen", () => {
    expect(resolveForm(form({ mode: "examen", correction: "immediate" }), ctx).correction).toBe("final");
  });
  it("la révision ciblée ne vise les notions difficiles que si le cours est analysé", () => {
    const analysis = { concepts: [{ id: "c", name: "C", importance: 3 }] } as FormContext["analysis"];
    const f = form({ mode: "revision", sources: [doc("a")] });
    expect(resolveForm(f, ctx).coverage).toBe("all");
    expect(resolveForm(f, { ...ctx, analysis }).coverage).toBe("hard");
  });
});
