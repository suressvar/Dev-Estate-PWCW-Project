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
import { GET as getHealthLive } from "@/app/health/live/route";
import { GET as getHealthReady } from "@/app/health/ready/route";
import { allowsEstateApi, allowsEstatePage } from "@/lib/estate-access";
import { isSecureRequest, resolveClientIp } from "@/lib/proxy-ip";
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

  it("allows unauthenticated GET /api/health, /health/live, and /health/ready through proxy while still blocking /api/employees", async () => {
    vi.stubEnv("ESTATE_SESSION_SECRET", "test-only-secret-with-at-least-thirty-two-characters");
    for (const pathName of ["/api/health", "/health/live", "/health/ready"]) {
      const res = await proxy(new NextRequest(`http://localhost${pathName}`));
      expect(res.status).toBe(200);
    }
    const apiRes = await proxy(new NextRequest("http://localhost/api/employees"));
    expect(apiRes.status).toBe(401);
  });

  it("exposes /health/live and /health/ready routes", async () => {
    poolMock.queryEstate.mockReset();
    const live = await getHealthLive(new NextRequest("http://localhost/health/live"));
    expect(live.status).toBe(200);
    expect(await live.json()).toMatchObject({ status: "ok", mode: "live" });

    poolMock.queryEstate.mockResolvedValueOnce(
      JSON.stringify({ hasStateTable: true, hasHistoryTable: true, initialized: true })
    );
    const ready = await getHealthReady(new NextRequest("http://localhost/health/ready"));
    expect(ready.status).toBe(200);
    expect(await ready.json()).toMatchObject({ status: "ready", database: "ok", initialized: true });
  });

  it("resolves X-Forwarded-For and X-Forwarded-Proto according to TRUSTED_PROXY_HOPS", () => {
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");
    const req1 = new NextRequest("http://app:3000/api/auth/login", {
      headers: {
        "x-forwarded-for": "198.51.100.10, 203.0.113.45",
        "x-forwarded-proto": "https",
      },
    });
    expect(resolveClientIp(req1)).toBe("203.0.113.45");
    expect(isSecureRequest(req1, "http://app:3000")).toBe(true);

    vi.stubEnv("TRUSTED_PROXY_HOPS", "2");
    expect(resolveClientIp(req1)).toBe("198.51.100.10");

    vi.stubEnv("TRUSTED_PROXY_HOPS", "0");
    expect(resolveClientIp(req1)).toBeNull();
    expect(isSecureRequest(req1, "http://app:3000")).toBe(false);
    expect(isSecureRequest(req1, "https://app.example.com")).toBe(true);
  });

  it("enforces role-based page and API record permissions for ADMIN, MANAGER, and FIELD_STAFF", () => {
    // ADMIN: full access including /settings and /api/users mutations
    expect(allowsEstatePage("ADMIN", "/settings")).toBe(true);
    expect(allowsEstateApi("ADMIN", "/api/users", "POST")).toBe(true);
    expect(allowsEstateApi("ADMIN", "/api/settings/reset", "POST")).toBe(true);

    // MANAGER: operational & payroll access, but cannot access /settings or mutate /api/users
    expect(allowsEstatePage("MANAGER", "/settings")).toBe(false);
    expect(allowsEstatePage("MANAGER", "/employees")).toBe(true);
    expect(allowsEstateApi("MANAGER", "/api/settings/reset", "POST")).toBe(false);
    expect(allowsEstateApi("MANAGER", "/api/users", "POST")).toBe(false);
    expect(allowsEstateApi("MANAGER", "/api/users", "GET")).toBe(true);
    expect(allowsEstateApi("MANAGER", "/api/employees/emp-1", "PATCH")).toBe(true);

    // FIELD_STAFF: restricted to field logging pages, cannot mutate plots/employees/payroll or access reset
    expect(allowsEstatePage("FIELD_STAFF", "/daily-log")).toBe(true);
    expect(allowsEstatePage("FIELD_STAFF", "/users")).toBe(false);
    expect(allowsEstatePage("FIELD_STAFF", "/settings")).toBe(false);
    expect(allowsEstateApi("FIELD_STAFF", "/api/daily-log", "POST")).toBe(true);
    expect(allowsEstateApi("FIELD_STAFF", "/api/daily-log/master-sheet", "POST")).toBe(false);
    expect(allowsEstateApi("FIELD_STAFF", "/api/plots", "GET")).toBe(true);
    expect(allowsEstateApi("FIELD_STAFF", "/api/plots", "POST")).toBe(false);
    expect(allowsEstateApi("FIELD_STAFF", "/api/employees/emp-1", "GET")).toBe(false);
    expect(allowsEstateApi("FIELD_STAFF", "/api/salary/calculate", "POST")).toBe(false);
    expect(allowsEstateApi("FIELD_STAFF", "/api/settings/reset", "POST")).toBe(false);
  });
});
