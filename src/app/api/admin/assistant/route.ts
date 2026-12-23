import { handle, limit, readJson } from "@/server/core/api-helpers";
import { streamJson } from "@/server/core/ndjson";
import { assistantInputSchema, runAssistant } from "@/server/admin/assistant/assistant";
import { PERMISSIONS } from "@/server/admin/rbac";
import { requireAdmin } from "@/server/admin/session";

// Un message peut enchaîner plusieurs lectures et appels au modèle.
export const maxDuration = 120;

/**
 * Assistant IA du back-office (tout administrateur ; les outils sont filtrés par rôle côté serveur).
 * Avec `Accept: application/x-ndjson` : flux de lignes JSON ({type:"status"|"delta"|"proposal"}… puis "done" ou "error").
 * Sans : réponse JSON classique.
 */
export async function POST(req: Request) {
  const streaming = (req.headers.get("accept") ?? "").includes("application/x-ndjson");

  // Authentification, limite et validation répondent AVANT d'ouvrir le flux, avec leur vrai code HTTP.
  let prepared: { admin: Awaited<ReturnType<typeof requireAdmin>>; body: unknown };
  try {
    const admin = await requireAdmin([...PERMISSIONS]);
    limit(`admin-assistant:${admin.id}`, 15, 60_000);
    const body = await readJson<unknown>(req);
    assistantInputSchema.parse(body);
    prepared = { admin, body };
  } catch (err) {
    return handle(async () => {
      throw err;
    });
  }

  if (!streaming) return handle(() => runAssistant(prepared.admin, prepared.body, { signal: req.signal }));

  return streamJson("admin-assistant stream", (send) => runAssistant(prepared.admin, prepared.body, { signal: req.signal, emit: send }));
}
