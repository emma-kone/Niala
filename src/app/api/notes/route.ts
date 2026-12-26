import { requireUser } from "@/server/core/auth";
import { handle } from "@/server/core/api-helpers";
import { listAllNotes } from "@/server/services/notes";

export async function GET() {
  return handle(async () => listAllNotes((await requireUser()).id));
}
