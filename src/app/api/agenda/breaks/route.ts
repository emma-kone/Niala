import { requireUser } from "@/server/core/auth";
import { handle, readJson } from "@/server/core/api-helpers";
import { breakSchema, createBreak, listBreaks } from "@/server/services/agenda/tasks";

export async function GET(req: Request) {
  return handle(async () => ({ breaks: await listBreaks((await requireUser()).id, new URL(req.url).searchParams.get("scheduleId")) }));
}

export async function POST(req: Request) {
  return handle(async () => ({ break: await createBreak((await requireUser()).id, breakSchema.parse(await readJson<unknown>(req))) }));
}
