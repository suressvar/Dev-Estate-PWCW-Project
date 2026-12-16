import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { BRAND } from "@/lib/brand";
import { emptyDatabaseState } from "@/lib/storage/defaults";
import type { EstateDatabase } from "@/types/storage";

export const BACKUP_FORMAT_VERSION = "1.0.0";
export const BACKUP_SCHEMA_VERSION = 1;
export const BACKUP_APPLICATION_ID = BRAND.slug; // "dev-estates"
export const BACKUP_APPLICATION_VERSION = "0.1.0";

export function getEstateIdentifier(): string {
  return process.env.ESTATE_ID?.trim() || BRAND.slug;
}

export function getMaxBackupBytes(): number {
  const raw = process.env.ESTATE_MAX_BACKUP_BYTES;
  const parsed = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 50 * 1024 * 1024;
}

export type RestoreMode = "MERGE" | "UPDATE_MERGE" | "FULL_RESTORE";

export const BUSINESS_ARRAY_KEYS = [
  "plots",
  "crops",
  "plotCrops",
  "fertilizerLogs",
  "dieselLogs",
  "machineryLogs",
  "laborLogs",
  "productionLogs",
  "salesLogs",
  "generalPurchaseLogs",
  "employeeRoles",
  "employees",
  "attendance",
  "wages",
  "leaves",
  "expenseUnits",
  "feedPurchases",
  "medicinePurchases",
  "vaccinePurchases",
  "otherVouchers",
  "otherSales",
  "feedInventory",
  "medicineInventory",
  "vaccineInventory",
  "stockValuations",
  "ledgerGroups",
  "expenseLedgers",
  "parties",
  "godownItems",
  "godownMovements",
  "dailyLogs",
  "cropCycles",
  "cropExpenses",
  "cropIncomes",
  "workers",
  "workerAttendances",
  "workerActivityLogs",
  "wageEntries",
  "machines",
  "machineUsageLogs",
  "generalExpenses",
  "pettyCashLedger",
  "operationItems",
  "operationStockHistory",
  "cropCategories",
  "groupTypes",
  "purchaseCategories",
  "salesCategories",
] as const satisfies readonly (keyof EstateDatabase)[];

export type BusinessArrayKey = (typeof BUSINESS_ARRAY_KEYS)[number];

export const PRIMITIVE_STRING_ARRAY_KEYS = new Set<BusinessArrayKey>([
  "cropCategories",
  "groupTypes",
  "purchaseCategories",
  "salesCategories",
]);

export type BackupDataPayload = Pick<EstateDatabase, BusinessArrayKey | "referenceCounters">;

export interface EstateBackupDocument {
  applicationId: string;
  estateId: string;
  formatVersion: string;
  schemaVersion: number;
  applicationVersion: string;
  backupId: string;
  createdAt: string;
  recordCounts: Record<string, number> & { totalRecords: number };
  checksum: string;
  data: BackupDataPayload;
}

export interface ValidationIssue {
  severity: "error" | "warning";
  collection: string;
  message: string;
}

export interface RestoreImpactSummary {
  mode: RestoreMode;
  toInsert: number;
  toUpdate: number;
  skippedExisting: number;
  preservedExisting: number;
  toReplace: number;
  byCollection: Record<string, { insert: number; update: number; skip: number }>;
}

export interface BackupAnalysisResult {
  valid: boolean;
  metadata: {
    backupId: string;
    applicationId: string;
    estateId: string;
    formatVersion: string;
    schemaVersion: number;
    applicationVersion: string;
    createdAt: string;
    checksumValid: boolean;
    totalRecords: number;
    recordCounts: Record<string, number>;
  };
  issues: ValidationIssue[];
  impacts: Record<RestoreMode, RestoreImpactSummary>;
}

/** Recursively strip prototype-pollution keys (__proto__, constructor, prototype). */
export function sanitizeJsonValue<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => sanitizeJsonValue(item)) as unknown as T;
  }
  const clean: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    if (key === "__proto__" || key === "constructor" || key === "prototype") continue;
    clean[key] = sanitizeJsonValue(val);
  }
  return clean as T;
}

