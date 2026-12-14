"use client";

import { errorMessage as getErrorMessage } from "@/lib/errors";
import { MasterDailySheet } from "@/components/daily-log/master-daily-sheet";
import { ACTIVITY_TYPES } from "@/components/daily-log/master-sheet/options";
import { ActivityType, DailyLogItem } from "@/lib/db-storage";
import { PageContainer } from "@/components/layout/page-container";
import { ContentCard } from "@/components/ui/content-card";
import {
  AlertCircle,
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileSpreadsheet,
  MapPin,
  Plus,
  RefreshCw,
  RotateCcw,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { useSearchParams } from "next/navigation";
import React, { Suspense, useCallback, useEffect, useState } from "react";
import "./daily-log.css";

function getTodayString(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function adjustDate(dateStr: string, daysOffset: number): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + daysOffset);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function DailyLogContent() {
  const searchParams = useSearchParams();
  const initialPlotId = searchParams.get("plotId") || "";
  const initialDate = searchParams.get("date") || getTodayString();

  const [selectedDate, setSelectedDate] = useState<string>(initialDate);
  const [selectedPlotId, setSelectedPlotId] = useState<string>(initialPlotId);
  const [plots, setPlots] = useState<{ id: string; name: string }[]>([]);
  const [employees, setEmployees] = useState<{ id: string; name: string }[]>([]);
  const [currentLog, setCurrentLog] = useState<DailyLogItem | null>(null);
  const [allDateLogs, setAllDateLogs] = useState<DailyLogItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionMessage, setActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [activeView, setActiveView] = useState<"sheet" | "tasks">("sheet");

  // Add activity modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newActivityType, setNewActivityType] = useState<ActivityType>("IRRIGATION");
  const [newCustomActivity, setNewCustomActivity] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [newWorkerIds, setNewWorkerIds] = useState<string[]>([]);
  const [isSubmittingActivity, setIsSubmittingActivity] = useState(false);

  // Not done inline reason modal/state
  const [notDoneTargetId, setNotDoneTargetId] = useState<string | null>(null);
  const [notDoneReason, setNotDoneReason] = useState("");
  const [notDoneError, setNotDoneError] = useState("");

  // Load master data (plots & employees)
  useEffect(() => {
    async function loadMasterData() {
      try {
        const [plotsRes, empsRes] = await Promise.all([
          fetch("/api/plots"),
          fetch("/api/employees"),
        ]);
        if (plotsRes.ok) {
          const plotsData = await plotsRes.json();
          setPlots(plotsData);
          if (!selectedPlotId && plotsData.length > 0) {
            setSelectedPlotId(plotsData[0].id);
          }
        }
        if (empsRes.ok) {
          const empsData = await empsRes.json();
          setEmployees(empsData);
        }
      } catch (e) {
        console.error("Failed to load plots or employees", e);
      }
    }
    loadMasterData();
  }, [selectedPlotId]);

  // Load daily logs for selected date & plot
  const loadDailyLogs = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/daily-log?date=${selectedDate}`);
      if (res.ok) {
        const data: DailyLogItem[] = await res.json();
        setAllDateLogs(data);
        const matching = data.find((l) => l.plotId === selectedPlotId);
        setCurrentLog(matching || null);
      }
    } catch (e) {
      console.error("Failed to load daily logs", e);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedPlotId]);

  useEffect(() => {
    let dispose: void | (() => void);
    const pending = setTimeout(() => {
      dispose = (() => {
        loadDailyLogs();
      })();
    }, 0);
    return () => {
      clearTimeout(pending);
      if (typeof dispose === "function") dispose();
    };
  }, [loadDailyLogs]);

  // Handle Plot change
  const handlePlotChange = (newPlotId: string) => {
    setSelectedPlotId(newPlotId);
    const matching = allDateLogs.find((l) => l.plotId === newPlotId);
    setCurrentLog(matching || null);
  };

  // Quick initial log creation for plot+date
  const handleCreateDailyLog = async () => {
    if (!selectedPlotId) return;
    try {
      const res = await fetch("/api/daily-log", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          plotId: selectedPlotId,
          date: selectedDate,
          createdBy: "Field Supervisor",
          status: "PLANNED",
        }),
      });
      if (res.ok) {
        const newLog = await res.json();
        setCurrentLog(newLog);
        setActionMessage({
          type: "success",
          text: "Daily log initialized for selected plot.",
        });
        loadDailyLogs();
      }
    } catch (e) {
      console.error("Failed to create daily log", e);
    }
  };

  // Add work activity
  const handleAddActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newActivityType === "OTHER" && !newCustomActivity.trim()) {
      setActionMessage({
        type: "error",
        text: "Please enter custom activity name",
      });
      return;
    }

    try {
      setIsSubmittingActivity(true);
      let targetLogId = currentLog?.id;

      // If no log exists yet for this plot+date, upsert it first
      if (!targetLogId) {
        const upsertRes = await fetch("/api/daily-log", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            plotId: selectedPlotId,
            date: selectedDate,
            createdBy: "Field Supervisor",
          }),
        });
        if (!upsertRes.ok) throw new Error("Could not initialize daily log");
        const logData = await upsertRes.json();
        targetLogId = logData.id;
        setCurrentLog(logData);
      }

      const res = await fetch(`/api/daily-log/${targetLogId}/activities`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          activityType: newActivityType,
          customActivity:
            newActivityType === "OTHER" ? newCustomActivity.trim() : undefined,
          description: newDescription.trim() || undefined,
          assignedWorkerIds: newWorkerIds,
          plannedFlag: true,
          completedFlag: false,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        setCurrentLog(data.dailyLog);
        setIsAddModalOpen(false);
        setNewCustomActivity("");
        setNewDescription("");
        setNewWorkerIds([]);
        setNewActivityType("IRRIGATION");
        setActionMessage({
          type: "success",
          text: "Activity added successfully!",
        });
        loadDailyLogs();
      } else {
        const err = await res.json();
        setActionMessage({
          type: "error",
          text: err.error || "Failed to add activity",
        });
      }
    } catch (e) {
      setActionMessage({
        type: "error",
        text: getErrorMessage(e) || "An error occurred",
      });
    } finally {
      setIsSubmittingActivity(false);
    }
  };

  // Update activity status toggle (Done / Pending)
  const handleStatusToggle = async (
    activityId: string,
    targetStatus: "DONE" | "PENDING"
  ) => {
    if (!currentLog) return;
    try {
      const res = await fetch(
        `/api/daily-log/${currentLog.id}/activities/${activityId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: targetStatus }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        setCurrentLog(data.dailyLog);
        loadDailyLogs();
      }
    } catch (e) {
      console.error("Failed to update status", e);
    }
  };

  // Open Not Done reason prompt
  const openNotDoneModal = (
    activityId: string,
    currentReason?: string | null
  ) => {
    setNotDoneTargetId(activityId);
    setNotDoneReason(currentReason || "");
    setNotDoneError("");
  };

  // Submit Not Done reason
  const submitNotDone = async () => {
    if (!notDoneTargetId || !currentLog) return;
    if (!notDoneReason.trim()) {
      setNotDoneError(
        "A valid reason is mandatory when marking an activity as Not Done."
      );
      return;
    }

    try {
      const res = await fetch(
        `/api/daily-log/${currentLog.id}/activities/${notDoneTargetId}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status: "NOT_DONE",
            reasonIfNotDone: notDoneReason.trim(),
          }),
        }
      );

      if (res.ok) {
        const data = await res.json();
        setCurrentLog(data.dailyLog);
        setNotDoneTargetId(null);
        setNotDoneReason("");
        setNotDoneError("");
        setActionMessage({
          type: "success",
          text: "Activity marked as Not Done with reason.",
        });
        loadDailyLogs();
      } else {
        const err = await res.json();
        setNotDoneError(err.error || "Failed to mark as Not Done.");
      }
    } catch (e) {
      setNotDoneError(getErrorMessage(e) || "Failed to submit reason");
    }
  };

  // Delete activity
  const handleDeleteActivity = async (activityId: string) => {
    if (!currentLog) return;
    if (!confirm("Are you sure you want to remove this activity?")) return;

    try {
      const res = await fetch(
        `/api/daily-log/${currentLog.id}/activities/${activityId}`,
        {
          method: "DELETE",
        }
      );
      if (res.ok) {
        const data = await res.json();
        setCurrentLog(data.dailyLog);
        setActionMessage({ type: "success", text: "Activity removed." });
        loadDailyLogs();
      }
    } catch (e) {
      console.error("Failed to delete activity", e);
    }
  };

  // Run carry forward end-of-day rollover manually
  const handleRunCarryForward = async () => {
    try {
      const res = await fetch("/api/daily-log/auto-transition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ referenceDate: selectedDate }),
      });
      const data = await res.json();
      if (res.ok) {
        setActionMessage({
          type: "success",
          text: `Rollover complete: ${data.transitionedActivitiesCount} items auto-flagged Not Done; ${data.carriedForwardCount} items carried forward to next day.`,
        });
        loadDailyLogs();
      } else {
        setActionMessage({
          type: "error",
          text: data.error || "Failed to run carry forward.",
        });
      }
    } catch (e) {
      setActionMessage({
        type: "error",
        text: getErrorMessage(e) || "Error running rollover",
      });
    }
  };

  // Metrics for selected log
  const activities = currentLog?.activities || [];
  const completedCount = activities.filter((a) => a.completedFlag).length;
  const notDoneCount = activities.filter(
    (a) => !a.completedFlag && !a.plannedFlag
  ).length;
  const pendingCount = activities.filter(
    (a) => a.plannedFlag && !a.completedFlag
  ).length;
  const carriedCount = activities.filter(
    (a) => !!a.carriedForwardFromId
  ).length;

  const currentPlot = plots.find((p) => p.id === selectedPlotId);

  return (
    <PageContainer maxWidth="7xl" className="daily-work-log">
      {/* Alert feedback notification */}
      {actionMessage && (
        <div
          id="action-feedback-alert"
          role={actionMessage.type === "error" ? "alert" : "status"}
          className={`p-4 rounded-xl flex items-center justify-between border shadow-xs transition-all ${
            actionMessage.type === "success"
              ? "bg-[#EAF3EE] text-[#174D3C] border-[#174D3C]/20"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2.5">
            {actionMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 text-[#174D3C] shrink-0" />
            ) : (
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0" />
            )}
            <span className="text-xs font-semibold">{actionMessage.text}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded-lg hover:bg-black/5 text-slate-500"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <header className="relative overflow-hidden rounded-2xl border border-[#245748] bg-[#143e32] px-5 py-6 text-white sm:px-7 sm:py-7">
        <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-56 size-96 rotate-12 rounded-[40%] border border-white/10 shadow-[0_0_0_22px_rgba(255,255,255,0.04),0_0_0_44px_rgba(255,255,255,0.03)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="mb-2 text-xs font-semibold tracking-[0.15em] text-emerald-200">DEV ESTATES FIELD OPERATIONS</p>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Daily Work Tracking</h1>
            <p className="mt-2 max-w-lg text-sm leading-relaxed text-emerald-50/85">
              Record field work, water use, labour, and crop operations for each plot.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              id="run-carry-forward-btn"
              type="button"
              onClick={handleRunCarryForward}
              className="daily-focus inline-flex min-h-10 items-center gap-2 rounded-lg border border-white/35 px-3 font-semibold text-sm hover:bg-white/10"
            >
              <RotateCcw aria-hidden="true" className="size-4" />
              Carry Forward
            </button>
            <button
              id="add-activity-btn"
              type="button"
              disabled={!currentPlot}
              onClick={() => {
                setActiveView("tasks");
                setIsAddModalOpen(true);
              }}
              className="daily-focus inline-flex min-h-10 items-center gap-2 rounded-lg bg-emerald-100 px-3.5 font-semibold text-sm text-[#143e32] hover:bg-white disabled:opacity-50"
            >
              <Plus aria-hidden="true" className="size-4" />
              Add Activity
            </button>
          </div>
        </div>
      </header>

      <nav aria-label="Daily Work Log views" className="grid grid-cols-2 gap-1 rounded-xl border border-[#d7e1da] bg-[#eef3ef] p-1 sm:max-w-md">
        <button
          id="tab-master-sheet"
          type="button"
          aria-pressed={activeView === "sheet"}
          onClick={() => setActiveView("sheet")}
          className={`daily-view-control ${activeView === "sheet" ? "daily-view-active" : ""}`}
        >
          <FileSpreadsheet aria-hidden="true" className="size-4 shrink-0" />
          Record Work
        </button>
        <button
          id="tab-task-board"
          type="button"
          aria-pressed={activeView === "tasks"}
          onClick={() => setActiveView("tasks")}
          className={`daily-view-control ${activeView === "tasks" ? "daily-view-active" : ""}`}
        >
          <ClipboardList aria-hidden="true" className="size-4 shrink-0" />
          Plot Activity Board
        </button>
      </nav>

      {activeView === "tasks" && (
        <section className="daily-context grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="Activity board date and plot">
          <div className="min-w-0">
            <label htmlFor="date-picker-input" className="daily-field-label">Work date</label>
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setSelectedDate(adjustDate(selectedDate, -1))}
                className="daily-focus grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50" title="Previous Day" aria-label="Previous day">
                <ChevronLeft aria-hidden="true" className="size-4" />
              </button>
              <div className="relative flex min-w-28 flex-1 items-center gap-2 rounded-lg border border-slate-200 px-2.5">
                <CalendarIcon aria-hidden="true" className="size-4 shrink-0 text-[#174d3c]" />
                <input id="date-picker-input" type="date" value={selectedDate}
                  onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                  className="daily-focus min-h-10 w-full min-w-0 text-sm font-medium text-slate-900" />
              </div>
              <button type="button" onClick={() => setSelectedDate(adjustDate(selectedDate, 1))}
                className="daily-focus grid size-10 shrink-0 place-items-center rounded-lg border border-slate-200 hover:bg-slate-50" title="Next Day" aria-label="Next day">
                <ChevronRight aria-hidden="true" className="size-4" />
              </button>
              <button type="button" onClick={() => setSelectedDate(getTodayString())}
                className="daily-focus min-h-10 rounded-lg bg-[#eef3ef] px-3 text-xs font-semibold text-[#174d3c] hover:bg-[#e2ebe4]">
                Today
              </button>
            </div>
          </div>
          <div className="min-w-0">
            <label htmlFor="plot-select" className="daily-field-label">Plot</label>
            <select id="plot-select" value={selectedPlotId} onChange={(e) => handlePlotChange(e.target.value)} disabled={plots.length === 0}
              className="daily-focus min-h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-900">
              {plots.length === 0 && <option value="">No plots available</option>}
              {plots.map((plot) => <option key={plot.id} value={plot.id}>{plot.name}</option>)}
            </select>
          </div>
        </section>
      )}

      <section hidden={activeView !== "sheet"} aria-label="Record work">
        <MasterDailySheet
          selectedDate={selectedDate}
          selectedPlotId={selectedPlotId}
          plots={plots}
          employees={employees}
          onDateChange={setSelectedDate}
          onPlotChange={handlePlotChange}
          onSuccess={() => { void loadDailyLogs(); }}
        />
      </section>

      {activeView === "tasks" && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 daily-activity-board">
          {/* Left Column: Plot Daily Log Summary */}
          <div className="order-2 space-y-4 lg:order-1 lg:col-span-1">
            <div className="bg-white rounded-xl p-5 border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <MapPin className="w-4 h-4 text-[#174D3C]" />
                  <span className="truncate">
                    {currentPlot?.name || "Selected Plot"}
                  </span>
                </div>
                <span
                  id="daily-log-status-badge"
                  className={`px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide uppercase ${
                    currentLog?.status === "COMPLETED"
                      ? "bg-[#EAF3EE] text-[#174D3C]"
                      : currentLog?.status === "IN_PROGRESS"
                      ? "bg-blue-50 text-blue-700"
                      : currentLog?.status === "NOT_DONE"
                      ? "bg-rose-50 text-rose-700"
                      : "bg-amber-50 text-amber-700"
                  }`}
                >
                  {currentLog?.status.replaceAll("_", " ") || "No log"}
                </span>
              </div>

              {/* Metrics Chips */}
              <div className="grid grid-cols-2 gap-2 text-center">
                <div className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200">
                  <div className="text-[11px] text-slate-500 font-medium">Activities</div>
                  <div className="text-lg font-bold text-slate-900 mt-0.5">
                    {activities.length}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#EAF3EE] border border-[#174D3C]/20">
                  <div className="text-[11px] text-[#174D3C] font-medium">Completed</div>
                  <div className="text-lg font-bold text-[#174D3C] mt-0.5">
                    {completedCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200">
                  <div className="text-[11px] text-amber-700 font-medium">Pending</div>
                  <div className="text-lg font-bold text-amber-800 mt-0.5">
                    {pendingCount}
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200">
                  <div className="text-[11px] text-rose-700 font-medium">Not Done</div>
                  <div className="text-lg font-bold text-rose-800 mt-0.5">
                    {notDoneCount}
                  </div>
                </div>
              </div>

              {carriedCount > 0 && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-xs font-medium flex items-center gap-2">
                  <RotateCcw className="w-4 h-4 text-blue-600 shrink-0" />
                  <span>
                    <strong>{carriedCount}</strong> activit
                    {carriedCount === 1 ? "y" : "ies"} carried forward from prior dates.
                  </span>
                </div>
              )}

              {/* Daily Log Details */}
              {currentLog ? (
                <div className="space-y-2 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-400">Supervisor / Logged By:</span>
                    <span className="font-semibold text-slate-800">
                      {currentLog.createdBy || "Field Staff"}
                    </span>
                  </div>
                  {currentLog.notes && (
                    <div className="pt-1">
                      <span className="text-slate-400 block mb-1">Log Notes:</span>
                      <p className="p-2.5 rounded-lg bg-[#F8FAFC] border border-slate-200 text-slate-700 italic">
                        &ldquo;{currentLog.notes}&rdquo;
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-4 space-y-2">
                  <p className="text-xs text-slate-500">
                    No daily log entry recorded for this plot on {selectedDate}.
                  </p>
                  <button
                    disabled={!currentPlot}
                    onClick={handleCreateDailyLog}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white transition-colors"
                  >
                    Start Daily Log
                  </button>
                </div>
              )}
            </div>

            {/* Quick Date Switcher for Other Plots */}
            <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-xs">
              <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                All Plots for {selectedDate}
              </h4>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {plots.map((p) => {
                  const log = allDateLogs.find((l) => l.plotId === p.id);
                  const isSelected = p.id === selectedPlotId;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handlePlotChange(p.id)}
                      aria-pressed={isSelected}
                      className={`w-full text-left p-2 rounded-lg text-xs font-medium flex items-center justify-between transition-colors ${
                        isSelected
                          ? "bg-[#EAF3EE] text-[#174D3C] font-semibold"
                          : "hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      <span className="truncate">{p.name}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                          log?.status === "COMPLETED"
                            ? "bg-[#EAF3EE] text-[#174D3C]"
                            : log?.status === "NOT_DONE"
                            ? "bg-rose-50 text-rose-700"
                            : log
                            ? "bg-amber-50 text-amber-700"
                            : "bg-slate-100 text-slate-400"
                        }`}
                      >
                        {log ? `${log.activities.length} tasks` : "No log"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Day View Activities List */}
          <div className="order-1 min-w-0 space-y-4 lg:order-2 lg:col-span-2">
            <ContentCard
              title={`Activities · ${currentPlot?.name || "Select a plot"}`}
              subtitle={`Scheduled tasks, field crew allocations, and status for ${selectedDate}.`}
              action={
                <button
                  disabled={!currentPlot}
                  onClick={() => setIsAddModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-xs transition-colors disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Activity
                </button>
              }
            >
              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-xs">
                  <RefreshCw className="w-4 h-4 animate-spin text-[#174D3C]" />
                  Loading daily activities...
                </div>
              ) : activities.length === 0 ? (
                <div className="text-center py-12 px-4 space-y-3">
                  <div className="w-12 h-12 mx-auto rounded-xl bg-[#EAF3EE] flex items-center justify-center text-[#174D3C]">
                    <ClipboardList className="w-6 h-6" />
                  </div>
                  <h4 className="text-sm font-semibold text-slate-800">
                    No Activities Logged
                  </h4>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    No work activities scheduled for this plot on {selectedDate}. Click &ldquo;Add Activity&rdquo; to plan work.
                  </p>
                  <button
                    disabled={!currentPlot}
                    onClick={() => setIsAddModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-xs transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add First Activity
                  </button>
                </div>
              ) : (
                <div className="space-y-3 rounded-xl bg-[#f4f7f4] p-2.5 sm:p-4">
                  {activities.map((activity) => {
                    const isDone = activity.completedFlag;
                    const isNotDone =
                      !activity.completedFlag && !activity.plannedFlag;
                    const isPending =
                      activity.plannedFlag && !activity.completedFlag;

                    return (
                      <div
                        key={activity.id}
                        className={`p-4 rounded-xl border transition-all ${
                          isDone
                            ? "bg-white border-[#174D3C]/30 shadow-xs"
                            : isNotDone
                            ? "bg-white border-rose-200 shadow-xs"
                            : "bg-white border-slate-200 shadow-xs"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-800">
                                {ACTIVITY_TYPES.find((type) => type.value === activity.activityType)?.label ?? activity.activityType}
                              </span>
                              {activity.customActivity && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-purple-50 text-purple-700">
                                  {activity.customActivity}
                                </span>
                              )}
                              {activity.carriedForwardFromId && (
                                <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-blue-50 text-blue-700 flex items-center gap-1">
                                  <RotateCcw className="w-3 h-3 text-blue-600" />
                                  Carried Forward
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-semibold text-slate-900 leading-snug">
                              {activity.description ||
                                activity.customActivity ||
                                ACTIVITY_TYPES.find(
                                  (t) => t.value === activity.activityType
                                )?.label ||
                                activity.activityType}
                            </p>

                            {/* Workers Chips */}
                            {activity.assignedWorkerNames &&
                              activity.assignedWorkerNames.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs text-slate-600">
                                  <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  {activity.assignedWorkerNames.map((name, i) => (
                                    <span
                                      key={i}
                                      className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                                    >
                                      {name}
                                    </span>
                                  ))}
                                </div>
                              )}

                            {/* Reason Not Done display */}
                            {activity.reasonIfNotDone && (
                              <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-900 mt-2 flex items-start gap-1.5">
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                <div>
                                  <span className="font-bold">Reason Not Done: </span>
                                  <span>{activity.reasonIfNotDone}</span>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Status Toggle Button Group */}
                          <div className="flex flex-col sm:items-end gap-2 shrink-0">
                            <div className="inline-flex flex-wrap gap-0.5 rounded-lg border border-slate-200 bg-slate-100 p-1">
                              <button
                                id={`status-toggle-done-${activity.id}`}
                                aria-pressed={isDone}
                                onClick={() =>
                                  handleStatusToggle(activity.id, "DONE")
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1 ${
                                  isDone
                                    ? "bg-[#174D3C] text-white shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Done
                              </button>

                              <button
                                id={`status-toggle-pending-${activity.id}`}
                                aria-pressed={isPending}
                                onClick={() =>
                                  handleStatusToggle(activity.id, "PENDING")
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1 ${
                                  isPending
                                    ? "bg-amber-600 text-white shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                <Clock className="w-3.5 h-3.5" />
                                Pending
                              </button>

                              <button
                                id={`status-toggle-not-done-${activity.id}`}
                                aria-pressed={isNotDone}
                                onClick={() =>
                                  openNotDoneModal(
                                    activity.id,
                                    activity.reasonIfNotDone
                                  )
                                }
                                className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-all flex items-center gap-1 ${
                                  isNotDone
                                    ? "bg-rose-600 text-white shadow-xs"
                                    : "text-slate-600 hover:text-slate-900"
                                }`}
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                                Not Done
                              </button>
                            </div>

                            <button
                              onClick={() => handleDeleteActivity(activity.id)}
                              className="text-[11px] text-slate-400 hover:text-rose-600 flex items-center gap-1 self-end transition-colors"
                              title="Remove activity"
                            >
                              <Trash2 className="w-3 h-3" />
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </ContentCard>
          </div>
        </div>
      )}

      {/* MODAL 1: Add Activity Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#EAF3EE] text-[#174D3C] flex items-center justify-center">
                  <Plus className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900">Add Work Activity</h3>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddActivity} className="space-y-4">
              {/* Activity Type */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">Activity Type</label>
                <select
                  id="activity-type-select"
                  value={newActivityType}
                  onChange={(e) =>
                    setNewActivityType(e.target.value as ActivityType)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#174D3C]"
                >
                  {ACTIVITY_TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Custom Activity name if OTHER */}
              {newActivityType === "OTHER" && (
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">Custom Activity Name</label>
                  <input
                    id="custom-activity-input"
                    type="text"
                    placeholder="e.g. Tomato tying, Soil aeration, Honey harvest"
                    value={newCustomActivity}
                    onChange={(e) => setNewCustomActivity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#174D3C]"
                  />
                </div>
              )}

              {/* Description */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  Description / Instructions
                </label>
                <textarea
                  id="activity-desc-input"
                  rows={3}
                  placeholder="Details on acreage, rows, chemical dosage, or target plot zone..."
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#174D3C]"
                />
              </div>

              {/* Assign Workers (Employees stub relation) */}
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-slate-400" />
                  Assign Workers / Field Staff
                </label>
                <div className="p-3 rounded-lg border border-slate-200 bg-[#F8FAFC] max-h-40 overflow-y-auto space-y-1.5">
                  {employees.map((emp) => (
                    <label
                      key={emp.id}
                      className="flex items-center gap-2 text-xs font-medium text-slate-700 hover:text-[#174D3C] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        id={`worker-checkbox-${emp.id}`}
                        checked={newWorkerIds.includes(emp.id)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setNewWorkerIds([...newWorkerIds, emp.id]);
                          } else {
                            setNewWorkerIds(
                              newWorkerIds.filter((id) => id !== emp.id)
                            );
                          }
                        }}
                        className="rounded text-[#174D3C] focus:ring-[#174D3C]"
                      />
                      <span>{emp.name}</span>
                    </label>
                  ))}
                  {employees.length === 0 && (
                    <p className="text-xs text-slate-400 italic">
                      No active employees found in roster.
                    </p>
                  )}
                </div>
              </div>

              {/* Modal Actions */}
              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  id="save-activity-btn"
                  type="submit"
                  disabled={isSubmittingActivity}
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-xs transition-colors disabled:opacity-50"
                >
                  {isSubmittingActivity ? "Saving Activity..." : "Add to Daily Log"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: Required "Reason Not Done" Modal */}
      {notDoneTargetId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4">
            <div className="flex items-center gap-3 text-rose-800 pb-2 border-b border-rose-100">
              <div className="w-9 h-9 rounded-lg bg-rose-50 flex items-center justify-center text-rose-600">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Reason Required</h3>
                <p className="text-xs text-slate-500">Provide reason for not completing activity</p>
              </div>
            </div>

            {notDoneError && (
              <div className="p-3 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-semibold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{notDoneError}</span>
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700">
                Reason Not Done <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="reason-not-done-input"
                required
                rows={3}
                placeholder="e.g. Pump failure, Heavy rainfall, Fertilizer stock depleted, Worker absent..."
                value={notDoneReason}
                onChange={(e) => {
                  setNotDoneReason(e.target.value);
                  setNotDoneError("");
                }}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-[#F8FAFC] text-xs font-medium text-slate-900 focus:outline-none focus:border-[#174D3C]"
              />
              <p className="text-[11px] text-slate-400">
                This item will be recorded with this reason and can be carried forward as needed work for tomorrow.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => {
                  setNotDoneTargetId(null);
                  setNotDoneReason("");
                  setNotDoneError("");
                }}
                className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Cancel
              </button>
              <button
                id="save-reason-btn"
                type="button"
                onClick={submitNotDone}
                className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-xs transition-colors"
              >
                Confirm Not Done
              </button>
            </div>
          </div>
        </div>
      )}
    </PageContainer>
  );
}

export default function DailyLogPage() {
  return (
    <Suspense
      fallback={
        <PageContainer>
          <div className="py-20 flex items-center justify-center text-slate-500 text-xs font-semibold">
            <RefreshCw className="w-4 h-4 animate-spin mr-2 text-[#174D3C]" />
            Loading Daily Work Tracking...
          </div>
        </PageContainer>
      }
    >
      <DailyLogContent />
    </Suspense>
  );
}
