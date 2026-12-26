// Mémoire de Niala : ce qui peut être retenu d'un étudiant, et sous quelle forme.

export const MEMORY_KINDS = {
  apprentissage: "Façon d'apprendre et de réfléchir",
  langage: "Façon de parler",
  objectif: "Objectifs et échéances",
  difficulte: "Points difficiles",
  reussite: "Réussites",
  gout: "Goûts et centres d'intérêt",
} as const;
export type MemoryKind = keyof typeof MEMORY_KINDS;

/** Au-delà, le souvenir le plus ancien laisse sa place. */
export const MAX_MEMORIES = 40;
export const MEMORY_MAX_CHARS = 180;

export const isMemoryKind = (v: unknown): v is MemoryKind => typeof v === "string" && Object.hasOwn(MEMORY_KINDS, v);

/** Une seule ligne, courte, sans balise ni caractère de contrôle : un souvenir est relu par l'IA à chaque message. */
export const cleanMemory = (v: unknown): string => (typeof v === "string" ? v.replace(/[^\p{L}\p{N} .,;:!?%+#'’«»()/-]/gu, " ").replace(/\s+/g, " ").trim().slice(0, MEMORY_MAX_CHARS).trim() : "");
