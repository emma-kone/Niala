import { describe, expect, it } from "vitest";
import { numberQuestions } from "./exercise-numbering";

const q = (position: number, index?: number) => ({ position, payload: index ? { group: { index, title: `Exercice ${index}` } } : {} });

describe("numérotation des questions", () => {
  it("repart à 1 à chaque exercice, sans changer l'identifiant de la question", () => {
    const numbers = numberQuestions([q(1, 1), q(2, 1), q(3, 1), q(4, 2), q(5, 2)]);
    expect([...numbers].map(([position, n]) => [position, n.number])).toEqual([[1, 1], [2, 2], [3, 3], [4, 1], [5, 2]]);
    expect(numbers.get(4)!.label).toBe("Exercice 2 · question 1");
  });
  it("reste continue sans exercices distincts", () => {
    expect([...numberQuestions([q(1), q(2)]).values()].map((n) => n.label)).toEqual(["question 1", "question 2"]);
    expect(numberQuestions([q(1, 1), q(2, 1)]).get(2)).toEqual({ number: 2, group: null, label: "question 2" });
  });
});
