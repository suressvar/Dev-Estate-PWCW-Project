import { beforeEach, describe, expect, it, vi } from "vitest";
import type { EstateDatabase } from "../src/types/storage";

const postgres = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("../src/lib/storage/postgres.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("../src/lib/storage/postgres.ts")>(),
  estateSql: postgres.query,
}));

const load = () => vi.importActual<typeof import("../src/lib/db-storage")>("../src/lib/db-storage");
const snapshot = (payload: Partial<EstateDatabase> = {}, revision = "1") => JSON.stringify({ revision, payload });

beforeEach(() => {
  vi.resetModules();
  postgres.query.mockReset();
  postgres.query.mockReturnValue(snapshot());
});

describe("PostgreSQL storage", () => {
  it("fills missing collections in legacy records", async () => {
    postgres.query.mockReturnValue(snapshot({ machines: [], cropCategories: [] }));
    const db = (await load()).getDatabase();
    expect(db.plots).toEqual([]);
    expect(db.machines).toEqual([]);
    expect(db.cropCategories?.length).toBeGreaterThan(0);
    expect(db.expenseUnits.length).toBeGreaterThan(0);
  });

  it("rejects absent and malformed records without attempting a write", async () => {
    const storage = await load();
    postgres.query.mockReturnValueOnce("").mockReturnValueOnce(snapshot({ plots: {} as never }));
    expect(() => storage.getDatabase()).toThrow(/empty/);
    expect(() => storage.getDatabase()).toThrow(/Invalid estate collection/);
    expect(postgres.query).toHaveBeenCalledTimes(2);
  });

  it("commits nested changes once and requires the revision it read", async () => {
    const storage = await load();
    postgres.query.mockReturnValueOnce(snapshot({}, "25")).mockReturnValueOnce("1");
    storage.withTransaction(() => {
      const db = storage.getDatabase();
      db.plots.push({ id: "plot" } as never);
      storage.saveDatabase(db);
      storage.withTransaction(() => storage.saveDatabase(storage.getDatabase()));
      expect(postgres.query).toHaveBeenCalledTimes(1);
    });
    expect(postgres.query).toHaveBeenCalledTimes(2);
    expect(postgres.query.mock.lastCall?.[0]).toContain("revision = 25 FOR UPDATE");
  });

  it("rejects stale writes and retains the revision of each read", async () => {
    const storage = await load();
    postgres.query.mockReturnValueOnce(snapshot({}, "25")).mockReturnValueOnce(snapshot({}, "26")).mockReturnValueOnce("0");
    const stale = storage.getDatabase();
    storage.getDatabase();
    expect(() => storage.saveDatabase(stale)).toThrow(/changed in another request/);
    expect(postgres.query.mock.lastCall?.[0]).toContain("revision = 25 FOR UPDATE");
  });

  it("rolls back if a nested operation fails even when the outer callback catches it", async () => {
    const storage = await load();
    expect(() => storage.withTransaction(() => {
      storage.saveDatabase(storage.getDatabase());
      try {
        storage.withTransaction(() => { throw new Error("Rejected"); });
      } catch { /* the enclosing transaction still fails */ }
    })).toThrow(/aborted/);
    expect(postgres.query).toHaveBeenCalledTimes(1);
  });

  it("rejects asynchronous callbacks before they start", async () => {
    const storage = await load();
    const work = vi.fn();
    expect(() => storage.withTransaction(async () => work())).toThrow(/synchronous/);
    expect(work).not.toHaveBeenCalled();
    expect(postgres.query).not.toHaveBeenCalled();
  });

  it("includes a backup when clearing all records", async () => {
    const storage = await load();
    postgres.query.mockReturnValueOnce(snapshot()).mockReturnValueOnce("1");
    expect(storage.resetAllData().plots).toEqual([]);
    expect(postgres.query.mock.lastCall?.[0]).toContain("SELECT revision, payload FROM updated WHERE true");
  });
});
