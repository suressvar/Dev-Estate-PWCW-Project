import { estateSql, jsonbSql } from "./storage/postgres.ts";
import { AsyncLocalStorage } from "node:async_hooks";
import { queryEstate } from "./storage/pool";


import type { EstateDatabase } from "@/types/storage";
import { DEFAULT_PURCHASE_CATEGORIES } from "../types/estate.ts";
import { DEFAULT_CROP_CATEGORIES, DEFAULT_GROUP_TYPES, DEFAULT_SALES_CATEGORIES, DEFAULT_UNITS, emptyDatabaseState } from "./storage/defaults.ts";

// Preserve existing imports while keeping contracts and seed data out of the storage engine.
export type {
  BaseLog, CropItem, DieselLogItem, FertilizerLogItem,
  MachineryLogItem, PartyItem, PartyType, PlotCropAssociation,
  PlotItem, ProductionLogItem, VoucherLineItem,
} from "@/types/estate";
export type {
  ActivityType, AttendanceRecord, AttendanceStatus, CropCycleItem, CropCycleStatus, CropExpenseCategory, CropExpenseItem,
  CropIncomeItem, CropIncomeSource, DailyLogItem, DailyLogStatus,
  EmployeeItem, EmployeeRoleItem, EmployeeStatus, EstateDatabase,
  ExpenseCategory, ExpenseLedgerItem, ExpenseUnit,
  FeedPurchase, GeneralExpenseItem, GeneralPurchaseLogItem, GodownItem,
  GodownStockMovement, GroupType, InventoryType, LaborLogItem,
  LeaveRecord, LeaveStatus, LeaveType, LedgerGroupItem,
  MachineItem, MachineType, MachineUsageLogItem, ManualStockValuationItem,
  MedicinePurchase, OperationItem, OtherSaleItem, OtherVoucher,
  PettyCashLedgerItem, PnLSide, PurchaseVoucherItem, SalesLogItem,
  StockInventoryItem, UserAccountItem, UserAccountRole, VaccinePurchase, WageEntryItem, WagePaidStatus,
  WageRecord, WageStatus, WageType, WorkActivityItem,
  WorkerActivityLogItem, WorkerAttendanceItem, WorkerAttendanceStatus, WorkerItem,
} from "@/types/storage";
export { DEFAULT_PURCHASE_CATEGORIES } from "../types/estate.ts";
export { DEFAULT_CROP_CATEGORIES, DEFAULT_GROUP_TYPES, DEFAULT_SALES_CATEGORIES, DEFAULT_SEED_PARTIES, DEFAULT_UNITS } from "./storage/defaults.ts";


type Snapshot = { revision: string; payload: EstateDatabase };
type Transaction = { state: Snapshot; pending?: EstateDatabase; aborted: boolean; reset: boolean };
const requestStorage = new AsyncLocalStorage<Transaction>();
const snapshots = new WeakMap<EstateDatabase, Snapshot>();
let transaction: Transaction | undefined;

const snapshotQuery = `
  SELECT json_build_object('revision', revision::text, 'payload', payload)::text AS value
  FROM public.estate_state WHERE singleton;
`;

function parseSnapshot(row?: string): Snapshot {
  if (!row) throw new Error("Estate database is empty. Run the PostgreSQL import before starting the app.");
  const state = JSON.parse(row) as Snapshot;
  if (!/^\d+$/u.test(state.revision)) throw new Error("Invalid estate database revision.");

  const stored = state.payload;
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    throw new Error("Invalid estate database payload.");
  }
  for (const key of Object.keys(emptyDatabaseState) as (keyof EstateDatabase)[]) {
    if (key in stored && !Array.isArray(stored[key])) throw new Error(`Invalid estate collection: ${key}`);
  }
  const data = { ...structuredClone(emptyDatabaseState), ...stored };
  if (!stored.cropCategories?.length) {
    data.cropCategories = [...new Set([...DEFAULT_CROP_CATEGORIES, ...data.crops.map(crop => crop.type).filter(Boolean)])];
  }
  if (!stored.groupTypes?.length) {
    data.groupTypes = [...new Set([...DEFAULT_GROUP_TYPES, ...data.ledgerGroups.map(group => group.groupType).filter(Boolean)])];
  }
  if (!stored.purchaseCategories?.length) {
    data.purchaseCategories = [...new Set([...DEFAULT_PURCHASE_CATEGORIES, ...data.generalPurchaseLogs.map(voucher => voucher.category).filter(Boolean)])];
  }
  if (!stored.salesCategories?.length) data.salesCategories = [...DEFAULT_SALES_CATEGORIES];
  if (!stored.expenseUnits?.length) data.expenseUnits = structuredClone(DEFAULT_UNITS);
  return { revision: state.revision, payload: data };
}

