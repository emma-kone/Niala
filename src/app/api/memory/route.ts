import { requireUser } from "@/server/core/auth";
import { handle } from "@/server/core/api-helpers";
import { forgetAll, listMemories } from "@/server/services/memory";

export async function GET() {
  return handle(async () => ({ memories: await listMemories((await requireUser()).id) }));
}

/** Efface tout ce que Niala a retenu de l'étudiant. */
export async function DELETE() {
  return handle(async () => {
    await forgetAll((await requireUser()).id);
    return { ok: true };
  });
}
