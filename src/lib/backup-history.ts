import { randomUUID } from "node:crypto";
import { queryEstate } from "@/lib/storage/pool";

export type BackupOperationType =
  | "BACKUP_CREATE"
  | "BACKUP_DOWNLOAD"
  | "RESTORE_MERGE"
  | "RESTORE_UPDATE_MERGE"
  | "RESTORE_FULL"
  | "RESTORE_FAILED";

export interface BackupAuditEntry {
  id: string;
  operationType: BackupOperationType;
  actor: string;
  occurredAt: string;
  fileSizeBytes: number;
  recordCounts: Record<string, number>;
  restorationMode: string | null;
  status: "SUCCESS" | "FAILED";
  errorSummary: string | null;
}

const CREATE_HISTORY_TABLE_SQL = `
CREATE TABLE IF NOT EXISTS public.estate_backup_history (
  id text PRIMARY KEY,
  operation_type text NOT NULL CHECK (operation_type IN (
    'BACKUP_CREATE',
    'BACKUP_DOWNLOAD',
    'RESTORE_MERGE',
    'RESTORE_UPDATE_MERGE',
    'RESTORE_FULL',
    'RESTORE_FAILED'
  )),
  actor text NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  file_size_bytes bigint NOT NULL DEFAULT 0 CHECK (file_size_bytes >= 0),
  record_counts jsonb NOT NULL DEFAULT '{}'::jsonb,
  restoration_mode text,
  status text NOT NULL CHECK (status IN ('SUCCESS', 'FAILED')),
  error_summary text
);
`;

export async function recordBackupAudit(entry: Omit<BackupAuditEntry, "id" | "occurredAt"> & { id?: string }): Promise<void> {
  if (!process.env.DATABASE_URL) return;
  const id = entry.id || `aud_${Date.now()}_${randomUUID().slice(0, 8)}`;
  try {
    await queryEstate(CREATE_HISTORY_TABLE_SQL);
    await queryEstate(
      `
      INSERT INTO public.estate_backup_history (
        id, operation_type, actor, file_size_bytes, record_counts, restoration_mode, status, error_summary
      ) VALUES ($1, $2, $3, $4::bigint, $5::text::jsonb, $6, $7, $8);
      `,
      [
        id,
        entry.operationType,
        entry.actor,
        String(Math.max(0, Math.trunc(entry.fileSizeBytes))),
        JSON.stringify(entry.recordCounts || {}),
        entry.restorationMode || "",
        entry.status,
        entry.errorSummary || "",
      ]
    );
  } catch {
    // Audit logging must not crash unit-test environments without PostgreSQL
  }
}

export async function listBackupHistory(limit = 30): Promise<BackupAuditEntry[]> {
  if (!process.env.DATABASE_URL) return [];
  const safeLimit = Math.max(1, Math.min(100, Math.trunc(limit)));
  try {
    await queryEstate(CREATE_HISTORY_TABLE_SQL);
    const raw = await queryEstate(
      `
      SELECT COALESCE(json_agg(row_data), '[]'::json)::text AS value
      FROM (
        SELECT
          id,
          operation_type AS "operationType",
          actor,
          occurred_at AS "occurredAt",
          file_size_bytes AS "fileSizeBytes",
          record_counts AS "recordCounts",
          NULLIF(restoration_mode, '') AS "restorationMode",
          status,
          NULLIF(error_summary, '') AS "errorSummary"
        FROM public.estate_backup_history
        ORDER BY occurred_at DESC
        LIMIT ${safeLimit}
      ) row_data;
      `
    );
    return raw ? (JSON.parse(raw) as BackupAuditEntry[]) : [];
  } catch {
    return [];
  }
}
