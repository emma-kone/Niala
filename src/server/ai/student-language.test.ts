import { describe, expect, it } from "vitest";
import { STUDENT_LANGUAGE } from "./student-language";

describe("langage des étudiants", () => {
  it.each(["cccc", "pkoi", "bjr", "on dit quoi", "yako", "môgô", "soutra", "compo", "mon vieuuux", "c'est gâté", "kanké"])("connaît « %s »", (word) => expect(STUDENT_LANGUAGE).toContain(word));
  it("reste assez court pour accompagner chaque message", () => expect(STUDENT_LANGUAGE.length).toBeLessThan(7000));
});
