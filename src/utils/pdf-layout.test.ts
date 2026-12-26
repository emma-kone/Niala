import { describe, expect, it } from "vitest";
import { markerText, paginate } from "./pdf-layout";

describe("PDF : découpage en pages", () => {
  it("ne coupe jamais une ligne et couvre tout le contenu", () => {
    const lines = Array.from({ length: 100 }, (_, i) => ({ top: i * 30, bottom: i * 30 + 25 }));
    const starts = paginate(lines, 3000, 1000);
    expect(starts).toEqual([0, 990, 1980, 2970]);
    for (const cut of starts) expect(lines.some((l) => l.top < cut && l.bottom > cut)).toBe(false);
  });
  it("garde un bloc entier s'il ne laisse pas la page presque vide", () => {
    expect(paginate([{ top: 700, bottom: 1200, soft: true }], 1300, 1000)).toEqual([0, 700]);
    expect(paginate([{ top: 100, bottom: 1050, soft: true }], 1300, 1000)).toEqual([0, 1000]);
  });
  it("avance toujours, même avec un élément plus grand qu'une page", () => {
    expect(paginate([{ top: 0, bottom: 2500 }], 2500, 1000)).toEqual([0, 1000, 2000]);
  });
});

describe("PDF : puces et numéros", () => {
  it("reprend les styles de liste des notes", () => {
    expect(["disc", "decimal", "lower-alpha", "upper-roman", '"➤  "', "none"].map((t) => markerText(t, 4))).toEqual(["•", "4.", "d.", "IV.", "➤", ""]);
    expect(markerText("lower-alpha", 28)).toBe("ab.");
  });
});
