import { requireUser } from "@/server/core/auth";
import { handle, limit } from "@/server/core/api-helpers";
import { getPrintable } from "@/server/services/exercises/printable";

export const maxDuration = 180;

/** Contenu du PDF : le sujet, ou le corrigé avec `?corrige=1`. */
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    limit(`exercise-print:${user.id}`, 30, 10 * 60_000);
    const { id } = await ctx.params;
    return getPrintable(user.id, id, new URL(req.url).searchParams.get("corrige") === "1");
  });
}
