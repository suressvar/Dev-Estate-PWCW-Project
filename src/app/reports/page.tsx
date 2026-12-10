"use client";

import { useCallback, useEffect, useState } from "react";
import type { DashboardAnalytics } from "@/types/api";
import { fetchDashboardAnalytics } from "@/lib/http-client";
import { PageContainer } from "@/components/layout/page-container";
import { PrintDocument, PrintTable, printAmount, printPeriod } from "@/components/reports/print-document";
import { PageHeader } from "@/components/layout/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { ContentCard } from "@/components/ui/content-card";
import {
    Calendar,
    Printer,
  TrendingDown,
  TrendingUp,
  DollarSign,
  ArrowRight,
  Layers,
  Sprout,
  Scale,
  ClipboardList,
} from "lucide-react";
import Link from "next/link";

export default function ReportsPage() {
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [period, setPeriod] = useState("All dates");
  const [analytics, setAnalytics] = useState<DashboardAnalytics | null>(null);
  const [analyticsError, setAnalyticsError] = useState("");
  const [retryCount, setRetryCount] = useState(0);

  const fetchAnalytics = useCallback(async (signal?: AbortSignal) => {
    setAnalyticsError("");
    let url = "/api/analytics";
    const params = new URLSearchParams();
    if (startDate) params.append("startDate", startDate);
    if (endDate) params.append("endDate", endDate);
    if (params.toString()) url += `?${params.toString()}`;

    try {
      const data = await fetchDashboardAnalytics(url, signal);
      if (signal?.aborted) return;
      setAnalytics(data);
      setPeriod(printPeriod(startDate, endDate));
    } catch (error) {
      if (!signal?.aborted) setAnalyticsError(error instanceof Error ? error.message : "Analytics is unavailable. Try again.");
    }
  }, [endDate, startDate]);

  useEffect(() => {
    const controller = new AbortController();
    const pending = setTimeout(() => void fetchAnalytics(controller.signal), 0);
    return () => {
      clearTimeout(pending);
      controller.abort();
    };
  }, [fetchAnalytics, retryCount]);

  const loadError = analyticsError && (
    <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 print:hidden">
      <p>{analyticsError}{analytics ? " Showing the last successfully loaded report." : ""}</p>
      <button type="button" className="mt-2 font-semibold underline" onClick={() => setRetryCount(count => count + 1)}>Retry</button>
    </div>
  );

  if (!analytics) {
    return (
      <PageContainer>
        {loadError || <div className="py-20 text-center text-xs text-slate-500 font-medium">Generating Financial & Operational Reports...</div>}
      </PageContainer>
    );
  }

  const { kpis, plotPnL, cropPnL } = analytics;

  return (
    <PageContainer className="print-report-page">
      {loadError}
      <PrintDocument title="Financial & Operational Report" metadata={[["Period", period]]} landscape>
        <PrintTable
          title="Estate Summary"
          headers={["Gross Revenue (INR)", "Operating Expenses (INR)", "Net Profit / Loss (INR)"]}
          numeric={[0, 1, 2]}
          rows={[{ id: "summary", cells: [kpis.totalRevenue, kpis.totalExpenses, kpis.netProfit].map(printAmount) }]}
        />
        <PrintTable
          title="Plot-wise Profitability"
          headers={["Plot", "Revenue (INR)", "Expenses (INR)", "Net Profit / Loss (INR)"]}
          numeric={[1, 2, 3]}
          rows={plotPnL.map((row) => ({ id: row.plot, cells: [row.plot, ...[row.Revenue, row.Expense, row.NetProfit].map(printAmount)] }))}
        />
        <PrintTable
          title="Crop-wise Performance"
          headers={["Crop", "Revenue (INR)", "Expenses (INR)", "Net Profit / Loss (INR)"]}
          numeric={[1, 2, 3]}
          rows={cropPnL.map((row) => ({ id: row.crop, cells: [row.crop, ...[row.Revenue, row.Expense, row.NetProfit].map(printAmount)] }))}
        />
      </PrintDocument>
      <PageHeader
        title="Financial & Operational Reports"
        description="Comprehensive audit of estate revenues, expenditures, plot profitability, and operational performance."
        breadcrumbs={[
          { label: "Report", href: "/reports" },
          { label: "Analytics Overview" },
        ]}
        actions={
          <div className="flex flex-wrap items-center gap-2.5 print:hidden">
            <div className="flex items-center gap-2 bg-white px-3 py-1.5 rounded-lg border border-slate-200 text-xs shadow-xs">
              <Calendar className="w-3.5 h-3.5 text-slate-400" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent border-0 text-slate-700 text-xs focus:ring-0 p-0 font-medium"
              />
              <span className="text-slate-400">to</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent border-0 text-slate-700 text-xs focus:ring-0 p-0 font-medium"
              />
            </div>
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#174D3C] hover:bg-[#103C30] text-white text-xs font-semibold rounded-lg shadow-xs transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Export PDF
            </button>
          </div>
        }
      />

      {/* Direct Report Module Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 print:hidden">
        <Link
          href="/reports/pnl"
          className="group p-4 bg-white hover:bg-slate-50/80 rounded-xl border border-slate-200 shadow-xs transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-[#EAF3EE] text-[#174D3C] flex items-center justify-center font-bold">
              <Scale className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 group-hover:text-[#174D3C] transition-colors">
                Profit & Loss Statement
              </div>
              <div className="text-xs text-slate-500">
                Statutory T-format double-column statement
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#174D3C] group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/reports/consolidated"
          className="group p-4 bg-white hover:bg-slate-50/80 rounded-xl border border-slate-200 shadow-xs transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
              <ClipboardList className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 group-hover:text-blue-700 transition-colors">
                Consolidated Master Report
              </div>
              <div className="text-xs text-slate-500">
                Unified audit across 5 operational streams
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/reports/plot-crop"
          className="group p-4 bg-white hover:bg-slate-50/80 rounded-xl border border-slate-200 shadow-xs transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 shrink-0 rounded-lg bg-[#EAF3EE] text-[#174D3C] flex items-center justify-center">
              <Sprout className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 group-hover:text-[#174D3C]">Plot Crop</div>
              <div className="text-xs text-slate-500">Plots, crops, and crop cycle P&L</div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 shrink-0 text-slate-400 group-hover:text-[#174D3C] group-hover:translate-x-0.5 transition-all" />
        </Link>

        <Link
          href="/reports/inventory"
          className="group p-4 bg-white hover:bg-slate-50/80 rounded-xl border border-slate-200 shadow-xs transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 group-hover:text-amber-700 transition-colors">
                Inventory
              </div>
              <div className="text-xs text-slate-500">
                Opening value, consumption, and closing stock
              </div>
            </div>
          </div>
          <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-amber-700 group-hover:translate-x-0.5 transition-all" />
        </Link>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <StatCard
          variant="emerald"
          title="Total Estate Revenue"
          description="All crop sales & harvests"
          value={`₹${kpis.totalRevenue.toLocaleString()}`}
          icon={<TrendingUp className="w-5 h-5" />}
        />
        <StatCard
          variant="rose"
          title="Total Operating Expense"
          description="Labor, inputs & farm overheads"
          value={`₹${kpis.totalExpenses.toLocaleString()}`}
          icon={<TrendingDown className="w-5 h-5" />}
        />
        <StatCard
          variant="blue"
          title="Net Operating Profit"
          description={kpis.netProfit >= 0 ? "Operating Profit" : "Operating Loss"}
          value={`₹${kpis.netProfit.toLocaleString()}`}
          trend={{
            value: kpis.netProfit >= 0 ? "NET PROFIT" : "NET LOSS",
            isPositive: kpis.netProfit >= 0,
          }}
          icon={
            <DollarSign
              className={`w-5 h-5 ${
                kpis.netProfit >= 0 ? "text-[#174D3C]" : "text-rose-600"
              }`}
            />
          }
        />
      </div>

      {/* Plot-Wise P&L Report Table */}
      <ContentCard
        title="Plot-wise Profitability Audit Report"
        subtitle="Gross revenue, operating expenses, and net margin segmented per cultivated plot."
      >
        <div className="overflow-x-auto -mx-6 -mb-6">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-slate-600 font-semibold uppercase tracking-wider">
                <th className="py-3 px-6">Land Plot</th>
                <th className="py-3 px-6 text-right">Total Crop Revenue</th>
                <th className="py-3 px-6 text-right">Total Operating Expenses</th>
                <th className="py-3 px-6 text-right font-bold">Net Plot Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {plotPnL.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No plot financial data available for this range.
                  </td>
                </tr>
              ) : (
                plotPnL.map((item, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-6 font-semibold text-slate-900">
                      {item.plot}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-medium text-emerald-700">
                      ₹{item.Revenue.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-medium text-rose-600">
                      ₹{item.Expense.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-bold">
                      <span
                        className={
                          item.NetProfit >= 0
                            ? "text-[#174D3C]"
                            : "text-rose-600"
                        }
                      >
                        {item.NetProfit >= 0 ? "+" : ""}₹{item.NetProfit.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ContentCard>

      {/* Crop-Wise Audit Table */}
      <ContentCard
        title="Crop-wise Performance Audit Report"
        subtitle="Operational economics and margins per cultivated crop across all seasons."
      >
        <div className="overflow-x-auto -mx-6 -mb-6">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-[#F8FAFC] text-slate-600 font-semibold uppercase tracking-wider">
                <th className="py-3 px-6">Crop / Activity</th>
                <th className="py-3 px-6 text-right">Revenue Earned</th>
                <th className="py-3 px-6 text-right">Input Costs</th>
                <th className="py-3 px-6 text-right font-bold">Crop Net Profit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {cropPnL.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-slate-400">
                    No crop financial data available for this range.
                  </td>
                </tr>
              ) : (
                cropPnL.map((item, idx: number) => (
                  <tr key={idx} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3.5 px-6 font-semibold text-slate-900">
                      {item.crop}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-medium text-emerald-700">
                      ₹{item.Revenue.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-medium text-rose-600">
                      ₹{item.Expense.toLocaleString()}
                    </td>
                    <td className="py-3.5 px-6 text-right font-mono font-bold">
                      <span
                        className={
                          item.NetProfit >= 0
                            ? "text-[#174D3C]"
                            : "text-rose-600"
                        }
                      >
                        {item.NetProfit >= 0 ? "+" : ""}₹{item.NetProfit.toLocaleString()}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ContentCard>
    </PageContainer>
  );
}