function commitQuery(revision: string, payload: string, reset: string) {
  return `
    WITH previous AS MATERIALIZED (
      SELECT revision, payload FROM public.estate_state
      WHERE singleton AND revision = ${revision} FOR UPDATE
    ), updated AS (
      UPDATE public.estate_state AS estate
      SET payload = ${payload}, revision = estate.revision + 1
      FROM previous WHERE estate.singleton AND estate.revision = previous.revision
      RETURNING previous.revision, previous.payload
    ), backup AS (
      INSERT INTO public.estate_reset_history (revision, payload)
      SELECT revision, payload FROM updated WHERE ${reset}
    )
    SELECT count(*)::text AS value FROM updated;
  `;
}

export class EstateConflictError extends Error {}

function verifyCommit(result?: string) {
  if (result !== "1") throw new EstateConflictError("Estate records changed in another request. Reload and try again.");
}

function commit(state: Snapshot, data: EstateDatabase, reset = false) {
  verifyCommit(estateSql(commitQuery(state.revision, jsonbSql(data), String(reset))));
}

export async function withEstateStorage<T>(work: () => T | Promise<T>): Promise<T> {
  if (requestStorage.getStore()) return work();
  const active: Transaction = { state: parseSnapshot(await queryEstate(snapshotQuery)), aborted: false, reset: false };
  return requestStorage.run(active, async () => {
    const result = await work();
    if (active.pending && (!(result instanceof Response) || result.ok)) {
      verifyCommit(await queryEstate(commitQuery("$1::bigint", "$2::text::jsonb", "$3::boolean"),
        [active.state.revision, JSON.stringify(active.pending), active.reset]));
    }
    return result;
  });
}

export function getDatabase(): EstateDatabase {
  if (transaction) return transaction.pending ?? transaction.state.payload;
  const active = requestStorage.getStore();
  if (active) return active.pending ?? active.state.payload;
  const snapshot = parseSnapshot(estateSql(snapshotQuery));
  snapshots.set(snapshot.payload, snapshot);
  return snapshot.payload;
}

export function saveDatabase(data: EstateDatabase) {
  if (transaction) {
    transaction.pending = data;
    return;
  }
  const active = requestStorage.getStore();
  if (active) {
    active.pending = data;
    return;
  }
  const current = snapshots.get(data);
  if (!current) throw new Error("Read estate records before saving changes.");
  snapshots.delete(data);
  commit(current, data);
}

/** Save changes while marking the transaction to store a pre-change recovery snapshot in estate_reset_history. */
export function saveDatabaseWithRecovery(data: EstateDatabase) {
  if (transaction) {
    transaction.pending = data;
    transaction.reset = true;
    return;
  }
  const active = requestStorage.getStore();
  if (active) {
    active.pending = data;
    active.reset = true;
    return;
  }
  const current = snapshots.get(data);
  if (!current) throw new Error("Read estate records before saving changes.");
  snapshots.delete(data);
  commit(current, data, true);
}

export function withTransaction<T>(work: () => T): T {
  if (work.constructor.name === "AsyncFunction") throw new Error("Storage transactions must be synchronous.");
  if (transaction) {
    try {
      return work();
    } catch (error) {
      transaction.aborted = true;
      throw error;
    }
  }
  const scoped = requestStorage.getStore();
  const state = scoped
    ? { ...scoped.state, payload: structuredClone(scoped.pending ?? scoped.state.payload) }
    : parseSnapshot(estateSql(snapshotQuery));
  const active: Transaction = { state, aborted: false, reset: false };
  transaction = active;
  try {
    const result = work();
    if (typeof (result as { then?: unknown } | null)?.then === "function") {
      throw new Error("Storage transactions must be synchronous.");
    }
    if (active.aborted) throw new Error("Transaction aborted after a nested operation failed.");
    if (active.pending) {
      if (scoped) {
        scoped.pending = active.pending;
        scoped.reset ||= active.reset;
      } else {
        commit(active.state, active.pending, active.reset);
      }
    }
    return result;
  } finally {
    transaction = undefined;
  }
}

export function resetAllData(): EstateDatabase {
  return withTransaction(() => {
    const data = structuredClone(emptyDatabaseState);
    transaction!.reset = true;
    saveDatabase(data);
    return data;
  });
}
