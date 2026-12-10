"use client";
import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileSpreadsheet,
  Plus,
  Trash2,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type { CropCycleItem, DailyLogItem, PlotItem } from "@/lib/db-storage";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import type { MonthlyWorkerSummary, WorkerSheet } from "@/types/api";
import {
  WageEntryItem,
  WorkerActivityLogItem,
  WorkerAttendanceItem,
  WorkerAttendanceStatus,
  WorkerItem,
} from "@/lib/db-storage";
import { PageContainer } from "@/components/ui/page-container";
import { PageHeader } from "@/components/ui/page-header";
import { ContentCard } from "@/components/ui/content-card";
import { StatCard } from "@/components/ui/stat-card";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export default function WorkersManagementPage() {
  const [mounted, setMounted] = useState(false);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => { if (active) setMounted(true); });
    return () => { active = false; };
  }, []);

  const todayStr = new Date().toISOString().split("T")[0];
  const [activeTab, setActiveTab] = useState<
    "attendance" | "activities" | "summary"
  >("attendance");

  // Date Navigation
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Month & Year for Monthly Summary
  const now = new Date();
  const [summaryYear, setSummaryYear] = useState<number>(now.getFullYear());
  const [summaryMonth, setSummaryMonth] = useState<number>(now.getMonth() + 1);

  // Core Data States
  const [workers, setWorkers] = useState<WorkerItem[]>([]);
  const [dailySheet, setDailySheet] = useState<{
    workers: (WorkerItem & {
      attendance?: WorkerAttendanceItem;
      wage?: WageEntryItem;
      activities?: WorkerActivityLogItem[];
    })[];
    summary: WorkerSheet["summary"];
  } | null>(null);

  const [activitiesList, setActivitiesList] = useState<WorkerActivityLogItem[]>([]);
  const [monthlySummary, setMonthlySummary] = useState<MonthlyWorkerSummary | null>(null);

  // External Reference Data (Plots, Crop Cycles, Daily Logs)
  const [plots, setPlots] = useState<PlotItem[]>([]);
  const [cropCycles, setCropCycles] = useState<CropCycleItem[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLogItem[]>([]);

  // Loading & Alert States
  const [, setLoading] = useState(false);
  const [actionAlert, setActionAlert] = useState<{
    type: "success" | "error" | "warning";
    text: string;
  } | null>(null);

  // Modals
  const [isActivityModalOpen, setIsActivityModalOpen] = useState(false);
  const [actWorkerId, setActWorkerId] = useState("");
  const [actPlotId, setActPlotId] = useState("");
  const [actDailyLogId, setActDailyLogId] = useState("");
  const [actCropCycleId, setActCropCycleId] = useState("");
  const [actDescription, setActDescription] = useState("");
  const [actHours, setActHours] = useState("8");

  // 1. Fetch Reference Data (Plots, Crop Cycles, Daily Logs)
  useEffect(() => {
    async function loadRefs() {
      try {
        const [plotsRes, cyclesRes, dlRes] = await Promise.all([
          fetch("/api/plots"),
          fetch("/api/crop-cycles"),
          fetch(`/api/daily-log?skipAuto=true`),
        ]);
        if (plotsRes.ok) setPlots(await plotsRes.json());
        if (cyclesRes.ok) {
          const cData = await cyclesRes.json();
          setCropCycles(cData.cycles || (Array.isArray(cData) ? cData : []));
        }
        if (dlRes.ok) setDailyLogs(await dlRes.json());
      } catch (e) {
        console.error("Failed to load reference data", e);
      }
    }
    loadRefs();
  }, []);

  // 2. Fetch Workers
  const fetchWorkers = useCallback(async () => {
    try {
      const res = await fetch("/api/workers", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setWorkers(data);
        if (data.length > 0 && !actWorkerId) {
          setActWorkerId(data[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  }, [actWorkerId]);

  // 3. Fetch Daily Attendance Sheet
  const fetchDailySheet = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch(`/api/workers/attendance?date=${selectedDate}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setDailySheet(data);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  // 4. Fetch Activities List
  const fetchActivities = useCallback(async () => {
    try {
      const res = await fetch("/api/workers/activities", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setActivitiesList(data);
      }
    } catch (e) {
      console.error(e);
    }
  }, []);

  // 6. Fetch Monthly Summary
  const fetchMonthlySummary = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/workers/summary?year=${summaryYear}&month=${summaryMonth}`,
        { cache: "no-store" }
      );
      if (res.ok) {
        const data = await res.json();
        setMonthlySummary(data);
      }
    } catch (e) {
      console.error(e);
    }
  }, [summaryYear, summaryMonth]);

  // Tab-based data trigger
  useEffect(() => {
    let dispose: void | (() => void);
    const pending = setTimeout(() => {
      dispose = (() => {
        fetchWorkers();
        if (activeTab === "attendance") {
          fetchDailySheet();
        } else if (activeTab === "activities") {
          fetchActivities();
        } else if (activeTab === "summary") {
          fetchMonthlySummary();
        }
      })();
    }, 0);
    return () => {
      clearTimeout(pending);
      if (typeof dispose === "function") dispose();
    };
  }, [activeTab, fetchWorkers, fetchDailySheet, fetchActivities, fetchMonthlySummary]);

  // Date Navigation Helpers
  const handlePrevDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() - 1);
    setSelectedDate(d.toISOString().split("T")[0]);
  };
  const handleNextDay = () => {
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + 1);
    setSelectedDate(d.toISOString().split("T")[0]);
  };

  // Mark/Update Single Worker Attendance
  const handleUpdateAttendance = async (
    workerId: string,
    status: WorkerAttendanceStatus,
    overrideHours?: number,
    cropCycleId?: string
  ) => {
    try {
      const res = await fetch("/api/workers/attendance", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workerId,
          date: selectedDate,
          status,
          hoursWorked: overrideHours,
          cropCycleId: cropCycleId !== undefined ? cropCycleId : undefined,
        }),
      });
      if (res.ok) {
        fetchDailySheet();
        setActionAlert({
          type: "success",
          text: `Attendance and wage computed for ${selectedDate}.`,
        });
      }
    } catch (e) {
      setActionAlert({ type: "error", text: getErrorMessage(e) || "Failed to update attendance." });
    }
  };

  // Bulk Mark All Present
  const handleBulkMarkPresent = async () => {
    if (!dailySheet?.workers) return;
    try {
      setLoading(true);
      await Promise.all(
        dailySheet.workers
          .filter((w) => w.active)
          .map((w) =>
            fetch("/api/workers/attendance", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workerId: w.id,
                date: selectedDate,
                status: "PRESENT",
                hoursWorked: 8,
              }),
            })
          )
      );
      fetchDailySheet();
      setActionAlert({
        type: "success",
        text: `Marked all active workers as PRESENT for ${selectedDate}!`,
      });
    } catch {
      setActionAlert({ type: "error", text: "Error updating attendance." });
    } finally {
      setLoading(false);
    }
  };

  // Bulk Mark All as Sunday Leave (0 wage, no absent)
  const handleBulkMarkSundayLeave = async () => {
    if (!dailySheet?.workers) return;
    try {
      setLoading(true);
      await Promise.all(
        dailySheet.workers
          .filter((w) => w.active)
          .map((w) =>
            fetch("/api/workers/attendance", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                workerId: w.id,
                date: selectedDate,
                status: "LEAVE",
                hoursWorked: 0,
                notes: "Sunday (Weekly Off / Leave)",
              }),
            })
          )
      );
      fetchDailySheet();
      setActionAlert({
        type: "success",
        text: `Calculated all active workers as LEAVE for Sunday ${selectedDate} (No salary, absent not marked).`,
      });
    } catch {
      setActionAlert({ type: "error", text: "Error updating attendance." });
    } finally {
      setLoading(false);
    }
  };

  // Delete Worker
  const handleDeleteWorker = async (workerId: string, workerName: string) => {
    if (!confirm(`Are you sure you want to remove worker "${workerName}" and all associated attendance/wage records?`)) {
      return;
    }
    try {
      const res = await fetch(`/api/workers/${workerId}`, { method: "DELETE" });
      if (res.ok) {
        fetchWorkers();
        fetchDailySheet();
        setActionAlert({ type: "success", text: `Worker "${workerName}" removed successfully.` });
      } else {
        const err = await res.json();
        setActionAlert({ type: "error", text: err.error || "Failed to remove worker." });
      }
    } catch (e) {
      setActionAlert({ type: "error", text: getErrorMessage(e) || "Failed to remove worker." });
    }
  };

  // Create Worker Activity Log
  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actWorkerId || !actPlotId || !actDailyLogId || !actDescription.trim()) {
      setActionAlert({
        type: "error",
        text: "Worker, Plot, Daily Log and Description are required.",
      });
      return;
    }
    try {
      const res = await fetch("/api/workers/activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workerId: actWorkerId,
          plotId: actPlotId,
          dailyLogId: actDailyLogId,
          cropCycleId: actCropCycleId || null,
          activityDescription: actDescription,
          timeSpentHours: Number(actHours) || 8,
        }),
      });
      if (res.ok) {
        setIsActivityModalOpen(false);
        setActDescription("");
        fetchActivities();
        fetchDailySheet();
        setActionAlert({ type: "success", text: "Worker activity logged successfully." });
      }
    } catch (e) {
      setActionAlert({ type: "error", text: getErrorMessage(e) || "Failed to log activity." });
    }
  };

  // Delete Worker Activity
  const handleDeleteActivity = async (actId: string) => {
    if (!confirm("Are you sure you want to delete this activity log?")) return;
    try {
      const res = await fetch(`/api/workers/activities?id=${actId}`, {
        method: "DELETE",
      });
      if (res.ok) {
        fetchActivities();
        setActionAlert({ type: "success", text: "Activity log removed." });
      }
    } catch (e) {
      setActionAlert({ type: "error", text: getErrorMessage(e) || "Failed to delete activity." });
    }
  };

  return (
    <PageContainer>
      <PageHeader
        title="Daily Attendance & Tracking"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "HR & Labor", href: "/employees" },
          { label: "Daily Attendance" },
        ]}
        actions={
          <Link
            id="employees-roster-btn"
            href="/employees"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] text-white hover:bg-[#103C30] shadow-2xs transition-colors"
          >
            <Users className="w-3.5 h-3.5" />
            <span>Employees Roster</span>
          </Link>
        }
      />

      {/* Action Notification Alert */}
      {actionAlert && (
        <div
          id="worker-feedback-alert"
          className={`p-3 rounded-xl flex items-center justify-between shadow-2xs transition-all text-xs font-medium ${
            actionAlert.type === "success"
              ? "bg-[#EAF3EE] text-[#174D3C] border border-[#C5DEC8]"
              : actionAlert.type === "warning"
              ? "bg-amber-50 text-amber-900 border border-amber-200"
              : "bg-red-50 text-red-900 border border-red-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {actionAlert.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#174D3C] shrink-0" />
            ) : actionAlert.type === "warning" ? (
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            ) : (
              <X className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{actionAlert.text}</span>
          </div>
          <button
            onClick={() => setActionAlert(null)}
            className="p-1 rounded-md hover:bg-black/5 text-[#64748B]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Tab Navigation */}
      <div className="flex items-center gap-1 bg-[#F1F5F9] p-1 rounded-lg border border-[#E2E8F0] w-full sm:w-fit">
        <button
          id="tab-attendance"
          onClick={() => setActiveTab("attendance")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
            activeTab === "attendance"
              ? "bg-white text-[#111827] shadow-2xs font-semibold"
              : "text-[#64748B] hover:text-[#111827]"
          }`}
        >
          <Calendar className="w-3.5 h-3.5" />
          <span>Daily Attendance</span>
        </button>
        <button
          id="tab-activities"
          onClick={() => setActiveTab("activities")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
            activeTab === "activities"
              ? "bg-white text-[#111827] shadow-2xs font-semibold"
              : "text-[#64748B] hover:text-[#111827]"
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>Worker Activities</span>
        </button>
        <button
          id="tab-summary"
          onClick={() => setActiveTab("summary")}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium transition-all ${
            activeTab === "summary"
              ? "bg-white text-[#111827] shadow-2xs font-semibold"
              : "text-[#64748B] hover:text-[#111827]"
          }`}
        >
          <FileSpreadsheet className="w-3.5 h-3.5" />
          <span>Monthly Summary &amp; CSV</span>
        </button>
      </div>

      {/* TAB 1: DAILY ATTENDANCE & HOURS TRACKING */}
      {activeTab === "attendance" && (
        <div className="space-y-4">
          {/* Date Selector & Action Bar */}
          <ContentCard>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  id="prev-date-btn"
                  onClick={handlePrevDay}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#64748B]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <input
                  id="attendance-date-picker"
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  suppressHydrationWarning
                  className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#111827] focus:ring-1 focus:ring-[#174D3C]"
                />
                <button
                  id="next-date-btn"
                  onClick={handleNextDay}
                  className="p-1.5 rounded-lg border border-[#E2E8F0] hover:bg-[#F8FAFC] text-[#64748B]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  id="today-btn"
                  onClick={() => setSelectedDate(todayStr)}
                  className="px-2.5 py-1 rounded-lg text-xs font-medium bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#111827]"
                >
                  Today
                </button>
                {mounted && new Date(selectedDate + "T00:00:00").getDay() === 0 && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                    <Calendar className="w-3 h-3 text-amber-700" />
                    <span>Sunday - Weekly Off (Leave)</span>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {mounted && new Date(selectedDate + "T00:00:00").getDay() === 0 && (
                  <button
                    id="bulk-mark-sunday-leave-btn"
                    onClick={handleBulkMarkSundayLeave}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-sky-700 hover:bg-sky-800 text-white shadow-2xs"
                  >
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Mark All Sunday Leave</span>
                  </button>
                )}
                <button
                  id="bulk-mark-present-btn"
                  onClick={handleBulkMarkPresent}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-2xs"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Mark All Present (8 hrs)</span>
                </button>
              </div>
            </div>
          </ContentCard>

          {/* Daily Metric Stat Pills */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Present</span>
              <span className="text-lg font-bold text-[#174D3C]">
                {dailySheet?.summary?.presentCount || 0}
              </span>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Half-Day</span>
              <span className="text-lg font-bold text-amber-700">
                {dailySheet?.summary?.halfDayCount || 0}
              </span>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Absent</span>
              <span className="text-lg font-bold text-rose-700">
                {dailySheet?.summary?.absentCount || 0}
              </span>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Leave</span>
              <span className="text-lg font-bold text-sky-700">
                {dailySheet?.summary?.leaveCount || 0}
              </span>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Hours</span>
              <span className="text-lg font-bold text-[#111827]">
                {dailySheet?.summary?.totalHoursWorked || 0} hrs
              </span>
            </div>
            <div className="bg-white rounded-xl p-3 border border-[#E2E8F0] text-center shadow-2xs">
              <span className="text-[10px] font-semibold text-[#64748B] block uppercase">Wages</span>
              <span className="text-lg font-bold text-[#174D3C] font-mono" id="daily-total-wages-badge">
                ₹{(dailySheet?.summary?.totalWagesComputed || 0).toLocaleString()}
              </span>
            </div>
          </div>

          {/* Attendance Table */}
          <ContentCard title="Muster Roll Matrix">
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-left text-xs border-collapse" id="attendance-table">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-2.5 px-4 font-medium">Worker</th>
                    <th className="py-2.5 px-4 font-medium">Daily Rate</th>
                    <th className="py-2.5 px-4 font-medium text-center">Attendance Status</th>
                    <th className="py-2.5 px-4 font-medium text-center">Hours</th>
                    <th className="py-2.5 px-4 font-medium">Crop Cycle Link</th>
                    <th className="py-2.5 px-4 font-medium text-right">Computed Wage</th>
                    <th className="py-2.5 px-4 font-medium text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[#111827]">
                  {dailySheet?.workers && dailySheet.workers.length > 0 ? (
                    dailySheet.workers.map((w) => {
                      const currentStatus = w.attendance?.status;
                      const hours = w.attendance ? w.attendance.hoursWorked : 0;
                      const wage = w.wage ? w.wage.computedAmount : 0;
                      const cycleId = w.wage?.cropCycleId || "";

                      return (
                        <tr
                          key={w.id}
                          className="hover:bg-[#F8FAFC] transition-colors"
                          id={`worker-row-${w.id}`}
                        >
                          <td className="py-2.5 px-4">
                            <div className="font-semibold text-[#111827] text-xs">{w.name}</div>
                            <div className="text-[10px] text-[#64748B]">{w.role || "Worker"}</div>
                          </td>
                          <td className="py-2.5 px-4 font-mono text-[#111827] text-xs">
                            ₹{w.dailyWageRate.toLocaleString()}/day
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <div className="inline-flex items-center gap-1 bg-[#F1F5F9] p-0.5 rounded-lg border border-[#E2E8F0]">
                              <button
                                id={`btn-present-${w.id}`}
                                onClick={() => handleUpdateAttendance(w.id, "PRESENT", 8, cycleId)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all ${
                                  currentStatus === "PRESENT"
                                    ? "bg-[#174D3C] text-white shadow-2xs font-semibold"
                                    : "text-[#64748B] hover:text-[#111827]"
                                }`}
                              >
                                Present
                              </button>
                              <button
                                id={`btn-halfday-${w.id}`}
                                onClick={() => handleUpdateAttendance(w.id, "HALF_DAY", 4, cycleId)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all ${
                                  currentStatus === "HALF_DAY"
                                    ? "bg-amber-600 text-white shadow-2xs font-semibold"
                                    : "text-[#64748B] hover:text-[#111827]"
                                }`}
                              >
                                Half-Day
                              </button>
                              <button
                                id={`btn-absent-${w.id}`}
                                onClick={() => handleUpdateAttendance(w.id, "ABSENT", 0, cycleId)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all ${
                                  currentStatus === "ABSENT"
                                    ? "bg-rose-600 text-white shadow-2xs font-semibold"
                                    : "text-[#64748B] hover:text-[#111827]"
                                }`}
                              >
                                Absent
                              </button>
                              <button
                                id={`btn-leave-${w.id}`}
                                onClick={() => handleUpdateAttendance(w.id, "LEAVE", 0, cycleId)}
                                className={`px-2 py-0.5 rounded-md text-[11px] font-medium transition-all ${
                                  currentStatus === "LEAVE"
                                    ? "bg-sky-600 text-white shadow-2xs font-semibold"
                                    : "text-[#64748B] hover:text-[#111827]"
                                }`}
                              >
                                Leave
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <input
                              type="number"
                              step="0.5"
                              min="0"
                              max="24"
                              value={w.attendance ? w.attendance.hoursWorked : ""}
                              placeholder="0"
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                if (currentStatus) {
                                  handleUpdateAttendance(w.id, currentStatus, val, cycleId);
                                }
                              }}
                              className="w-14 px-1.5 py-1 rounded-md border border-[#E2E8F0] text-center font-semibold text-[#111827] text-xs"
                            />
                          </td>
                          <td className="py-2.5 px-4">
                            <select
                              value={cycleId}
                              onChange={(e) => {
                                const newCycle = e.target.value;
                                if (currentStatus) {
                                  handleUpdateAttendance(w.id, currentStatus, hours, newCycle);
                                }
                              }}
                              className="px-2 py-1 rounded-lg border border-[#E2E8F0] text-xs font-medium text-[#111827] bg-[#F8FAFC] w-44"
                            >
                              <option value="">-- No cycle sync --</option>
                              {cropCycles.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.cropName} ({c.plotName || "Plot"})
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2.5 px-4 text-right">
                            <span
                              className="text-xs font-bold text-[#174D3C] font-mono"
                              id={`worker-wage-${w.id}`}
                            >
                              ₹{wage.toLocaleString()}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-center">
                            <button
                              id={`delete-worker-${w.id}`}
                              onClick={() => handleDeleteWorker(w.id, w.name)}
                              title={`Delete worker ${w.name}`}
                              className="p-1 rounded-md text-[#94A3B8] hover:text-red-700 hover:bg-red-50 transition-colors inline-flex items-center justify-center"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-[#64748B]">
                        No active employees found. Please register employees in the{" "}
                        <Link href="/employees" className="underline font-semibold text-[#174D3C]">
                          Employees Roster
                        </Link>
                        .
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ContentCard>
        </div>
      )}

      {/* TAB 2: WORKER ACTIVITIES BREAKDOWN */}
      {activeTab === "activities" && (
        <div className="space-y-4">
          <ContentCard
            title="Granular Field Activities"
            badge={`${activitiesList.length} logs`}
            actions={
              <button
                id="log-activity-btn"
                onClick={() => setIsActivityModalOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Log Worker Activity</span>
              </button>
            }
          >
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-left text-xs border-collapse" id="activities-table">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-2.5 px-4 font-medium">Worker</th>
                    <th className="py-2.5 px-4 font-medium">Plot</th>
                    <th className="py-2.5 px-4 font-medium">Crop Cycle</th>
                    <th className="py-2.5 px-4 font-medium">Activity Description</th>
                    <th className="py-2.5 px-4 font-medium text-center">Time Spent</th>
                    <th className="py-2.5 px-4 font-medium text-center">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[#111827]">
                  {activitiesList.length > 0 ? (
                    activitiesList.map((act) => (
                      <tr key={act.id} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-4 font-semibold text-[#111827] text-xs">{act.workerName}</td>
                        <td className="py-2.5 px-4 text-[#475569]">{act.plotName}</td>
                        <td className="py-2.5 px-4 text-[#174D3C] font-medium">
                          {act.cropName || "—"}
                        </td>
                        <td className="py-2.5 px-4 text-[#111827]">
                          {act.activityDescription}
                        </td>
                        <td className="py-2.5 px-4 text-center font-medium font-mono text-[#111827]">
                          {act.timeSpentHours} hrs
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <button
                            onClick={() => handleDeleteActivity(act.id)}
                            className="p-1 rounded-md text-[#94A3B8] hover:text-red-700 hover:bg-red-50 transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-[#64748B]">
                        No worker activity logs recorded yet. Click &ldquo;Log Worker Activity&rdquo;.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ContentCard>
        </div>
      )}

      {/* TAB 3: MONTHLY SUMMARY & CSV EXPORT */}
      {activeTab === "summary" && (
        <div className="space-y-4">
          <ContentCard>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <select
                  id="summary-month-select"
                  value={summaryMonth}
                  onChange={(e) => setSummaryMonth(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#111827] bg-[#F8FAFC]"
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={m}>
                      {MONTH_NAMES[m - 1]}
                    </option>
                  ))}
                </select>
                <select
                  id="summary-year-select"
                  value={summaryYear}
                  onChange={(e) => setSummaryYear(Number(e.target.value))}
                  className="px-2.5 py-1 rounded-lg border border-[#E2E8F0] text-xs font-semibold text-[#111827] bg-[#F8FAFC]"
                >
                  <option value={2026}>2026</option>
                  <option value={2025}>2025</option>
                </select>
              </div>

              <a
                id="export-csv-btn"
                href={`/api/workers/summary?year=${summaryYear}&month=${summaryMonth}&format=csv`}
                download
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#111827] hover:bg-black text-white shadow-2xs transition-colors"
              >
                <Download className="w-3.5 h-3.5 text-emerald-400" />
                <span>Export Monthly Summary CSV</span>
              </a>
            </div>
          </ContentCard>

          {/* Monthly Rollup KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard
              variant="cyan"
              title="Total Labor Hours"
              value={`${monthlySummary?.estateTotals?.totalHours || 0} hrs`}
              subtitle={`For ${monthlySummary?.monthName || "Selected Month"} ${summaryYear}`}
            />
            <StatCard
              variant="violet"
              title="Total Wages Earned"
              value={`₹${(monthlySummary?.estateTotals?.totalWagesEarned || 0).toLocaleString()}`}
              subtitle="All workers cumulative"
            />
            <StatCard
              variant="emerald"
              title="Total Wages Paid"
              value={`₹${(monthlySummary?.estateTotals?.totalWagesPaid || 0).toLocaleString()}`}
              subtitle="Cash/Bank settlements"
            />
            <StatCard
              variant="amber"
              title="Net Balance Due"
              value={`₹${(monthlySummary?.estateTotals?.totalBalanceDue || 0).toLocaleString()}`}
              isPositive={(monthlySummary?.estateTotals?.totalBalanceDue || 0) === 0}
              change={(monthlySummary?.estateTotals?.totalBalanceDue || 0) === 0 ? "SETTLED" : "DUE"}
            />
          </div>

          {/* Summary Table */}
          <ContentCard title="Monthly Attendance & Payroll Ledger">
            <div className="overflow-x-auto -mx-6">
              <table className="w-full text-left text-xs border-collapse" id="monthly-summary-table">
                <thead>
                  <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold text-[#64748B] uppercase tracking-wider">
                    <th className="py-2.5 px-4 font-medium">Worker</th>
                    <th className="py-2.5 px-4 font-medium text-right">Daily Rate</th>
                    <th className="py-2.5 px-4 font-medium text-center">Days</th>
                    <th className="py-2.5 px-4 font-medium text-center">Present</th>
                    <th className="py-2.5 px-4 font-medium text-center">Half-Day</th>
                    <th className="py-2.5 px-4 font-medium text-center">Att. %</th>
                    <th className="py-2.5 px-4 font-medium text-center">Hours</th>
                    <th className="py-2.5 px-4 font-medium text-right">Earned (₹)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Paid (₹)</th>
                    <th className="py-2.5 px-4 font-medium text-right">Balance Due (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] text-[#111827]">
                  {monthlySummary?.summaries && monthlySummary.summaries.length > 0 ? (
                    monthlySummary.summaries.map((s) => (
                      <tr key={s.workerId} className="hover:bg-[#F8FAFC] transition-colors">
                        <td className="py-2.5 px-4">
                          <div className="font-semibold text-[#111827] text-xs">{s.workerName}</div>
                          <div className="text-[10px] text-[#64748B]">{s.role}</div>
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-[#111827]">
                          ₹{s.dailyWageRate.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-center font-mono">{s.totalDaysRecorded}</td>
                        <td className="py-2.5 px-4 text-center font-semibold text-[#174D3C]">
                          {s.presentDays}
                        </td>
                        <td className="py-2.5 px-4 text-center font-semibold text-amber-700">
                          {s.halfDays}
                        </td>
                        <td className="py-2.5 px-4 text-center font-medium font-mono">
                          {s.attendancePercent}%
                        </td>
                        <td className="py-2.5 px-4 text-center font-medium font-mono">
                          {s.totalHoursWorked} hrs
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-[#111827]">
                          ₹{s.totalWagesEarned.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-medium text-[#174D3C]">
                          ₹{s.totalWagesPaid.toLocaleString()}
                        </td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-rose-700">
                          ₹{s.balanceDue.toLocaleString()}
                        </td>
                      </tr>
                    ))
                  ) : (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-[#64748B]">
                        No monthly records found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </ContentCard>
        </div>
      )}

      {/* LOG WORKER ACTIVITY MODAL */}
      {isActivityModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-2xs p-4 animate-in fade-in">
          <div className="bg-white rounded-xl max-w-md w-full p-5 shadow-xl border border-[#E2E8F0] space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#E2E8F0]">
              <h3 className="text-sm font-semibold text-[#111827]">Log Worker Field Activity</h3>
              <button
                onClick={() => setIsActivityModalOpen(false)}
                className="p-1 rounded-md text-[#64748B] hover:text-[#111827]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateActivity} className="space-y-3 text-xs">
              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Worker *</label>
                <select
                  id="act-worker-select"
                  value={actWorkerId}
                  onChange={(e) => setActWorkerId(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.role || "Worker"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Plot *</label>
                <select
                  id="act-plot-select"
                  value={actPlotId}
                  onChange={(e) => setActPlotId(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                >
                  <option value="">-- Choose Plot --</option>
                  {plots.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Daily Log Link *</label>
                <select
                  id="act-daily-log-select"
                  value={actDailyLogId}
                  onChange={(e) => setActDailyLogId(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                >
                  <option value="">-- Choose Daily Log --</option>
                  {dailyLogs.map((dl) => (
                    <option key={dl.id} value={dl.id}>
                      Log: {dl.date} ({dl.plotName || "Plot"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Crop Cycle (Optional)</label>
                <select
                  id="act-cycle-select"
                  value={actCropCycleId}
                  onChange={(e) => setActCropCycleId(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                >
                  <option value="">-- No crop cycle link --</option>
                  {cropCycles.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.cropName} ({c.plotName || "Plot"})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Activity Description *</label>
                <input
                  id="act-desc-input"
                  type="text"
                  required
                  placeholder="e.g. Trellising vines, spraying neem oil..."
                  value={actDescription}
                  onChange={(e) => setActDescription(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                />
              </div>

              <div>
                <label className="block text-[#111827] font-medium text-xs mb-1">Time Spent (Hours) *</label>
                <input
                  id="act-hours-input"
                  type="number"
                  step="0.5"
                  required
                  value={actHours}
                  onChange={(e) => setActHours(e.target.value)}
                  className="w-full p-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] text-xs font-medium text-[#111827]"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setIsActivityModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-lg text-xs font-medium text-[#64748B] hover:bg-[#F1F5F9]"
                >
                  Cancel
                </button>
                <button
                  id="save-activity-btn"
                  type="submit"
                  className="px-4 py-1.5 rounded-lg text-xs font-semibold bg-[#174D3C] hover:bg-[#103C30] text-white shadow-2xs"
                >
                  Save Activity Log
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
