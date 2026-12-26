import { clientIp, handle, limitDurable, readJson } from "@/server/core/api-helpers";
import { appOrigin } from "@/server/core/app-origin";
import { submitGuestRequest } from "@/server/admin/support";

/** Assistance sans compte, depuis la page de connexion : la demande arrive à l'équipe, les réponses partent par e-mail. */
export async function POST(req: Request) {
  return handle(async () => {
    await limitDurable(`assistance:${clientIp(req)}`, 5, 60 * 60_000);
    return submitGuestRequest(await readJson<unknown>(req), appOrigin(req));
  });
}
