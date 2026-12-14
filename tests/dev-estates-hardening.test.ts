import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const poolMock = vi.hoisted(() => ({
  queryEstate: vi.fn(),
}));

vi.mock("@/lib/storage/pool", () => ({
  queryEstate: poolMock.queryEstate,
}));

import { GET as getHealth } from "@/app/api/health/route";
import { proxy } from "@/proxy";
import { BRAND } from "@/lib/brand";

describe("Dev Estates hardening, health monitoring, and isolation", () => {
  it("exposes Dev Estates branding without legacy client references", () => {
    expect(BRAND.name).toBe("Dev Estates");
    expect(BRAND.slug).toBe("dev-estates");
    expect(BRAND.filePrefix).toBe("dev_estates");
    expect(JSON.stringify(BRAND)).not.toMatch(/ranga/i);
  });

  it("keeps legacy data/estate-storage.json out of the deployable workspace", () => {
    const legacyFile = path.resolve(process.cwd(), "data/estate-storage.json");
    expect(fs.existsSync(legacyFile)).toBe(false);
  });

  it("refuses implicit migration fallback when no snapshot argument is provided", () => {
    expect(() =>
      execFileSync(process.execPath, ["scripts/migrate-estate-postgres.mjs"], {
        encoding: "utf8",
        stdio: "pipe",
      })
    ).toThrow(/--empty/);
  });

  it("wires --if-uninitialized startup bootstrap in Dockerfile without touching legacy snapshots", () => {
    const dockerfile = fs.readFileSync(path.resolve(process.cwd(), "Dockerfile"), "utf8");
    expect(dockerfile).toContain("scripts/migrate-estate-postgres.mjs --if-uninitialized");
    expect(dockerfile).not.toContain("estate-storage.json");
  });

  it("returns 200 for /api/health?mode=live without touching PostgreSQL", async () => {
    poolMock.queryEstate.mockReset();
    const res = await getHealth(new NextRequest("http://localhost/api/health?mode=live"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("ok");
    expect(body.mode).toBe("live");
    expect(poolMock.queryEstate).not.toHaveBeenCalled();
  });

  it("returns 200 ready when PostgreSQL schema and singleton row are initialized", async () => {
    poolMock.queryEstate.mockResolvedValueOnce(
      JSON.stringify({ hasStateTable: true, hasHistoryTable: true, initialized: true })
    );
    const res = await getHealth(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ status: "ready", database: "ok", initialized: true });
    expect(JSON.stringify(body)).not.toMatch(/postgres|password|DATABASE_URL|ranga/i);
  });

  it("returns 503 schema_missing when storage tables do not exist", async () => {
    poolMock.queryEstate.mockResolvedValueOnce(
      JSON.stringify({ hasStateTable: false, hasHistoryTable: false, initialized: false })
    );
    const res = await getHealth(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ status: "unavailable", reason: "schema_missing", initialized: false });
  });

  it("returns 503 uninitialized when singleton state row is missing", async () => {
    poolMock.queryEstate.mockResolvedValueOnce(
      JSON.stringify({ hasStateTable: true, hasHistoryTable: true, initialized: false })
    );
    const res = await getHealth(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body).toMatchObject({ status: "unavailable", reason: "uninitialized", initialized: false });
  });

  it("returns 503 database_unreachable without leaking connection details when PostgreSQL fails", async () => {
    poolMock.queryEstate.mockRejectedValueOnce(new Error("connect ECONNREFUSED postgresql://secret:pass@db:5432/estate"));
    const res = await getHealth(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(503);
    const text = await res.text();
    expect(JSON.parse(text)).toMatchObject({ status: "unavailable", database: "error", reason: "database_unreachable" });
    expect(text).not.toContain("secret:pass");
    expect(text).not.toContain("ECONNREFUSED");
  });

  it("allows unauthenticated GET /api/health through proxy while still blocking /api/employees", async () => {
    vi.stubEnv("ESTATE_SESSION_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
    const healthRes = await proxy(new NextRequest("http://localhost/api/health"));
    expect(healthRes.status).toBe(200);
    const apiRes = await proxy(new NextRequest("http://localhost/api/employees"));
    expect(apiRes.status).toBe(401);
  });
});
