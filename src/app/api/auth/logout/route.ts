import { NextResponse } from "next/server";
import { clearSessionCookie, getCurrentUser } from "@/server/core/auth";
import { handle } from "@/server/core/api-helpers";
import { track } from "@/server/analytics/track";

export async function POST() {
  return handle(async () => {
    const user = await getCurrentUser();
    if (user) track(user.id, "auth.logout");
    await clearSessionCookie();
    return NextResponse.json({ ok: true });
  });
}
