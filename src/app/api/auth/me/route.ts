import { estateRoute } from "@/lib/estate-route";
import { resolveActiveSession } from "@/lib/session-server";
import { NextRequest, NextResponse } from "next/server";

export const GET = estateRoute(async function GET(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) {
    return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  }
  return NextResponse.json(session, { headers: { "Cache-Control": "no-store" } });
});