export function extractBusinessData(db: EstateDatabase): BackupDataPayload {
  const data = {} as Record<string, unknown>;
  for (const key of BUSINESS_ARRAY_KEYS) {
    const arr = db[key];
    data[key] = Array.isArray(arr) ? structuredClone(arr) : [];
  }
  data.referenceCounters =
    db.referenceCounters && typeof db.referenceCounters === "object" && !Array.isArray(db.referenceCounters)
      ? structuredClone(db.referenceCounters)
      : {};
  return sanitizeJsonValue(data as BackupDataPayload);
}

export function computeRecordCounts(data: BackupDataPayload): Record<string, number> & { totalRecords: number } {
  const counts: Record<string, number> = {};
  let total = 0;
  for (const key of BUSINESS_ARRAY_KEYS) {
    const len = Array.isArray(data[key]) ? data[key].length : 0;
    counts[key] = len;
    total += len;
  }
  return Object.assign(counts, { totalRecords: total });
}

export function computeBackupChecksum(input: {
  formatVersion: string;
  schemaVersion: number;
  applicationId: string;
  estateId: string;
  data: BackupDataPayload;
}): string {
  const canonical = JSON.stringify({
    formatVersion: input.formatVersion,
    schemaVersion: input.schemaVersion,
    applicationId: input.applicationId,
    estateId: input.estateId,
    data: input.data,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function formatBackupFilename(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = [
    now.getUTCFullYear(),
    pad(now.getUTCMonth() + 1),
    pad(now.getUTCDate()),
  ].join("-") + "-" + [pad(now.getUTCHours()), pad(now.getUTCMinutes()), pad(now.getUTCSeconds())].join("");
  return `${BRAND.slug}-backup-${stamp}.json`;
}

export function createJsonBackup(db: EstateDatabase, now = new Date()): EstateBackupDocument {
  const data = extractBusinessData(db);
  const applicationId = BACKUP_APPLICATION_ID;
  const estateId = getEstateIdentifier();
  const formatVersion = BACKUP_FORMAT_VERSION;
  const schemaVersion = BACKUP_SCHEMA_VERSION;
  const recordCounts = computeRecordCounts(data);
  const checksum = computeBackupChecksum({ formatVersion, schemaVersion, applicationId, estateId, data });
  const compactStamp = now.toISOString().replace(/[-:T.Z]/g, "").slice(0, 14);
  const backupId = `bkp_${compactStamp}_${randomUUID().slice(0, 8)}`;

  return {
    applicationId,
    estateId,
    formatVersion,
    schemaVersion,
    applicationVersion: BACKUP_APPLICATION_VERSION,
    backupId,
    createdAt: now.toISOString(),
    recordCounts,
    checksum,
    data,
  };
}

function getRecordIdentity(key: BusinessArrayKey, item: unknown): string | null {
  if (PRIMITIVE_STRING_ARRAY_KEYS.has(key)) {
    return typeof item === "string" ? item : null;
  }
  if (key === "operationStockHistory") {
    const entry = item as { item?: { id?: unknown }; date?: unknown };
    if (entry && typeof entry === "object" && entry.item && typeof entry.item.id === "string" && typeof entry.date === "string") {
      return `${entry.item.id}::${entry.date}`;
    }
    return null;
  }
  const obj = item as { id?: unknown };
  return obj && typeof obj === "object" && typeof obj.id === "string" && obj.id.trim().length > 0 ? obj.id : null;
}

function checkRelationships(data: BackupDataPayload, existingDb: EstateDatabase, mode: RestoreMode, issues: ValidationIssue[]) {
  const collectIds = (key: BusinessArrayKey) => {
    const ids = new Set<string>();
    const fromBackup = Array.isArray(data[key]) ? data[key] : [];
    for (const item of fromBackup) {
      const id = getRecordIdentity(key, item);
      if (id) ids.add(id);
    }
    if (mode !== "FULL_RESTORE" && Array.isArray(existingDb[key])) {
      for (const item of existingDb[key] as unknown[]) {
        const id = getRecordIdentity(key, item);
        if (id) ids.add(id);
      }
    }
    return ids;
  };

  const plotIds = collectIds("plots");
  const cropIds = collectIds("crops");
  const employeeIds = collectIds("employees");
  const workerIds = collectIds("workers");
  const godownIds = collectIds("godownItems");
  const ledgerGroupIds = collectIds("ledgerGroups");
  const cropCycleIds = collectIds("cropCycles");
  const machineIds = collectIds("machines");

  const checkFk = (
    collection: BusinessArrayKey,
    field: string,
    allowed: Set<string>,
    required: boolean
  ) => {
    const rows = Array.isArray(data[collection]) ? data[collection] : [];
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const val = (row as Record<string, unknown>)[field];
      if (val === undefined || val === null || val === "") {
        if (required) {
          issues.push({ severity: "error", collection, message: `Record is missing required reference '${field}'.` });
        }
        continue;
      }
      if (typeof val !== "string" || !allowed.has(val)) {
        issues.push({
          severity: "error",
          collection,
          message: `Record references missing ${field} '${String(val)}'.`,
        });
      }
    }
  };

  checkFk("plotCrops", "plotId", plotIds, true);
  checkFk("plotCrops", "cropActivityId", cropIds, true);
  checkFk("attendance", "employeeId", employeeIds, true);
  checkFk("wages", "employeeId", employeeIds, true);
  checkFk("leaves", "employeeId", employeeIds, true);
  checkFk("expenseLedgers", "groupId", ledgerGroupIds, true);
  checkFk("godownMovements", "godownItemId", godownIds, true);
  checkFk("dailyLogs", "plotId", plotIds, true);
  checkFk("cropCycles", "plotId", plotIds, true);
  checkFk("cropExpenses", "cropCycleId", cropCycleIds, true);
  checkFk("cropIncomes", "cropCycleId", cropCycleIds, true);
  checkFk("workerAttendances", "workerId", workerIds, true);
  checkFk("workerActivityLogs", "workerId", workerIds, true);
  checkFk("wageEntries", "workerId", workerIds, true);
  checkFk("machineUsageLogs", "machineId", machineIds, true);
}

function computeImpact(data: BackupDataPayload, existingDb: EstateDatabase, mode: RestoreMode): RestoreImpactSummary {
  let toInsert = 0;
  let toUpdate = 0;
  let skippedExisting = 0;
  let preservedExisting = 0;
  let toReplace = 0;
  const byCollection: Record<string, { insert: number; update: number; skip: number }> = {};

  for (const key of BUSINESS_ARRAY_KEYS) {
    const incoming = Array.isArray(data[key]) ? data[key] : [];
    const existing = Array.isArray(existingDb[key]) ? (existingDb[key] as unknown[]) : [];
    const existingIds = new Set<string>();
    for (const row of existing) {
      const id = getRecordIdentity(key, row);
      if (id) existingIds.add(id);
    }

    let cInsert = 0;
    let cUpdate = 0;
    let cSkip = 0;

    if (mode === "FULL_RESTORE") {
      cInsert = incoming.length;
      toReplace += existing.length;
      toInsert += incoming.length;
    } else {
      const incomingIds = new Set<string>();
      for (const row of incoming) {
        const id = getRecordIdentity(key, row);
        if (id && existingIds.has(id)) {
          incomingIds.add(id);
          if (mode === "MERGE") {
            cSkip++;
            skippedExisting++;
          } else {
            cUpdate++;
            toUpdate++;
          }
        } else {
          if (id) incomingIds.add(id);
          cInsert++;
          toInsert++;
        }
      }
      for (const id of existingIds) {
        if (!incomingIds.has(id)) preservedExisting++;
      }
    }
    byCollection[key] = { insert: cInsert, update: cUpdate, skip: cSkip };
  }

  return { mode, toInsert, toUpdate, skippedExisting, preservedExisting, toReplace, byCollection };
}

export function analyzeBackupImport(rawInput: unknown, existingDb: EstateDatabase): {
  analysis: BackupAnalysisResult;
  sanitizedBackup?: EstateBackupDocument;
} {
  const issues: ValidationIssue[] = [];
  const parsed = sanitizeJsonValue(rawInput) as Partial<EstateBackupDocument> | null;

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Backup file must contain a valid JSON object.");
  }

  const applicationId = typeof parsed.applicationId === "string" ? parsed.applicationId : "";
  const estateId = typeof parsed.estateId === "string" ? parsed.estateId : "";
  const formatVersion = typeof parsed.formatVersion === "string" ? parsed.formatVersion : "";
  const schemaVersion = typeof parsed.schemaVersion === "number" ? parsed.schemaVersion : -1;
  const applicationVersion = typeof parsed.applicationVersion === "string" ? parsed.applicationVersion : "unknown";
  const backupId = typeof parsed.backupId === "string" && parsed.backupId ? parsed.backupId : "unknown";
  const createdAt = typeof parsed.createdAt === "string" ? parsed.createdAt : "";
  const checksum = typeof parsed.checksum === "string" ? parsed.checksum : "";

  if (applicationId !== BACKUP_APPLICATION_ID) {
    issues.push({
      severity: "error",
      collection: "metadata",
      message: `Application identifier mismatch: expected '${BACKUP_APPLICATION_ID}', got '${applicationId || "missing"}'. Cross-application backups are rejected.`,
    });
  }

  const expectedEstateId = getEstateIdentifier();
  if (estateId !== expectedEstateId) {
    issues.push({
      severity: "error",
      collection: "metadata",
      message: `Estate identifier mismatch: expected '${expectedEstateId}', got '${estateId || "missing"}'. Cross-estate data transfer is blocked.`,
    });
  }

  if (formatVersion !== BACKUP_FORMAT_VERSION) {
    issues.push({
      severity: "error",
      collection: "metadata",
      message: `Unsupported backup format version '${formatVersion || "missing"}'. Expected '${BACKUP_FORMAT_VERSION}'.`,
    });
  }

  if (schemaVersion !== BACKUP_SCHEMA_VERSION) {
    issues.push({
      severity: "error",
      collection: "metadata",
      message: `Incompatible database schema version '${String(schemaVersion)}'. Expected '${BACKUP_SCHEMA_VERSION}'.`,
    });
  }

  const rawData = parsed.data as Record<string, unknown> | undefined;
  if (!rawData || typeof rawData !== "object" || Array.isArray(rawData)) {
    issues.push({ severity: "error", collection: "data", message: "Backup 'data' object is missing or invalid." });
  } else if ("userAccounts" in rawData) {
    issues.push({
      severity: "error",
      collection: "userAccounts",
      message: "Backup contains 'userAccounts' credentials, which are not permitted in business backups.",
    });
  }

  const normalizedData = {} as Record<string, unknown>;
  for (const key of BUSINESS_ARRAY_KEYS) {
    const val = rawData?.[key];
    if (val === undefined) {
      normalizedData[key] = [];
      continue;
    }
    if (!Array.isArray(val)) {
      issues.push({ severity: "error", collection: key, message: `Collection '${key}' must be an array.` });
      normalizedData[key] = [];
      continue;
    }
    normalizedData[key] = val;

    // Duplicate & ID validation within collection
    const seen = new Set<string>();
    for (let i = 0; i < val.length; i++) {
      const id = getRecordIdentity(key, val[i]);
      if (!id) {
        issues.push({ severity: "error", collection: key, message: `Item at index ${i} in '${key}' is missing a valid identifier.` });
      } else if (seen.has(id)) {
        issues.push({ severity: "error", collection: key, message: `Duplicate identifier '${id}' detected in '${key}'.` });
      } else {
        seen.add(id);
      }
    }
  }

  const counters = rawData?.referenceCounters;
  if (counters !== undefined && (!counters || typeof counters !== "object" || Array.isArray(counters))) {
    issues.push({ severity: "error", collection: "referenceCounters", message: "'referenceCounters' must be an object." });
  }
  normalizedData.referenceCounters =
    counters && typeof counters === "object" && !Array.isArray(counters) ? counters : {};

  const dataPayload = normalizedData as BackupDataPayload;
  const expectedChecksum = computeBackupChecksum({
    formatVersion,
    schemaVersion,
    applicationId,
    estateId,
    data: dataPayload,
  });

  let checksumValid = false;
  if (/^[a-f0-9]{64}$/u.test(checksum)) {
    const a = Buffer.from(checksum, "hex");
    const b = Buffer.from(expectedChecksum, "hex");
    checksumValid = a.length === b.length && timingSafeEqual(a, b);
  }
  if (!checksumValid) {
    issues.push({
      severity: "error",
      collection: "metadata",
      message: "Backup checksum verification failed. The file may be corrupted or tampered with.",
    });
  }

  // Check relationship integrity for FULL_RESTORE (self-contained) and MERGE/UPDATE_MERGE
  checkRelationships(dataPayload, existingDb, "FULL_RESTORE", issues);

  const recordCounts = computeRecordCounts(dataPayload);
  const impacts: Record<RestoreMode, RestoreImpactSummary> = {
    MERGE: computeImpact(dataPayload, existingDb, "MERGE"),
    UPDATE_MERGE: computeImpact(dataPayload, existingDb, "UPDATE_MERGE"),
    FULL_RESTORE: computeImpact(dataPayload, existingDb, "FULL_RESTORE"),
  };

  const valid = !issues.some((issue) => issue.severity === "error");

  return {
    analysis: {
      valid,
      metadata: {
        backupId,
        applicationId,
        estateId,
        formatVersion,
        schemaVersion,
        applicationVersion,
        createdAt,
        checksumValid,
        totalRecords: recordCounts.totalRecords,
        recordCounts,
      },
      issues,
      impacts,
    },
    sanitizedBackup: valid
      ? {
          applicationId,
          estateId,
          formatVersion,
          schemaVersion,
          applicationVersion,
          backupId,
          createdAt,
          recordCounts,
          checksum,
          data: dataPayload,
        }
      : undefined,
  };
}

export function applyBackupRestore(
  backup: EstateBackupDocument,
  existingDb: EstateDatabase,
  mode: RestoreMode
): EstateDatabase {
  const nextDb: EstateDatabase = {
    ...structuredClone(emptyDatabaseState),
    // Never replace administrator/user accounts or credentials through business-data restoration
    userAccounts: Array.isArray(existingDb.userAccounts) ? structuredClone(existingDb.userAccounts) : [],
  };

  for (const key of BUSINESS_ARRAY_KEYS) {
    const incoming = Array.isArray(backup.data[key]) ? structuredClone(backup.data[key]) : [];
    const existing = Array.isArray(existingDb[key]) ? structuredClone(existingDb[key] as unknown[]) : [];

    if (mode === "FULL_RESTORE") {
      (nextDb as unknown as Record<string, unknown>)[key] = incoming;
      continue;
    }

    const merged: unknown[] = [...existing];
    const indexById = new Map<string, number>();
    for (let i = 0; i < merged.length; i++) {
      const id = getRecordIdentity(key, merged[i]);
      if (id) indexById.set(id, i);
    }

    for (const item of incoming) {
      const id = getRecordIdentity(key, item);
      if (id && indexById.has(id)) {
        if (mode === "UPDATE_MERGE") {
          merged[indexById.get(id)!] = item;
        }
      } else {
        if (id) indexById.set(id, merged.length);
        merged.push(item);
      }
    }

    (nextDb as unknown as Record<string, unknown>)[key] = merged;
  }

  // Merge or replace reference counters safely (taking max on merge so IDs never collide)
  const existingCounters = existingDb.referenceCounters || {};
  const incomingCounters = backup.data.referenceCounters || {};
  if (mode === "FULL_RESTORE") {
    nextDb.referenceCounters = { ...incomingCounters };
  } else {
    const combined: Record<string, number> = { ...existingCounters };
    for (const [k, v] of Object.entries(incomingCounters)) {
      if (typeof v === "number" && Number.isFinite(v)) {
        combined[k] = Math.max(combined[k] ?? 0, v);
      }
    }
    nextDb.referenceCounters = combined;
  }

  return nextDb;
}
