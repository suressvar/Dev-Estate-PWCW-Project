import type { DashboardAnalytics } from "@/types/api";

/** A mutation succeeds only when the server accepts it. Keep server rejection text usable by forms. */
export async function writeRequest(url: string, options: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(typeof body?.error === 'string' ? body.error : 'Unable to save changes. Please try again.');
  }
  return response;
}

export async function fetchDashboardAnalytics(url = "/api/analytics", signal?: AbortSignal): Promise<DashboardAnalytics> {
  const response = await fetch(url, { signal });
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(typeof data?.error === "string" ? data.error : "Analytics is unavailable. Try again.");
  }
  const kpis = data?.kpis;
  const totals = [kpis?.totalRevenue, kpis?.totalExpenses, kpis?.netProfit, kpis?.currentFertilizerStockKg, kpis?.currentDieselStockLiters];
  if (!totals.every(Number.isFinite) || !Array.isArray(data?.plotPnL) || !Array.isArray(data.cropPnL) || !Array.isArray(data.plotDrillDown)) {
    throw new Error("The server returned an incomplete analytics response. Try again.");
  }
  return data;
}
