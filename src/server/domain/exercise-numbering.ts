// Numéro affiché d'une question. `position` reste son identifiant dans toute la feuille ; à l'écran et dans le PDF, la
// numérotation repart à 1 à chaque exercice (« Exercice 2 · question 1 »).

export interface QuestionGroup {
  index: number;
  title: string;
}
export interface QuestionNumber {
  number: number;
  /** Exercice de la question, seulement si la feuille en contient plusieurs. */
  group: QuestionGroup | null;
  /** « question 3 », ou « Exercice 2 · question 1 » si la feuille contient plusieurs exercices. */
  label: string;
}

export function numberQuestions(questions: { position: number; payload: Record<string, unknown> }[]): Map<number, QuestionNumber> {
  const groupOf = (payload: Record<string, unknown>) => payload.group as QuestionGroup | undefined;
  const several = new Set(questions.map((q) => groupOf(q.payload)?.index)).size > 1;
  const counts = new Map<number | undefined, number>();
  return new Map(questions.map(({ position, payload }) => {
    const group = groupOf(payload);
    const number = (counts.get(group?.index) ?? 0) + 1;
    counts.set(group?.index, number);
    return [position, { number, group: several && group ? group : null, label: several && group ? `${group.title} · question ${number}` : `question ${number}` }];
  }));
}
