import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "../src/app/api/analytics/route";
import * as storage from "../src/lib/db-storage";
import { fetchDashboardAnalytics } from "../src/lib/http-client";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("analytics availability", () => {
  it("returns a JSON service error when database access fails", async () => {
    vi.spyOn(storage, "getDatabase").mockImplementation(() => { throw new Error("database offline"); });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const response = await GET(new Request("http://localhost/api/analytics"));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toContain("PostgreSQL");
  });

  it.each([200, 500])("handles an empty HTTP %s response without a JSON parser error", async status => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(null, { status })));
    await expect(fetchDashboardAnalytics()).rejects.toThrow(/analytics (response|is unavailable)/i);
  });

  it("accepts analytics generated from one database snapshot", async () => {
    const read = vi.spyOn(storage, "getDatabase");
    const response = await GET(new Request("http://localhost/api/analytics"));
    expect(response.status).toBe(200);
    expect(read).toHaveBeenCalledTimes(1);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
    await expect(fetchDashboardAnalytics()).resolves.toMatchObject({ kpis: { totalRevenue: 0 }, plotDrillDown: [] });
  });
});
