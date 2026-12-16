import { estateRoute } from "@/lib/estate-route";
import { createJsonBackup, formatBackupFilename } from "@/lib/backup-restore";
import { recordBackupAudit } from "@/lib/backup-history";
import { getDatabase } from "@/lib/db-storage";
import { resolveActiveSession } from "@/lib/session-server";
import { NextRequest, NextResponse } from "next/server";

async function handleExport(request: NextRequest, isDownload: boolean) {
  const session = resolveActiveSession(request);
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Only an administrator can create or download backups." }, { status: 403 });
  }

  const db = getDatabase();
  const backup = createJsonBackup(db);
  const filename = formatBackupFilename(new Date(backup.createdAt));
  const serialized = JSON.stringify(backup, null, 2);
  const sizeBytes = Buffer.byteLength(serialized, "utf8");

  await recordBackupAudit({
    id: `${backup.backupId}_${isDownload ? "dl" : "cr"}`,
    operationType: isDownload ? "BACKUP_DOWNLOAD" : "BACKUP_CREATE",
    actor: session.username,
    fileSizeBytes: sizeBytes,
    recordCounts: backup.recordCounts,
    restorationMode: null,
    status: "SUCCESS",
    errorSummary: null,
  });

  if (isDownload) {
    return new NextResponse(serialized, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "no-store, max-age=0",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  return NextResponse.json(
    { backup, filename, sizeBytes },
    { headers: { "Cache-Control": "no-store, max-age=0" } }
  );
}

export const GET = estateRoute(async function GET(request: NextRequest) {
  const download = request.nextUrl.searchParams.get("download") === "1";
  return handleExport(request, download);
});

export const POST = estateRoute(async function POST(request: NextRequest) {
  return handleExport(request, false);
});
