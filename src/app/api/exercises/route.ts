import { requireUser } from "@/server/core/auth";
import { handle, limit, readJson } from "@/server/core/api-helpers";
import { generateExercise, generateFreeExercise } from "@/server/services/exercises/generation";
import { generateSimilarExercise } from "@/server/services/exercises/similar";
import { listExercises } from "@/server/services/exercises/attempts";

export const maxDuration = 300;

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const sp = new URL(req.url).searchParams;
    return { exercises: await listExercises(user.id, { subjectId: sp.get("subjectId") || undefined, documentId: sp.get("documentId") || undefined }) };
  });
}

/** Génère un exercice à partir d'un cours, d'anciens exercices ou d'un simple thème (la configuration est validée côté serveur). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    limit(`exercise-generate:${user.id}`, 10, 10 * 60_000);
    const body = await readJson<{ source?: string }>(req);
    if (body?.source === "free") return generateFreeExercise(user.id, body);
    return body?.source === "similar" ? generateSimilarExercise(user.id, body) : generateExercise(user.id, body);
  });
}
