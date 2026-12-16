"use client";

import { ContentCard } from "@/components/ui/content-card";
import { errorMessage as getErrorMessage } from "@/lib/errors";
import {
  AlertTriangle,
  CheckCircle,
  Download,
  FileJson,
  History,
  Lock,
  RefreshCw,
  ShieldAlert,
  Upload,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

type RestoreMode = "MERGE" | "UPDATE_MERGE" | "FULL_RESTORE";

interface BackupAnalysis {
  valid: boolean;
  metadata: {
    backupId: string;
    applicationId: string;
    estateId: string;
    formatVersion: string;
    schemaVersion: number;
    applicationVersion: string;
    createdAt: string;
    checksumValid: boolean;
    totalRecords: number;
    recordCounts: Record<string, number>;
  };
  issues: { severity: "error" | "warning"; collection: string; message: string }[];
  impacts: Record<
    RestoreMode,
    {
      mode: RestoreMode;
      toInsert: number;
      toUpdate: number;
      skippedExisting: number;
      preservedExisting: number;
      toReplace: number;
    }
  >;
}

interface BackupAuditEntry {
  id: string;
  operationType: string;
  actor: string;
  occurredAt: string;
  fileSizeBytes: number;
  recordCounts: Record<string, number>;
  restorationMode: string | null;
  status: "SUCCESS" | "FAILED";
  errorSummary: string | null;
}

const KEY_COLLECTIONS: [string, string][] = [
  ["plots", "Plots"],
  ["crops", "Crops"],
  ["plotCrops", "Plot-Crops"],
  ["employees", "Employees"],
  ["workers", "Workers"],
  ["dailyLogs", "Daily Logs"],
  ["generalPurchaseLogs", "Purchases"],
  ["salesLogs", "Sales"],
  ["generalExpenses", "Expenses"],
  ["godownItems", "Godown Items"],
];

function formatBytes(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function BackupRestorePanel() {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);
  const [validating, setValidating] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [createdBackup, setCreatedBackup] = useState<{
    filename: string;
    sizeBytes: number;
    backupId: string;
    totalRecords: number;
    createdAt: string;
    payload: unknown;
  } | null>(null);

  const [uploadedBackup, setUploadedBackup] = useState<unknown>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string>("");
  const [analysis, setAnalysis] = useState<BackupAnalysis | null>(null);
  const [selectedMode, setSelectedMode] = useState<RestoreMode>("MERGE");
  const [showConfirmModal, setShowConfirmModal] = useState(false);
  const [adminPassword, setAdminPassword] = useState("");
  const [confirmFullChecked, setConfirmFullChecked] = useState(false);

  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [restoreSummary, setRestoreSummary] = useState<{
    backupId: string;
    mode: RestoreMode;
    toInsert: number;
    toUpdate: number;
    skippedExisting: number;
    toReplace: number;
  } | null>(null);

  const [history, setHistory] = useState<BackupAuditEntry[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const res = await fetch("/api/settings/backup/history", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setHistory(Array.isArray(data.history) ? data.history : []);
      }
    } catch {
      // Ignore transient history fetch errors
    } finally {
      setLoadingHistory(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/settings/backup/history", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data && Array.isArray(data.history)) {
          setHistory(data.history);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCreateBackup = async () => {
    setCreating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/settings/backup/export", { method: "POST" });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.backup) {
        throw new Error(data?.error || "Failed to create JSON backup.");
      }
      setCreatedBackup({
        filename: data.filename,
        sizeBytes: data.sizeBytes,
        backupId: data.backup.backupId,
        totalRecords: data.backup.recordCounts?.totalRecords ?? 0,
        createdAt: data.backup.createdAt,
        payload: data.backup,
      });
      setStatusMessage(`Backup ${data.backup.backupId} created (${data.backup.recordCounts?.totalRecords ?? 0} records).`);
      loadHistory();
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (createdBackup?.payload) {
      const blob = new Blob([JSON.stringify(createdBackup.payload, null, 2)], {
        type: "application/json;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = createdBackup.filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return;
    }
    setCreating(true);
    setErrorMessage(null);
    try {
      const res = await fetch("/api/settings/backup/export?download=1");
      if (!res.ok) throw new Error("Failed to download JSON backup.");
      const disposition = res.headers.get("content-disposition") || "";
      const match = disposition.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || "dev-estates-backup.json";
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      loadHistory();
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
    } finally {
      setCreating(false);
    }
  };

  const handleFileSelected = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setValidating(true);
    setErrorMessage(null);
    setStatusMessage(null);
    setRestoreSummary(null);
    setAnalysis(null);
    setUploadedBackup(null);
    setUploadedFileName(file.name);

    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await fetch("/api/settings/backup/validate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: text,
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.analysis) {
        throw new Error(data?.error || "Backup validation failed.");
      }
      setUploadedBackup(parsed);
      setAnalysis(data.analysis);
      if (data.analysis.valid) {
        setStatusMessage(`Validated ${file.name} (${data.analysis.metadata.totalRecords} records).`);
      } else {
        setErrorMessage("Backup file failed validation checks. Review the issues below before restoring.");
      }
    } catch (err) {
      setErrorMessage(err instanceof SyntaxError ? "The selected file is not valid JSON." : getErrorMessage(err));
    } finally {
      setValidating(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleExecuteRestore = async () => {
    if (!uploadedBackup || !analysis?.valid) return;
    setRestoring(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/settings/backup/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: selectedMode,
          backup: uploadedBackup,
          password: selectedMode === "FULL_RESTORE" ? adminPassword : undefined,
          confirmFullRestore: selectedMode === "FULL_RESTORE" ? confirmFullChecked : undefined,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) {
        throw new Error(data?.error || "Restoration failed. Existing database state was preserved.");
      }
      setShowConfirmModal(false);
      setAdminPassword("");
      setConfirmFullChecked(false);
      setRestoreSummary({
        backupId: data.backupId,
        mode: data.mode,
        toInsert: data.impact?.toInsert ?? 0,
        toUpdate: data.impact?.toUpdate ?? 0,
        skippedExisting: data.impact?.skippedExisting ?? 0,
        toReplace: data.impact?.toReplace ?? 0,
      });
      setStatusMessage("Restoration completed atomically. A pre-restoration recovery snapshot was saved.");
      loadHistory();
    } catch (err) {
      setErrorMessage(getErrorMessage(err));
      loadHistory();
    } finally {
      setRestoring(false);
    }
  };

  const currentImpact = analysis?.impacts?.[selectedMode];

  return (
    <div className="space-y-6">
      <ContentCard title="JSON Data Backup & Restoration">
        <div className="space-y-5">
          {/* Privacy Warning */}
          <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/70 flex items-start gap-2.5">
            <ShieldAlert className="w-4 h-4 text-amber-700 mt-0.5 shrink-0" />
            <p className="text-xs text-amber-950 leading-relaxed">
              <strong>Confidential Business Data:</strong> JSON backups include plot, crop, financial, and employee records (excluding passwords, tokens, and server secrets). Store downloaded files securely and never share them publicly.
            </p>
          </div>

          {/* Export / Upload Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-3">
              <div className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <FileJson className="w-4 h-4 text-[#174D3C]" />
                  Export JSON Backup
                </h3>
                <p className="text-xs text-slate-500">
                  Create a checksum-verified snapshot of all Dev Estates business records.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleCreateBackup}
                  disabled={creating || restoring}
                  className="px-3.5 py-2 bg-[#174D3C] hover:bg-[#103C30] disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <FileJson className="w-3.5 h-3.5" />
                  <span>{creating ? "Creating Backup..." : "Create Backup"}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadBackup}
                  disabled={creating || restoring}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-[#174D3C]" />
                  <span>Download JSON Backup</span>
                </button>
              </div>
              {createdBackup && (
                <div className="text-[11px] text-slate-600 bg-white border border-slate-200/80 rounded-lg p-2.5 space-y-0.5">
                  <div><strong>File:</strong> <span className="font-mono">{createdBackup.filename}</span></div>
                  <div><strong>Records:</strong> {createdBackup.totalRecords} ({formatBytes(createdBackup.sizeBytes)})</div>
                </div>
              )}
            </div>

            <div className="p-4 rounded-xl border border-slate-200/90 bg-slate-50/50 space-y-3">
              <div className="space-y-1">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                  <Upload className="w-4 h-4 text-[#174D3C]" />
                  Upload & Validate Backup
                </h3>
                <p className="text-xs text-slate-500">
                  Upload a Dev Estates JSON backup to inspect metadata, relationships, and restoration impact.
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileSelected}
                className="hidden"
                aria-label="Upload JSON backup file"
              />
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={validating || restoring}
                  className="px-3.5 py-2 bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5 text-[#174D3C]" />
                  <span>{validating ? "Validating..." : "Upload Backup"}</span>
                </button>
                {uploadedFileName && (
                  <span className="text-xs text-slate-600 font-mono truncate max-w-[220px]">
                    {uploadedFileName}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Feedback Banners */}
          {statusMessage && (
            <div role="status" className="p-3.5 rounded-xl bg-[#EAF3EE] border border-[#16805D]/25 flex items-start gap-2.5">
              <CheckCircle className="w-4 h-4 text-[#16805D] mt-0.5 shrink-0" />
              <p className="text-xs text-slate-800 font-medium">{statusMessage}</p>
            </div>
          )}

          {errorMessage && (
            <div role="alert" className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-[#DC3545] mt-0.5 shrink-0" />
              <p className="text-xs text-rose-800 font-medium">{errorMessage}</p>
            </div>
          )}

          {/* Validation & Metadata Preview */}
          {analysis && (
            <div className="border border-slate-200 rounded-xl p-4 space-y-4 bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                    Backup Metadata & Validation Preview
                  </h4>
                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                    ID: {analysis.metadata.backupId} • App: {analysis.metadata.applicationId} • Estate: {analysis.metadata.estateId}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold uppercase ${
                    analysis.valid ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
                  }`}
                >
                  {analysis.valid ? "Valid & Checksum Verified" : "Validation Failed"}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                {KEY_COLLECTIONS.map(([key, label]) => (
                  <div key={key} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200/70">
                    <div className="text-[10px] uppercase tracking-wider text-slate-500 font-semibold">{label}</div>
                    <div className="text-sm font-bold text-slate-900">{analysis.metadata.recordCounts[key] ?? 0}</div>
                  </div>
                ))}
              </div>

              {analysis.issues.length > 0 && (
                <div className="space-y-1.5 bg-rose-50/70 border border-rose-200 rounded-lg p-3">
                  <div className="text-xs font-bold text-rose-900">Validation Issues ({analysis.issues.length})</div>
                  <ul className="list-disc pl-4 space-y-1 text-xs text-rose-800">
                    {analysis.issues.slice(0, 10).map((issue, i) => (
                      <li key={i}>
                        <span className="font-mono font-semibold">[{issue.collection}]</span> {issue.message}
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {/* Restoration Mode Selection & Impact */}
              {analysis.valid && currentImpact && (
                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                    Select Restoration Mode
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {(
                      [
                        ["MERGE", "Merge Data", "Insert missing records only; keep existing records untouched."],
                        ["UPDATE_MERGE", "Update & Merge", "Update matching IDs and insert missing records; preserve others."],
                        ["FULL_RESTORE", "Full Restore", "Replace all business records (preserves Admin & user accounts)."],
                      ] as const
                    ).map(([mode, title, desc]) => (
                      <label
                        key={mode}
                        className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                          selectedMode === mode
                            ? "border-[#174D3C] bg-[#EAF3EE]/60"
                            : "border-slate-200 bg-slate-50/50 hover:bg-slate-50"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <input
                            type="radio"
                            name="restoreMode"
                            value={mode}
                            checked={selectedMode === mode}
                            onChange={() => setSelectedMode(mode)}
                            className="accent-[#174D3C]"
                          />
                          <span className="text-xs font-bold text-slate-900">{title}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">{desc}</p>
                      </label>
                    ))}
                  </div>

                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 flex flex-wrap gap-4">
                    <span><strong>To Insert:</strong> {currentImpact.toInsert}</span>
                    <span><strong>To Update:</strong> {currentImpact.toUpdate}</span>
                    <span><strong>Skipped (Existing):</strong> {currentImpact.skippedExisting}</span>
                    <span><strong>Preserved:</strong> {currentImpact.preservedExisting}</span>
                    {selectedMode === "FULL_RESTORE" && (
                      <span className="text-rose-700"><strong>Existing Replaced:</strong> {currentImpact.toReplace}</span>
                    )}
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        setAdminPassword("");
                        setConfirmFullChecked(false);
                        setShowConfirmModal(true);
                      }}
                      disabled={restoring}
                      className={`px-4 py-2 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        selectedMode === "FULL_RESTORE"
                          ? "bg-[#DC3545] hover:bg-[#b91c1c]"
                          : "bg-[#174D3C] hover:bg-[#103C30]"
                      }`}
                    >
                      {restoring ? "Restoring..." : "Review & Apply Restoration"}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Restoration Summary */}
          {restoreSummary && (
            <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-1.5">
              <div className="text-xs font-bold text-emerald-950 uppercase tracking-wider">
                Restoration Result Summary
              </div>
              <p className="text-xs text-emerald-900">
                Mode: <strong>{restoreSummary.mode}</strong> • Backup: <span className="font-mono">{restoreSummary.backupId}</span> • Inserted: <strong>{restoreSummary.toInsert}</strong> • Updated: <strong>{restoreSummary.toUpdate}</strong> • Skipped: <strong>{restoreSummary.skippedExisting}</strong>
              </p>
            </div>
          )}
        </div>
      </ContentCard>

      {/* Audit History */}
      <ContentCard title="Backup & Restoration History">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <p className="text-xs text-slate-500 flex items-center gap-1.5">
              <History className="w-3.5 h-3.5 text-[#174D3C]" />
              Audit log is preserved independently of business-data restorations.
            </p>
            <button
              type="button"
              onClick={loadHistory}
              disabled={loadingHistory}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3 h-3 ${loadingHistory ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2.5">Date & Time</th>
                  <th className="px-3 py-2.5">Operation</th>
                  <th className="px-3 py-2.5">Admin</th>
                  <th className="px-3 py-2.5">Size</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                      No backup or restoration operations recorded yet.
                    </td>
                  </tr>
                ) : (
                  history.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/50">
                      <td className="px-3 py-2 font-mono text-[11px] text-slate-600 whitespace-nowrap">
                        {new Date(row.occurredAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2 font-semibold text-slate-800">{row.operationType}</td>
                      <td className="px-3 py-2 text-slate-700">{row.actor}</td>
                      <td className="px-3 py-2 text-slate-600">{formatBytes(row.fileSizeBytes)}</td>
                      <td className="px-3 py-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            row.status === "SUCCESS" ? "bg-emerald-100 text-emerald-900" : "bg-rose-100 text-rose-900"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-slate-500 max-w-xs truncate">
                        {row.errorSummary || (row.restorationMode ? `Mode: ${row.restorationMode}` : `Records: ${row.recordCounts?.totalRecords ?? 0}`)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </ContentCard>

      {/* Confirmation Modal */}
      {showConfirmModal && currentImpact && (
        <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl border border-slate-200 shadow-xl max-w-md w-full overflow-hidden">
            <div className="p-6 space-y-4">
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#174D3C]" />
                  Confirm {selectedMode.replace("_", " ")}
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  A recovery snapshot will be saved automatically before applying changes. Administrator and user accounts will be preserved.
                </p>
              </div>

              {selectedMode === "FULL_RESTORE" && (
                <div className="space-y-3 p-3 rounded-lg bg-rose-50 border border-rose-200">
                  <label className="flex items-start gap-2 text-xs text-rose-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmFullChecked}
                      onChange={(e) => setConfirmFullChecked(e.target.checked)}
                      className="mt-0.5 accent-[#DC3545]"
                    />
                    <span>I understand Full Restore replaces all existing business records ({currentImpact.toReplace} records).</span>
                  </label>
                  <div className="space-y-1">
                    <label htmlFor="restore-admin-password" className="block text-[11px] font-semibold text-rose-950">
                      Re-enter Administrator Password
                    </label>
                    <input
                      id="restore-admin-password"
                      type="password"
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full px-3 py-1.5 text-xs bg-white border border-rose-300 rounded-lg focus:outline-none focus:border-[#174D3C]"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="px-6 py-3.5 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={restoring}
                onClick={() => setShowConfirmModal(false)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  restoring ||
                  (selectedMode === "FULL_RESTORE" && (!confirmFullChecked || !adminPassword))
                }
                onClick={handleExecuteRestore}
                className="px-3.5 py-1.5 bg-[#174D3C] hover:bg-[#103C30] disabled:opacity-50 text-white text-xs font-semibold rounded-lg cursor-pointer"
              >
                {restoring ? "Restoring..." : "Confirm Restore"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
