import { estateRoute } from "@/lib/estate-route";
import { listBackupHistory } from "@/lib/backup-history";
import { resolveActiveSession } from "@/lib/session-server";
import { NextRequest, NextResponse } from "next/server";

export const GET = estateRoute(async function GET(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ error: "Only an administrator can view backup history." }, { status: 403 });

  const history = await listBackupHistory(50);
  return NextResponse.json(
    { history },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
});
