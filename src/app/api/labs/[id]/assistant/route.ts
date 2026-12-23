import { requireUser } from "@/server/core/auth";
import { handle, limit, readJson } from "@/server/core/api-helpers";
import { streamJson } from "@/server/core/ndjson";
import { askLabAssistant, assistantSchema } from "@/server/services/labs/assistant";

export const maxDuration = 120;

/** Assistant IA des laboratoires. Réponse en flux de lignes JSON : {type:"delta"}… puis {type:"done"} ou {type:"error"}. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  let prepared: { userId: string; id: string; input: ReturnType<typeof assistantSchema.parse> };
  // Authentification, limite et validation répondent avant d'ouvrir le flux, avec leur vrai code HTTP.
  try {
    const user = await requireUser();
    limit(`lab-assistant:${user.id}`, 20, 60_000);
    prepared = { userId: user.id, id: (await ctx.params).id, input: assistantSchema.parse(await readJson<unknown>(req)) };
  } catch (err) {
    return handle(async () => {
      throw err;
    });
  }

  return streamJson("lab assistant", (send) => askLabAssistant(prepared.userId, prepared.id, prepared.input, send));
}
