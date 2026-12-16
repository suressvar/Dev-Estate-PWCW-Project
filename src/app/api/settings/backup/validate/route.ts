import { estateRoute } from "@/lib/estate-route";
import { analyzeBackupImport, getMaxBackupBytes } from "@/lib/backup-restore";
import { getDatabase } from "@/lib/db-storage";
import { readLimitedBody, RequestSizeError } from "@/lib/request-body";
import { resolveActiveSession } from "@/lib/session-server";
import { NextRequest, NextResponse } from "next/server";

export const POST = estateRoute(async function POST(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Only an administrator can validate backups." }, { status: 403 });
  }

  try {
    const raw = await readLimitedBody(request, getMaxBackupBytes());
    const parsed = JSON.parse(raw);
    const { analysis } = analyzeBackupImport(parsed, getDatabase());
    return NextResponse.json(
      { analysis, fileSizeBytes: Buffer.byteLength(raw, "utf8") },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    if (error instanceof RequestSizeError) {
      return NextResponse.json({ error: "Backup file exceeds the maximum allowed size." }, { status: 413 });
    }
    if (error instanceof SyntaxError) {
      return NextResponse.json({ error: "Invalid JSON syntax in backup file." }, { status: 400 });
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to validate backup file." },
      { status: 400 }
    );
  }
});
