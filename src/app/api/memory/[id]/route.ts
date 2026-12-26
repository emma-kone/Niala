import { requireUser } from "@/server/core/auth";
import { ApiHttpError, handle } from "@/server/core/api-helpers";
import { forgetMemory } from "@/server/services/memory";

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const user = await requireUser();
    if (!(await forgetMemory(user.id, (await ctx.params).id))) throw new ApiHttpError("Souvenir introuvable.", 404);
    return { ok: true };
  });
}
