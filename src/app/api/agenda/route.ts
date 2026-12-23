import { requireUser } from "@/server/core/auth";
import { handle } from "@/server/core/api-helpers";
import { listRange } from "@/server/services/agenda/agenda";

/** Séances d'une période : celles de l'emploi du temps demandé (scheduleId), sinon de l'emploi du temps suivi. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = new URL(req.url).searchParams;
    return listRange(user.id, q.get("from") ?? "", q.get("to") ?? "", q.get("scheduleId"));
  });
}
