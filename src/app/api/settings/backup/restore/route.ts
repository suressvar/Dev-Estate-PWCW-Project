import { estateRoute } from "@/lib/estate-route";
import { verifyCredentials, verifyPasswordHash } from "@/lib/auth";
import { recordBackupAudit, type BackupOperationType } from "@/lib/backup-history";
import {
  analyzeBackupImport,
  applyBackupRestore,
  getMaxBackupBytes,
  type RestoreMode,
} from "@/lib/backup-restore";
import { getDatabase, saveDatabaseWithRecovery } from "@/lib/db-storage";
import { readLimitedBody, RequestSizeError } from "@/lib/request-body";
import { resolveActiveSession } from "@/lib/session-server";
import { findActiveUserAccount } from "@/lib/users-data";
import { NextRequest, NextResponse } from "next/server";

const restoreAttempts = new Map<string, { count: number; until: number }>();
let restoreInFlight = false;

const VALID_MODES = new Set<RestoreMode>(["MERGE", "UPDATE_MERGE", "FULL_RESTORE"]);

function operationForMode(mode: RestoreMode): BackupOperationType {
  if (mode === "MERGE") return "RESTORE_MERGE";
  if (mode === "UPDATE_MERGE") return "RESTORE_UPDATE_MERGE";
  return "RESTORE_FULL";
}

export const POST = estateRoute(async function POST(request: NextRequest) {
  const session = resolveActiveSession(request);
  if (!session) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 });
  if (session.role !== "ADMIN") {
    return NextResponse.json({ error: "Only an administrator can restore backups." }, { status: 403 });
  }

  const now = Date.now();
  for (const [k, v] of restoreAttempts) {
    if (v.until <= now) restoreAttempts.delete(k);
  }
  const actorKey = session.username.toLowerCase();
  const prev = restoreAttempts.get(actorKey);
  if (prev && prev.count >= 10) {
    return NextResponse.json(
      { error: "Too many restoration attempts. Please wait 15 minutes before retrying." },
      { status: 429 }
    );
  }

  if (restoreInFlight) {
    return NextResponse.json(
      { error: "Another restoration operation is currently in progress. Please wait." },
      { status: 409 }
    );
  }

  restoreInFlight = true;
  let sizeBytes = 0;
  let requestedMode: string | null = null;
  let backupId = "unknown";

  try {
    const raw = await readLimitedBody(request, getMaxBackupBytes());
    sizeBytes = Buffer.byteLength(raw, "utf8");
    const body = JSON.parse(raw) as {
      mode?: unknown;
      backup?: unknown;
      password?: unknown;
      confirmFullRestore?: unknown;
    };

    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Invalid restore request payload." }, { status: 400 });
    }

    if (typeof body.mode !== "string" || !VALID_MODES.has(body.mode as RestoreMode)) {
      return NextResponse.json({ error: "Select a valid restoration mode (MERGE, UPDATE_MERGE, or FULL_RESTORE)." }, { status: 400 });
    }
    const mode = body.mode as RestoreMode;
    requestedMode = mode;

    // Re-authentication required for destructive FULL_RESTORE
    if (mode === "FULL_RESTORE") {
      if (body.confirmFullRestore !== true) {
        return NextResponse.json({ error: "Explicit confirmation is required for Full Restore." }, { status: 400 });
      }
      if (typeof body.password !== "string" || !body.password) {
        return NextResponse.json({ error: "Administrator password re-authentication is required for Full Restore." }, { status: 401 });
      }
      let reauthenticated = false;
      if (session.isSystemAdmin) {
        reauthenticated = verifyCredentials(session.username, body.password);
      } else {
        const account = findActiveUserAccount(session.username);
        reauthenticated = Boolean(account && account.role === "ADMIN" && verifyPasswordHash(body.password, account.passwordHash));
      }
      if (!reauthenticated) {
        restoreAttempts.set(actorKey, { count: (prev?.count || 0) + 1, until: prev?.until || now + 15 * 60 * 1000 });
        return NextResponse.json({ error: "Administrator password verification failed." }, { status: 401 });
      }
    }

    const currentDb = getDatabase();
    const { analysis, sanitizedBackup } = analyzeBackupImport(body.backup, currentDb);
    backupId = analysis.metadata.backupId;

    if (!analysis.valid || !sanitizedBackup) {
      await recordBackupAudit({
        operationType: "RESTORE_FAILED",
        actor: session.username,
        fileSizeBytes: sizeBytes,
        recordCounts: analysis.metadata.recordCounts,
        restorationMode: mode,
        status: "FAILED",
        errorSummary: analysis.issues.map((i) => i.message).slice(0, 3).join("; "),
      });
      return NextResponse.json(
        { error: "Backup validation failed.", analysis },
        { status: 422 }
      );
    }

    const nextDb = applyBackupRestore(sanitizedBackup, currentDb, mode);
    saveDatabaseWithRecovery(nextDb);

    await recordBackupAudit({
      operationType: operationForMode(mode),
      actor: session.username,
      fileSizeBytes: sizeBytes,
      recordCounts: analysis.metadata.recordCounts,
      restorationMode: mode,
      status: "SUCCESS",
      errorSummary: null,
    });

    restoreAttempts.delete(actorKey);

    return NextResponse.json(
      {
        success: true,
        backupId,
        mode,
        impact: analysis.impacts[mode],
        recoverySnapshotSaved: true,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (error) {
    const message =
      error instanceof RequestSizeError
        ? "Backup file exceeds the maximum allowed size."
        : error instanceof SyntaxError
          ? "Invalid JSON syntax in restore request."
          : error instanceof Error
            ? error.message
            : "Restoration failed.";
    await recordBackupAudit({
      operationType: "RESTORE_FAILED",
      actor: session.username,
      fileSizeBytes: sizeBytes,
      recordCounts: {},
      restorationMode: requestedMode,
      status: "FAILED",
      errorSummary: message.slice(0, 300),
    });
    const status = error instanceof RequestSizeError ? 413 : error instanceof SyntaxError ? 400 : 500;
    return NextResponse.json({ error: message }, { status });
  } finally {
    restoreInFlight = false;
  }
});
