import { estateRoute } from "@/lib/estate-route";
import { resetAllData } from "@/lib/db-storage";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import { resolveActiveSession } from "@/lib/session-server";
import { NextRequest, NextResponse } from "next/server";

export const POST = estateRoute(async function POST(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) return NextResponse.json({ success: false, error: "Sign in to continue." }, { status: 401 });
  if (session.role !== "ADMIN") return NextResponse.json({ success: false, error: "Only an administrator can reset estate records." }, { status: 403 });
  try {
    resetAllData();
    return NextResponse.json({ success: true, message: "Estate records were reset and a recovery snapshot was saved." });
  } catch (error) {
    return NextResponse.json({ success: false, error: getErrorMessage(error) }, { status: 500 });
  }
});
