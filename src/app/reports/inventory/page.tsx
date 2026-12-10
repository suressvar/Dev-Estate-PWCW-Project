import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ReportTable } from "@/components/reports/report-table";
import { PrintDocument, PrintTable } from "@/components/reports/print-document";
import { PrintReportButton } from "@/components/reports/print-report-button";
import { getInventoryReport, inventoryMonth } from "@/lib/inventory-report-data";
import { withEstateStorage } from "@/lib/db-storage";

export const dynamic = "force-dynamic";

const quantity = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 6 });
const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const rate = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 4 });

export default async function InventoryReportPage({ searchParams }: { searchParams: Promise<{ month?: string | string[] }> }) {
  const { month: requested } = await searchParams;
  const month = typeof requested === "string" && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(requested)
    ? requested : inventoryMonth();
  const items = await withEstateStorage(() => getInventoryReport(month));
  const headers = ["Item", "Source", "Unit", "Opening Qty", "Opening Value", "Purchase Qty", "Purchase Value",
    "Consumption Qty", "Consumption Value", "Cost Difference", "Closing Qty", "Closing Avg. Rate", "Closing Value"];
  const rows = items.map((item) => ({
    id: `${item.source}:${item.id}`,
    cells: [
      item.name, item.source, item.unit || "-",
      quantity.format(item.opening), currency.format(item.openingValue),
      quantity.format(item.purchased), currency.format(item.purchaseValue),
      quantity.format(item.consumption), currency.format(item.consumptionValue),
      currency.format(item.consumptionDifference), quantity.format(item.closing),
      rate.format(item.averageRate), currency.format(item.closingValue),
    ],
  }));
  const issueHeaders = ["Date", "Item", "Source", "Quantity", "Avg. Rate at Issue", "Recorded Value", "Avg. Cost Value", "Difference"];
  const issueRows = items.flatMap((item) => item.issues.map((issue, index) => ({
    id: `${item.source}:${item.id}:${index}`,
    cells: [issue.date, item.name, item.source, quantity.format(issue.quantity), rate.format(issue.averageRate),
      currency.format(issue.recordedValue), currency.format(issue.value), currency.format(issue.difference)],
  }))).sort((a, b) => a.cells[0].localeCompare(b.cells[0]));
  const total = (field: "openingValue" | "purchaseValue" | "consumptionValue" | "consumptionDifference" | "closingValue") =>
    currency.format(items.reduce((sum, item) => sum + item[field], 0));

  return (
    <PageContainer className="print-report-page">
      <PrintDocument title="Inventory Report" metadata={[[ "Month", month ], [ "Stock Lines", items.length ], [ "Currency", "INR" ]]} landscape>
        <PrintTable title="All Stocks & Items" headers={headers} rows={rows}
          numeric={[3, 4, 5, 6, 7, 8, 9, 10, 11, 12]}
          totals={["Total Value (INR)", "", "", "", total("openingValue"), "", total("purchaseValue"), "",
            total("consumptionValue"), total("consumptionDifference"), "", "", total("closingValue")]} />
        {issueRows.length > 0 && (
          <PrintTable title="Consumption Details" headers={issueHeaders} rows={issueRows} numeric={[3, 4, 5, 6, 7]} />
        )}
      </PrintDocument>
      <PageHeader title="Inventory Report" breadcrumbs={[{ label: "Report", href: "/reports" }, { label: "Inventory" }]}
        actions={
          <>
            <Link href="/reports/stock-inventory" className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-[#174D3C] hover:bg-slate-50">
              Stock Adjustments & Alerts
            </Link>
            <PrintReportButton />
          </>
        }
      />
      <form action="/reports/inventory" className="flex flex-wrap items-end gap-3">
        <label className="grid gap-1 text-sm font-medium text-slate-700">
          Report month
          <input className="rounded-lg border border-slate-300 bg-white px-3 py-2" type="month" name="month" defaultValue={month} required />
        </label>
        <button className="rounded-lg bg-[#174D3C] px-4 py-2.5 text-sm font-semibold text-white" type="submit">View Month</button>
      </form>
      <p className="text-sm text-slate-600">
        Opening + purchases − consumption = closing. Closing quantity and value carry into the next month.
        Each purchase updates the weighted-average rate. The cost difference compares consumption at that rate with its recorded cost.
      </p>
      <p className="text-sm text-slate-600">
        Feed, medicine and vaccine rows use the latest saved stock snapshot and its recorded rate.
        Standalone operation items use current stock. Older Godown balances may include inferred usage where movement records are missing.
      </p>
      <ReportTable title="All Stocks & Items" headers={headers} rows={rows} emptyMessage="No inventory records for this month." />
      <ReportTable title="Consumption Details" headers={issueHeaders} rows={issueRows} emptyMessage="No consumption recorded for this month." />
    </PageContainer>
  );
}
