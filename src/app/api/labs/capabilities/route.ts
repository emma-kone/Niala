import { requireUser } from "@/server/core/auth";
import { handle } from "@/server/core/api-helpers";
import { labCapabilities } from "@/server/services/labs/labs";

export async function GET() {
  return handle(async () => {
    await requireUser();
    return labCapabilities();
  });
}
