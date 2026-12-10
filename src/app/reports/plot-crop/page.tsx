import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ReportTable } from "@/components/reports/report-table";
import { PrintDocument, PrintTable } from "@/components/reports/print-document";
import { PrintReportButton } from "@/components/reports/print-report-button";
import { getCropCycles } from "@/lib/crop-cycle-data";
import { getCrops, getPlotCrops, getPlots } from "@/lib/master-data";
import { withEstateStorage } from "@/lib/db-storage";

export const dynamic = "force-dynamic";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default async function PlotCropReportPage() {
  const { plots, crops, assignments, cycles } = await withEstateStorage(() => ({
    plots: getPlots(), crops: getCrops(), assignments: getPlotCrops(), cycles: getCropCycles(),
  }));
  const plotNames = new Map(plots.map((plot) => [plot.id, plot.name]));
  const cropNames = new Map(crops.map((crop) => [crop.id, crop.name]));
  const tracking = {
    title: "Plot-Crop Tracking",
    headers: ["Plot", "Crop / Activity", "Start Date", "End Date", "Status"],
    rows: assignments.map((assignment) => ({
      id: assignment.id,
      cells: [
        plotNames.get(assignment.plotId) ?? assignment.plotName,
        cropNames.get(assignment.cropActivityId) ?? assignment.cropActivityName,
        assignment.startDate, assignment.endDate || "-", assignment.status,
      ],
    })),
  };
  const cycleTable = {
    title: "Crop Cycles & P&L",
    headers: ["Crop", "Plot", "Sowing Date", "Expected Harvest", "Actual Harvest", "Status", "Income", "Expenses", "Net P&L"],
    rows: cycles.map((cycle) => ({
      id: cycle.id,
      cells: [
        cycle.cropName, cycle.plotName, cycle.sowingDate, cycle.expectedHarvestDate || "-",
        cycle.actualHarvestDate || "-", cycle.status,
        ...[cycle.totalIncome, cycle.totalExpenses, cycle.netProfitLoss].map((value) => currency.format(value)),
      ],
    })),
  };
  const plotTable = {
    title: "Plots Master",
    headers: ["Plot", "Location", "Area (acres)", "Status"],
    rows: plots.map((plot) => ({
      id: plot.id, cells: [plot.name, plot.location || "-", plot.areaAcres, plot.status],
    })),
  };
  const cropTable = {
    title: "Crops & Activities",
    headers: ["Crop / Activity", "Type"],
    rows: crops.map((crop) => ({ id: crop.id, cells: [crop.name, crop.type || "-"] })),
  };

  return (
    <PageContainer className="print-report-page">
      <PrintDocument title="Plot Crop Report" metadata={[["Plots", plots.length], ["Crop Cycles", cycles.length], ["Currency", "INR"]]} landscape>
        <PrintTable {...tracking} />
        <PrintTable {...cycleTable} numeric={[6, 7, 8]} />
        <PrintTable {...plotTable} numeric={[2]} />
        <PrintTable {...cropTable} />
      </PrintDocument>
      <PageHeader
        title="Plot Crop Report"
        breadcrumbs={[{ label: "Report", href: "/reports" }, { label: "Plot Crop" }]}
        actions={<PrintReportButton />}
      />

      <ReportTable
        {...tracking}
        emptyMessage="No plot-crop assignments have been recorded."
      />

      <ReportTable
        {...cycleTable}
        rows={cycleTable.rows.map((row) => ({
          id: row.id,
          cells: [
            <Link key={row.id} href={`/crop-cycles/${row.id}`} prefetch={false} className="text-[#174D3C] hover:underline">
              {row.cells[0]}
            </Link>,
            ...row.cells.slice(1),
          ],
        }))}
        emptyMessage="No crop cycles have been recorded."
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ReportTable
          {...plotTable}
          emptyMessage="No plots have been recorded."
        />
        <ReportTable
          {...cropTable}
          emptyMessage="No crops or activities have been recorded."
        />
      </div>
    </PageContainer>
  );
}
