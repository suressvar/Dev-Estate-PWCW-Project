import { expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { estateSql, jsonbSql } from "../src/lib/storage/postgres.ts";
import { getDatabase, saveDatabase, withTransaction } from "../src/lib/db-storage";
import { POST as purchase } from "../src/app/api/purchase-vouchers/route";
import { POST as issue } from "../src/app/api/godown/issue/route";
import { GET as analytics } from "../src/app/api/analytics/route";
import { POST as reset } from "../src/app/api/settings/reset/route";
import { createSession, getAdminUsername, SESSION_COOKIE } from "../src/lib/auth";
import { importEstateSnapshot } from "../scripts/migrate-estate-postgres.mjs";
import { createUserAccount } from "../src/lib/users-data";
import { seedTestDatabase } from "../scripts/test-postgres.mjs";

vi.unmock("../src/lib/db-storage");
vi.mock("../src/lib/storage/postgres.ts", async importOriginal => {
  const original = await importOriginal<typeof import("../src/lib/storage/postgres.ts")>();
  if (!process.env.ESTATE_TEST_PGDATA) return original;
  const { singleUserEstateSql } = await import("./helpers/postgres-single");
  return { ...original, estateSql: singleUserEstateSql };
});

const request = (path: string, body: unknown, username?: string) =>
  new NextRequest(`http://localhost${path}`, {
    method: "POST", body: JSON.stringify(body),
    headers: username ? { Cookie: `${SESSION_COOKIE}=${testSession(username)}` } : {},
  });

function testSession(username: string) {
  const account = getDatabase().userAccounts?.find(user => user.username === username);
  return createSession(username, Date.now(), account?.role, account && { accountId: account.id, sessionVersion: account.sessionVersion ?? 0 });
}

it.skipIf(process.env.ESTATE_RUN_POSTGRES_TESTS !== "1")(
  "migrates, writes, rolls back, resets and restores estate records in PostgreSQL",
  async () => {
    vi.stubEnv("ESTATE_SESSION_SECRET", "disposable-postgres-integration-test-only");
    vi.stubEnv("DATABASE_URL", process.env.ESTATE_TEST_DATABASE_URL);
    try {
      seedTestDatabase();
      estateSql("DELETE FROM public.estate_state;");
      const marker = "PostgreSQL integration supplies";
      const source = { plots: [], crops: [], godownItems: [], generalPurchaseLogs: [] };
      importEstateSnapshot(source);
      importEstateSnapshot(source);
      expect(() => importEstateSnapshot({ ...source, plots: [{ id: "different" }] })).toThrow(/different estate records/);

      const stale = getDatabase();
      const response = await purchase(request("/api/purchase-vouchers", {
        vendorName: "Integration Supplier", vendorBillNo: "PG-INTEGRATION",
        items: [{ description: marker, quantity: 5, unit: "units", rate: 10, amount: 50 }],
        cost: 50,
      }));
      expect(response.status, await response.clone().text()).toBe(201);
      const stock = getDatabase().godownItems?.find(item => item.name === marker);
      expect(stock?.availableQuantity).toBe(5);
      expect(() => saveDatabase(stale)).toThrow(/changed in another request/);

      const issued = await issue(request("/api/godown/issue", {
        godownItemId: stock?.id, destinationMenu: "General Purchases / Plot Ops", quantity: 2,
      }));
      expect(issued.status, await issued.clone().text()).toBe(200);
      const metrics = await analytics(new Request("http://localhost/api/analytics"));
      expect(metrics.status).toBe(200);
      expect((await metrics.json()).kpis.totalExpenses).toBe(50);
      expect(getDatabase().godownItems?.find(item => item.id === stock?.id)?.availableQuantity).toBe(3);

      expect(() => withTransaction(() => {
        const db = getDatabase();
        db.generalPurchaseLogs.length = 0;
        saveDatabase(db);
        throw new Error("Rejected");
      })).toThrow("Rejected");
      createUserAccount({ username: "field-test", password: "disposable-test-only", role: "FIELD_STAFF" }, getAdminUsername());
      expect((await reset(request("/api/settings/reset", {}, "field-test"))).status).toBe(403);
      const before = getDatabase();
      expect(before.generalPurchaseLogs).toHaveLength(1);

      expect((await reset(request("/api/settings/reset", {}))).status).toBe(401);
      const cleared = await reset(request("/api/settings/reset", {}, getAdminUsername()));
      expect(cleared.status, await cleared.clone().text()).toBe(200);
      expect(getDatabase().generalPurchaseLogs).toEqual([]);
      const saved = estateSql("SELECT payload::text FROM public.estate_reset_history ORDER BY revision DESC LIMIT 1;");
      expect(JSON.parse(saved).generalPurchaseLogs).toEqual(before.generalPurchaseLogs);
      estateSql(`UPDATE public.estate_state SET payload = ${jsonbSql(JSON.parse(saved))}, revision = revision + 1 WHERE singleton;`);
      expect(getDatabase()).toEqual(before);
    } finally {
      vi.unstubAllEnvs();
    }
  },
  180_000,
);
