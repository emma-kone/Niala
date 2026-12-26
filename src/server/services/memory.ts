import { db } from "@/server/core/db";
import { MAX_MEMORIES, type MemoryKind } from "@/server/domain/memory";

// ─────────────────────────────────────────────────────────────────────────────
// Souvenirs de Niala sur un étudiant. Écrits par l'assistant, visibles et effaçables par l'étudiant dans Paramètres.
// L'effacement est définitif (pas de suppression douce) : « oublie ça » doit vouloir dire oublier.
// ─────────────────────────────────────────────────────────────────────────────

export const listMemories = (userId: string) => db.studentMemory.findMany({ where: { userId }, orderBy: { updatedAt: "desc" }, select: { id: true, kind: true, content: true, updatedAt: true } });

/** Retient une information, ou met à jour le souvenir `replaceId`. Une information déjà connue est seulement rafraîchie. */
export async function saveMemory(userId: string, kind: MemoryKind, content: string, replaceId?: string) {
  const existing = await listMemories(userId);
  const target = existing.find((m) => m.id === replaceId) ?? existing.find((m) => m.content.toLowerCase() === content.toLowerCase());
  if (target) await db.studentMemory.updateMany({ where: { id: target.id, userId }, data: { kind, content } });
  else {
    await db.studentMemory.create({ data: { userId, kind, content } });
    const extra = existing.slice(MAX_MEMORIES - 1).map((m) => m.id);
    if (extra.length) await db.studentMemory.deleteMany({ where: { userId, id: { in: extra } } });
  }
}

export const forgetMemory = async (userId: string, id: string) => (await db.studentMemory.deleteMany({ where: { id, userId } })).count > 0;
export const forgetAll = (userId: string) => db.studentMemory.deleteMany({ where: { userId } });
