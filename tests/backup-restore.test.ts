import { describe, expect, it, vi, beforeEach } from "vitest";
import { NextRequest } from "next/server";
import { scryptSync } from "node:crypto";
import { createSession, SESSION_COOKIE } from "@/lib/auth";
import {
  analyzeBackupImport,
  applyBackupRestore,
  createJsonBackup,
  formatBackupFilename,
} from "@/lib/backup-restore";
import { getDatabase, saveDatabase } from "@/lib/db-storage";
import { emptyDatabaseState } from "@/lib/storage/defaults";
import type { EstateDatabase } from "@/types/storage";
import { GET as exportGet, POST as exportPost } from "@/app/api/settings/backup/export/route";
import { POST as validatePost } from "@/app/api/settings/backup/validate/route";
import { POST as restorePost } from "@/app/api/settings/backup/restore/route";
import { GET as historyGet } from "@/app/api/settings/backup/history/route";

function seed500Records(): EstateDatabase {
  const db = structuredClone(emptyDatabaseState);
  // 50 plots, 20 crops, 50 plotCrops, 30 employees, 100 attendance, 50 workers, 100 wageEntries, 50 purchases, 50 sales = 500 records
  for (let i = 1; i <= 50; i++) {
    db.plots.push({ id: `plt-${i}`, name: `Plot ${i}`, location: `Sector ${i % 5}`, areaAcres: 5 + (i % 10), status: "ACTIVE", createdAt: "2026-01-01" });
  }
  for (let i = 1; i <= 20; i++) {
    db.crops.push({ id: `crp-${i}`, name: `Crop ${i}`, type: "CROP", createdAt: "2026-01-01" });
  }
  for (let i = 1; i <= 50; i++) {
    db.plotCrops.push({
      id: `pc-${i}`,
      plotId: `plt-${i}`,
      plotName: `Plot ${i}`,
      cropActivityId: `crp-${((i - 1) % 20) + 1}`,
      cropActivityName: `Crop ${((i - 1) % 20) + 1}`,
      startDate: "2026-06-01",
      status: "ACTIVE",
    });
  }
  for (let i = 1; i <= 30; i++) {
    db.employees.push({
      id: `emp-${i}`,
      name: `Employee ${i}`,
      wageType: "DAILY",
      wageRate: 500,
      status: "ACTIVE",
      createdAt: "2026-01-01",
    });
  }
  for (let i = 1; i <= 100; i++) {
    const empIdx = ((i - 1) % 30) + 1;
    db.attendance.push({
      id: `att-${i}`,
      employeeId: `emp-${empIdx}`,
      employeeName: `Employee ${empIdx}`,
      attendanceDate: `2026-11-${String(((i - 1) % 28) + 1).padStart(2, "0")}`,
      status: "PRESENT",
      createdAt: "2026-11-01T08:00:00Z",
    });
  }
  for (let i = 1; i <= 50; i++) {
    db.workers!.push({
      id: `wrk-${i}`,
      name: `Worker ${i}`,
      dailyWageRate: 450,
      active: true,
      createdAt: "2026-01-01T00:00:00Z",
      updatedAt: "2026-01-01T00:00:00Z",
    });
  }
  for (let i = 1; i <= 100; i++) {
    const wIdx = ((i - 1) % 50) + 1;
    db.wageEntries!.push({
      id: `wg-${i}`,
      workerId: `wrk-${wIdx}`,
      workerName: `Worker ${wIdx}`,
      date: "2026-11-10",
      computedAmount: 450,
      paidStatus: "UNPAID",
      paidAmount: 0,
      createdAt: "2026-11-10T00:00:00Z",
      updatedAt: "2026-11-10T00:00:00Z",
    });
  }
  for (let i = 1; i <= 50; i++) {
    db.generalPurchaseLogs.push({
      id: `pur-${i}`,
      voucherNo: `VCH-${i}`,
      category: "Fertilizer",
      vendorName: `Vendor ${i}`,
      description: `Input ${i}`,
      subtotal: 1000.5,
      cost: 1000.5,
      date: "2026-11-05",
      loggedBy: "Admin",
      createdAt: "2026-11-05T00:00:00Z",
    });
  }
  for (let i = 1; i <= 50; i++) {
    db.salesLogs.push({
      id: `sal-${i}`,
      plotName: `Plot ${i}`,
      cropActivityName: "Crop 1",
      quantityKg: 120.25,
      value: 6012.5,
      date: "2026-11-12",
      loggedBy: "Admin",
      createdAt: "2026-11-12T00:00:00Z",
    });
  }
  db.userAccounts = [
    {
      id: "usr-mgr",
      username: "Manager1",
      role: "MANAGER",
      passwordHash: "salt:hash",
      active: true,
      sessionVersion: 0,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ];
  return db;
}

describe("JSON Backup & Restoration System", () => {
  beforeEach(() => {
    vi.stubEnv("ESTATE_ADMIN_USERNAME", "Admin");
    vi.stubEnv(
      "ESTATE_ADMIN_PASSWORD_HASH",
      `test-salt:${scryptSync("AdminPass-2026!", "test-salt", 64).toString("hex")}`
    );
    vi.stubEnv("ESTATE_SESSION_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
  });

  it("exports 500 synthetic records with checksum, excludes userAccounts, and restores into empty DB", () => {
    const source = seed500Records();
    const t0 = performance.now();
    const backup = createJsonBackup(source, new Date("2026-12-16T09:30:00Z"));
    const exportMs = performance.now() - t0;

    expect(formatBackupFilename(new Date("2026-12-16T09:30:00Z"))).toBe("dev-estates-backup-2026-12-16-093000.json");
    expect(backup.applicationId).toBe("dev-estates");
    expect(backup.estateId).toBe("dev-estates");
    expect(backup.recordCounts.plots).toBe(50);
    expect(backup.recordCounts.attendance).toBe(100);
    expect(backup.recordCounts.wageEntries).toBe(100);
    expect(backup.recordCounts.totalRecords).toBeGreaterThanOrEqual(500);
    expect("userAccounts" in (backup.data as Record<string, unknown>)).toBe(false);
    expect(JSON.stringify(backup)).not.toContain("salt:hash");

    const emptyTarget = structuredClone(emptyDatabaseState);
    emptyTarget.userAccounts = [
      { id: "usr-keep", username: "KeepAdmin", role: "ADMIN", passwordHash: "keep:hash", active: true, createdAt: "2026-01-01" },
    ];
    const t1 = performance.now();
    const { analysis, sanitizedBackup } = analyzeBackupImport(JSON.parse(JSON.stringify(backup)), emptyTarget);
    expect(analysis.valid).toBe(true);
    expect(analysis.metadata.checksumValid).toBe(true);
    const restored = applyBackupRestore(sanitizedBackup!, emptyTarget, "FULL_RESTORE");
    const restoreMs = performance.now() - t1;

    expect(restored.plots).toHaveLength(50);
    expect(restored.plotCrops).toHaveLength(50);
    expect(restored.generalPurchaseLogs[0].cost).toBe(1000.5);
    expect(restored.salesLogs[0].quantityKg).toBe(120.25);
    // Preserves target userAccounts
    expect(restored.userAccounts).toHaveLength(1);
    expect(restored.userAccounts![0].username).toBe("KeepAdmin");
    expect(exportMs + restoreMs).toBeLessThan(1000);
  });

  it("supports MERGE and UPDATE_MERGE modes accurately without duplicates", () => {
    const base = structuredClone(emptyDatabaseState);
    base.plots = [
      { id: "p-1", name: "Existing Plot 1", location: "North", areaAcres: 5, status: "ACTIVE", createdAt: "2026-01-01" },
      { id: "p-old", name: "Unrelated Existing", location: "West", areaAcres: 3, status: "ACTIVE", createdAt: "2026-01-01" },
    ];
    const incomingDb = structuredClone(emptyDatabaseState);
    incomingDb.plots = [
      { id: "p-1", name: "Updated Plot 1", location: "North", areaAcres: 9, status: "ACTIVE", createdAt: "2026-01-01" },
      { id: "p-2", name: "New Plot 2", location: "South", areaAcres: 6, status: "ACTIVE", createdAt: "2026-01-02" },
    ];
    const backup = createJsonBackup(incomingDb);
    const { analysis, sanitizedBackup } = analyzeBackupImport(backup, base);
    expect(analysis.valid).toBe(true);

    const merged = applyBackupRestore(sanitizedBackup!, base, "MERGE");
    expect(merged.plots).toHaveLength(3);
    expect(merged.plots.find((p) => p.id === "p-1")?.name).toBe("Existing Plot 1");
    expect(merged.plots.find((p) => p.id === "p-2")?.name).toBe("New Plot 2");

    const updated = applyBackupRestore(sanitizedBackup!, base, "UPDATE_MERGE");
    expect(updated.plots).toHaveLength(3);
    expect(updated.plots.find((p) => p.id === "p-1")?.name).toBe("Updated Plot 1");
    expect(updated.plots.find((p) => p.id === "p-1")?.areaAcres).toBe(9);
    expect(updated.plots.find((p) => p.id === "p-old")?.name).toBe("Unrelated Existing");
  });

  it("rejects tampered checksums, wrong estate/app IDs, incompatible schemas, duplicates, and broken FKs", () => {
    const db = seed500Records();
    const validBackup = createJsonBackup(db);

    // 1. Tampered checksum
    const badChecksum = structuredClone(validBackup);
    badChecksum.data.plots[0].name = "Tampered";
    expect(analyzeBackupImport(badChecksum, emptyDatabaseState).analysis.valid).toBe(false);

    // 2. Wrong estate / application (Ranga Estate isolation)
    const rangaBackup = structuredClone(validBackup);
    rangaBackup.applicationId = "ranga-estate";
    rangaBackup.estateId = "ranga-estate";
    const rangaAnalysis = analyzeBackupImport(rangaBackup, emptyDatabaseState).analysis;
    expect(rangaAnalysis.valid).toBe(false);
    expect(rangaAnalysis.issues.some((i) => i.message.includes("Cross-"))).toBe(true);

    // 3. Incompatible schema version
    const badSchema = structuredClone(validBackup);
    badSchema.schemaVersion = 99;
    expect(analyzeBackupImport(badSchema, emptyDatabaseState).analysis.valid).toBe(false);

    // 4. Duplicate IDs
    const dupDb = structuredClone(emptyDatabaseState);
    dupDb.plots = [
      { id: "dup-1", name: "A", location: "N", areaAcres: 1, status: "ACTIVE", createdAt: "2026-01-01" },
      { id: "dup-1", name: "B", location: "S", areaAcres: 2, status: "ACTIVE", createdAt: "2026-01-01" },
    ];
    const dupBackup = createJsonBackup(dupDb);
    const dupAnalysis = analyzeBackupImport(dupBackup, emptyDatabaseState).analysis;
    expect(dupAnalysis.valid).toBe(false);
    expect(dupAnalysis.issues.some((i) => i.message.includes("Duplicate"))).toBe(true);

    // 5. Broken relationship (plotCrops pointing to missing plotId)
    const fkDb = structuredClone(emptyDatabaseState);
    fkDb.plotCrops = [
      { id: "pc-bad", plotId: "missing-plot", plotName: "X", cropActivityId: "missing-crop", cropActivityName: "Y", startDate: "2026-01-01", status: "ACTIVE" },
    ];
    const fkBackup = createJsonBackup(fkDb);
    const fkAnalysis = analyzeBackupImport(fkBackup, emptyDatabaseState).analysis;
    expect(fkAnalysis.valid).toBe(false);
    expect(fkAnalysis.issues.some((i) => i.message.includes("plotId"))).toBe(true);
  });

  it("enforces RBAC, re-authentication, size limits, and secure download headers on HTTP routes", async () => {
    const db = getDatabase();
    db.plots = [{ id: "plt-http", name: "HTTP Plot", location: "East", areaAcres: 2, status: "ACTIVE", createdAt: "2026-01-01" }];
    db.userAccounts = [
      { id: "usr-mgr", username: "Mgr", role: "MANAGER", passwordHash: "s:h", active: true, sessionVersion: 0, createdAt: "2026-01-01" },
    ];
    saveDatabase(db);

    const adminCookie = `${SESSION_COOKIE}=${createSession("Admin", Date.now(), "ADMIN")}`;
    const managerCookie = `${SESSION_COOKIE}=${createSession("Mgr", Date.now(), "MANAGER", { accountId: "usr-mgr", sessionVersion: 0 })}`;

    // Unauthorized & non-admin rejected
    expect((await exportPost(new NextRequest("http://localhost/api/settings/backup/export", { method: "POST" }))).status).toBe(401);
    expect((await exportPost(new NextRequest("http://localhost/api/settings/backup/export", { method: "POST", headers: { Cookie: managerCookie } }))).status).toBe(403);
    expect((await historyGet(new NextRequest("http://localhost/api/settings/backup/history", { headers: { Cookie: managerCookie } }))).status).toBe(403);

    // Secure download headers
    const dlRes = await exportGet(new NextRequest("http://localhost/api/settings/backup/export?download=1", { headers: { Cookie: adminCookie } }));
    expect(dlRes.status).toBe(200);
    expect(dlRes.headers.get("content-disposition")).toMatch(/^attachment; filename="dev-estates-backup-\d{4}-\d{2}-\d{2}-\d{6}\.json"$/);
    expect(dlRes.headers.get("cache-control")).toContain("no-store");
    const backup = JSON.parse(await dlRes.text());

    // Validate route
    const valRes = await validatePost(
      new NextRequest("http://localhost/api/settings/backup/validate", {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify(backup),
      })
    );
    expect(valRes.status).toBe(200);
    expect((await valRes.json()).analysis.valid).toBe(true);

    // Oversized file rejected with 413
    vi.stubEnv("ESTATE_MAX_BACKUP_BYTES", "100");
    const bigRes = await validatePost(
      new NextRequest("http://localhost/api/settings/backup/validate", {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify(backup),
      })
    );
    expect(bigRes.status).toBe(413);
    vi.stubEnv("ESTATE_MAX_BACKUP_BYTES", "");

    // FULL_RESTORE requires correct admin password & confirmation
    const badPwRes = await restorePost(
      new NextRequest("http://localhost/api/settings/backup/restore", {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "FULL_RESTORE", backup, password: "wrong", confirmFullRestore: true }),
      })
    );
    expect(badPwRes.status).toBe(401);

    const okRes = await restorePost(
      new NextRequest("http://localhost/api/settings/backup/restore", {
        method: "POST",
        headers: { Cookie: adminCookie, "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "FULL_RESTORE", backup, password: "AdminPass-2026!", confirmFullRestore: true }),
      })
    );
    expect(okRes.status).toBe(200);
    const okJson = await okRes.json();
    expect(okJson.success).toBe(true);
    expect(okJson.recoverySnapshotSaved).toBe(true);
  });
});
