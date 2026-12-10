"use client";

import { ActivitySection } from "@/components/daily-log/master-sheet/activity-section";
import { DispatchResult } from "@/components/daily-log/master-sheet/dispatch-result";
import { FertilizerSection } from "@/components/daily-log/master-sheet/fertilizer-section";
import { LaborSection } from "@/components/daily-log/master-sheet/labor-section";
import { MachinerySection } from "@/components/daily-log/master-sheet/machinery-section";
import { PurchaseSection } from "@/components/daily-log/master-sheet/purchase-section";
import { SalesSection } from "@/components/daily-log/master-sheet/sales-section";
import { useMasterDailySheet, type MasterDailySheetProps } from "@/components/daily-log/master-sheet/use-master-daily-sheet";
import { AlertCircle, Calendar as CalendarIcon, Check, FileText, MapPin, RefreshCw, Sprout, X } from "lucide-react";

const workSections = [
  { id: "field-activity", label: "Field work & water", component: ActivitySection },
  { id: "field-labour", label: "Labour & wages", component: LaborSection },
  { id: "field-inputs", label: "Fertilizer & inputs", component: FertilizerSection },
  { id: "field-machinery", label: "Machinery & fuel", component: MachinerySection },
  { id: "field-sales", label: "Harvest & sales", component: SalesSection },
  { id: "field-purchases", label: "Purchases", component: PurchaseSection },
];

export function MasterDailySheet(props: MasterDailySheetProps) {
  const sheet = useMasterDailySheet(props);
  const {
    activeSectionsCount,
    handleResetForm,
    errorMessage,
    setErrorMessage,
    handleSaveMasterSheet,
    selectedDate,
    onDateChange,
    selectedPlotId,
    onPlotChange,
    plots,
    selectedPlotCropId,
    handlePlotCropChange,
    filteredPlotCrops,
    crops,
    notes,
    setNotes,
    loggedBy,
    setLoggedBy,
    submitting,
  } = sheet;

  return (
    <div className="daily-sheet space-y-4">
      {errorMessage && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900">
          <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
          <span>{errorMessage}</span>
          <button type="button" aria-label="Dismiss error" onClick={() => setErrorMessage("")} className="ml-auto text-rose-500 hover:text-rose-800">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SUCCESS DISPATCH MODAL */}
      <DispatchResult {...sheet} />

      {/* THE MASTER FORM */}
      <form onSubmit={handleSaveMasterSheet} className="space-y-4">
        <section className="daily-context" aria-labelledby="work-context-heading">
          <h2 id="work-context-heading" className="mb-3 text-base font-semibold text-slate-900">Work details</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="master-sheet-date" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                <CalendarIcon className="w-3 h-3 text-emerald-600" />
                Work date
              </label>
              <input
                id="master-sheet-date"
                type="date"
                value={selectedDate}
                onChange={(e) => e.target.value && onDateChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="master-sheet-plot" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                <MapPin className="w-3 h-3 text-emerald-600" />
                Plot
              </label>
              <select
                id="master-sheet-plot"
                value={selectedPlotId}
                disabled={plots.length === 0}
                onChange={(e) => onPlotChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              >
                {plots.length === 0 && <option value="">No plots available</option>}
                {plots.map((plot) => <option key={plot.id} value={plot.id}>{plot.name}</option>)}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="master-sheet-crop" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                <Sprout className="w-3 h-3 text-emerald-600" />
                Crop / activity
              </label>
              <select
                id="master-sheet-crop"
                value={selectedPlotCropId}
                onChange={(e) => handlePlotCropChange(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
              >
                {filteredPlotCrops.length > 0 ? (
                  filteredPlotCrops.map((pc) => (
                    <option key={pc.id} value={pc.id}>
                      {pc.cropActivityName} {pc.status === "ACTIVE" ? "" : `(${pc.status})`}
                    </option>
                  ))
                ) : crops.length > 0 ? (
                  <>
                    <option value="">No Active Crop Mapped to Plot</option>
                    {crops.map((c) => (
                      <option key={c.id} value={`crop_${c.id}`}>
                        {c.name} (General)
                      </option>
                    ))}
                  </>
                ) : (
                  <option value="">No Active Crop Mapped to Plot</option>
                )}
              </select>
            </div>
          </div>
        </section>

        <div className="daily-sheet-grid">
          <nav className="daily-sheet-index" aria-label="Daily log sections">
            <h2 className="text-sm font-semibold text-slate-900">Jump to section</h2>
            <ul>
              {workSections.map(({ id, label }) => (
                <li key={id}><a href={"#" + id}>{label}</a></li>
              ))}
              <li><a href="#field-observations">Water & field observations</a></li>
              <li><a href="#daily-log-save">Review & save</a></li>
            </ul>
          </nav>

          <div className="min-w-0 space-y-4">
            {workSections.map(({ id, component: Section }) => (
              <section id={id} key={id} className="daily-sheet-section">
                <Section {...sheet} />
              </section>
            ))}
            <section id="field-observations" className="daily-context daily-sheet-section" aria-labelledby="observations-heading">
              <h2 id="observations-heading" className="mb-3 text-base font-semibold text-slate-900">Water & field observations</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2 space-y-1">
                  <label htmlFor="master-sheet-notes" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                    <FileText className="w-3 h-3 text-slate-500" />
                    Rainfall, irrigation & field notes
                  </label>
                  <textarea
                    id="master-sheet-notes"
                    rows={2}
                    placeholder="Example: Drip ran for 2 hours; check the east lateral for leaks."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="master-sheet-logged-by" className="text-[11px] font-bold text-slate-600 flex items-center gap-1.5">
                    Recorded by
                  </label>
                  <input
                    id="master-sheet-logged-by"
                    type="text"
                    placeholder="Field Supervisor"
                    value={loggedBy}
                    onChange={(e) => setLoggedBy(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
                  />
                </div>
              </div>
            </section>
          </div>
        </div>

        <div id="daily-log-save" className="daily-save-bar daily-sheet-section">
          <p aria-live="polite" className="min-w-0 text-sm font-medium text-slate-700">
            {activeSectionsCount > 0
              ? activeSectionsCount + " section" + (activeSectionsCount === 1 ? "" : "s") + " ready to save"
              : "Enter work in any section to save the log."}
          </p>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={handleResetForm} className="daily-focus min-h-10 rounded-lg px-3 text-sm font-semibold text-slate-600 hover:bg-slate-100">
              Clear fields
            </button>
            <button
              id="save-master-sheet-btn"
              type="submit"
              disabled={submitting || !selectedPlotId}
              className="daily-focus inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#174d3c] px-4 text-sm font-semibold text-white hover:bg-[#103c30] disabled:opacity-50"
            >
              {submitting ? <RefreshCw aria-hidden="true" className="size-4 animate-spin" /> : <Check aria-hidden="true" className="size-4" />}
              {submitting ? "Saving daily log…" : "Save Daily Log"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
