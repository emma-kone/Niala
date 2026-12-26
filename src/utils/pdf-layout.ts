// Calculs de mise en page des PDF, sans navigateur (voir html-to-pdf.ts).

// ── Découpage en pages ───────────────────────────────────────────────────────

export interface Span {
  top: number;
  bottom: number;
  /** Bloc à garder entier si possible (tableau, question) ; une ligne de texte, elle, n'est jamais coupée. */
  soft?: boolean;
}

/** Positions de début de chaque page : aucune ligne n'est coupée, et un bloc n'est repoussé que si la page reste assez remplie. */
export function paginate(spans: Span[], total: number, pageHeight: number): number[] {
  const starts = [0];
  for (let start = 0; start + pageHeight < total; ) {
    let cut = start + pageHeight;
    for (let moved = true; moved; ) {
      moved = false;
      for (const s of spans) {
        const floor = s.soft ? start + pageHeight * 0.4 : start;
        if (s.top < cut && s.bottom > cut && s.top > floor && s.bottom - s.top <= pageHeight) {
          cut = s.top;
          moved = true;
        }
      }
    }
    starts.push(cut);
    start = cut;
  }
  return starts;
}

// ── Puces et numéros de liste ────────────────────────────────────────────────

const ROMAN: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
const roman = (n: number) => ROMAN.reduce((s, [value, sign]) => { while (n >= value) { s += sign; n -= value; } return s; }, "");
const alpha = (n: number): string => (n > 0 ? alpha(Math.floor((n - 1) / 26)) + String.fromCharCode(97 + ((n - 1) % 26)) : "");

/** Texte de la puce ou du numéro pour une valeur CSS `list-style-type`. */
export function markerText(type: string, n: number): string {
  if (/^["']/.test(type)) return type.slice(1, -1).trim();
  switch (type) {
    case "none": return "";
    case "disc": return "•";
    case "circle": return "○";
    case "square": return "■";
    case "lower-alpha": return `${alpha(n)}.`;
    case "upper-alpha": return `${alpha(n).toUpperCase()}.`;
    case "lower-roman": return `${roman(n)}.`;
    case "upper-roman": return `${roman(n).toUpperCase()}.`;
    default: return `${n}.`;
  }
}
