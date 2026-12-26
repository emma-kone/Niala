import { requireUser } from "@/server/core/auth";
import { handle, limit, readJson } from "@/server/core/api-helpers";
import { streamJson } from "@/server/core/ndjson";
import { askDiagramAssistant, diagramAssistantSchema } from "@/server/services/labs/diagrams";

export const maxDuration = 120;

/** Assistant IA du laboratoire de diagrammes : il voit le diagramme affiché et peut en proposer une version modifiée. Réponse en flux de lignes JSON : {type:"delta"}… puis {type:"done"} ou {type:"error"}. */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  let prepared: { userId: string; id: string; input: ReturnType<typeof diagramAssistantSchema.parse> };
  // Authentification, limite et validation répondent avant d'ouvrir le flux, avec leur vrai code HTTP.
  try {
    const user = await requireUser();
    limit(`lab-diagram-assistant:${user.id}`, 20, 60_000);
    prepared = { userId: user.id, id: (await ctx.params).id, input: diagramAssistantSchema.parse(await readJson<unknown>(req)) };
  } catch (err) {
    return handle(async () => {
      throw err;
    });
  }

  return streamJson("lab diagram assistant", (send) => askDiagramAssistant(prepared.userId, prepared.id, prepared.input, send));
}
