"use client";

import React, { useCallback, useEffect, useState } from "react";
import { PageHeader } from "@/components/ui/page-header";
import { PageContainer } from "@/components/ui/page-container";
import { ContentCard } from "@/components/ui/content-card";
import { RoleBadge, type RoleType } from "@/components/ui/role-badge";
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface RoleDef {
  id: string;
  name: string;
  canManagePlots: boolean;
  canManageCrops: boolean;
  canLogFertilizer: boolean;
  canLogDiesel: boolean;
  canLogMachinery: boolean;
  canLogLabor: boolean;
  canLogProduction: boolean;
  canLogSales: boolean;
  canViewReports: boolean;
  canManageUsers: boolean;
}

interface UserAccountView {
  id: string;
  username: string;
  fullName: string;
  role: RoleType;
  active: boolean;
  isSystemAdmin: boolean;
  createdAt: string;
  createdBy?: string;
}

interface CurrentUserView {
  username: string;
  role: RoleType;
  isSystemAdmin: boolean;
}

const initialRoles: RoleDef[] = [
  {
    id: "r1",
    name: "Admin / Estate Owner",
    canManagePlots: true,
    canManageCrops: true,
    canLogFertilizer: true,
    canLogDiesel: true,
    canLogMachinery: true,
    canLogLabor: true,
    canLogProduction: true,
    canLogSales: true,
    canViewReports: true,
    canManageUsers: true,
  },
  {
    id: "r2",
    name: "Manager",
    canManagePlots: true,
    canManageCrops: true,
    canLogFertilizer: true,
    canLogDiesel: true,
    canLogMachinery: true,
    canLogLabor: true,
    canLogProduction: true,
    canLogSales: true,
    canViewReports: true,
    canManageUsers: false,
  },
  {
    id: "r3",
    name: "Field Staff",
    canManagePlots: false,
    canManageCrops: false,
    canLogFertilizer: true,
    canLogDiesel: true,
    canLogMachinery: true,
    canLogLabor: true,
    canLogProduction: true,
    canLogSales: false,
    canViewReports: false,
    canManageUsers: false,
  },
];

export default function UsersPage() {
  const roles = initialRoles;

  const [currentUser, setCurrentUser] = useState<CurrentUserView | null>(null);
  const [canManageAccounts, setCanManageAccounts] = useState(false);
  const [accounts, setAccounts] = useState<UserAccountView[]>([]);
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<RoleType>("FIELD_STAFF");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchUsers = useCallback(async () => {
    try {
      const res = await fetch("/api/users");
      if (!res.ok) {
        setCanManageAccounts(false);
        return;
      }
      const data = await res.json();
      setCurrentUser(data.currentUser || null);
      setCanManageAccounts(Boolean(data.canManageAccounts));
      setAccounts(Array.isArray(data.accounts) ? data.accounts : []);
    } catch {
      setCanManageAccounts(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const resetForm = () => {
    setUsername("");
    setFullName("");
    setPassword("");
    setShowPassword(false);
    setRole("FIELD_STAFF");
    setFormError("");
  };

  const handleOpenAddModal = () => {
    resetForm();
    setIsModalOpen(true);
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    setFeedback(null);

    if (!username.trim()) {
      setFormError("Username is required.");
      return;
    }
    if (password.length < 6) {
      setFormError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          username: username.trim(),
          fullName: fullName.trim() || undefined,
          password,
          role,
        }),
      });
      const result = await res.json();
      if (!res.ok) {
        setFormError(result.error || "Unable to create account.");
        return;
      }

      setIsModalOpen(false);
      resetForm();
      setFeedback({
        type: "success",
        text: `Account "${result.account.username}" created successfully.`,
      });
      await fetchUsers();
    } catch {
      setFormError("Network error while creating account.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleStatus = async (account: UserAccountView) => {
    setFeedback(null);
    try {
      const res = await fetch("/api/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: account.id, active: !account.active }),
      });
      const result = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "Unable to update account status." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Account "${account.username}" is now ${!account.active ? "active" : "disabled"}.`,
      });
      await fetchUsers();
    } catch {
      setFeedback({ type: "error", text: "Unable to update account status." });
    }
  };

  const handleDeleteAccount = async (account: UserAccountView) => {
    setFeedback(null);
    try {
      const res = await fetch(`/api/users?id=${encodeURIComponent(account.id)}`, {
        method: "DELETE",
      });
      const result = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: result.error || "Unable to delete account." });
        return;
      }
      setFeedback({
        type: "success",
        text: `Account "${account.username}" has been removed.`,
      });
      await fetchUsers();
    } catch {
      setFeedback({ type: "error", text: "Unable to delete account." });
    }
  };

  return (
    <PageContainer>
      {/* Standardized Page Header */}
      <PageHeader
        title="Users & Roles"
        breadcrumbs={[
          { label: "Dashboard", href: "/" },
          { label: "Users & Roles" },
        ]}
        actions={
          currentUser ? (
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs shadow-2xs">
              <span className="text-slate-500">Signed in as</span>
              <span className="font-semibold text-slate-900">{currentUser.username}</span>
              <RoleBadge role={currentUser.role} />
            </div>
          ) : undefined
        }
      />

      {feedback && (
        <div
          role={feedback.type === "error" ? "alert" : "status"}
          className={`p-3 rounded-xl border text-xs font-semibold flex items-center justify-between gap-2 ${
            feedback.type === "success"
              ? "bg-[#EAF3EE] text-[#174D3C] border-[#16805D]/25"
              : "bg-rose-50 text-[#DC3545] border-rose-200"
          }`}
        >
          <div className="flex items-center gap-2">
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-[#16805D] shrink-0" />
            ) : (
              <ShieldAlert className="w-4 h-4 text-[#DC3545] shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-0.5 rounded hover:bg-black/5"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* User Accounts Management Card */}
      <ContentCard
        title="User Accounts"
        badge={
          canManageAccounts ? (
            <span className="px-2 py-0.5 rounded-full bg-[#EAF3EE] text-[#174D3C] text-[11px] font-semibold border border-[#16805D]/20">
              {accounts.length} {accounts.length === 1 ? "Account" : "Accounts"}
            </span>
          ) : undefined
        }
        actions={
          canManageAccounts ? (
            <button
              type="button"
              id="add-account-btn"
              onClick={handleOpenAddModal}
              className="px-3.5 py-2 bg-[#174D3C] hover:bg-[#103C30] text-white font-semibold text-xs rounded-lg shadow-2xs transition-colors flex items-center gap-1.5"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Add Account</span>
            </button>
          ) : undefined
        }
      >
        {loading ? (
          <div className="py-8 text-center text-xs text-slate-500">Loading user accounts...</div>
        ) : !canManageAccounts ? (
          <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200/90 text-xs text-amber-900 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              Only an administrator account can view, add, or manage user accounts.
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 -my-5">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="px-5 py-3">Username</th>
                  <th className="px-4 py-3">Display Name</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3 text-center">Status</th>
                  <th className="px-4 py-3">Created</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {accounts.map((acc) => {
                  const isCurrentUser =
                    currentUser &&
                    acc.username.toLowerCase() === currentUser.username.toLowerCase();
                  return (
                    <tr key={acc.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="px-5 py-3.5 font-semibold text-slate-900">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-[#EAF3EE] text-[#174D3C] flex items-center justify-center font-bold text-[11px] shrink-0">
                            <Users className="w-3.5 h-3.5" />
                          </div>
                          <span>{acc.username}</span>
                          {acc.isSystemAdmin && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold">
                              Primary Admin
                            </span>
                          )}
                          {isCurrentUser && (
                            <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                              You
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700">{acc.fullName}</td>
                      <td className="px-4 py-3.5">
                        <RoleBadge role={acc.role} />
                      </td>
                      <td className="px-4 py-3.5 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                            acc.active
                              ? "bg-[#EAF3EE] text-[#16805D]"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {acc.active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-500 font-mono text-[11px]">
                        {acc.createdAt || "Configured"}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {acc.isSystemAdmin || isCurrentUser ? (
                          <span className="text-[11px] text-slate-400 font-medium">Protected</span>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(acc)}
                              className="px-2.5 py-1 rounded-md border border-slate-200 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 transition-colors"
                            >
                              {acc.active ? "Disable" : "Enable"}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteAccount(acc)}
                              className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 hover:bg-rose-50 transition-colors"
                              aria-label={`Delete account ${acc.username}`}
                              title={`Delete ${acc.username}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </ContentCard>

      {/* Roles Permission Matrix Card */}
      <ContentCard title="Fine-Grained Module Permission Matrix">
        <div className="overflow-x-auto -mx-5 -my-5">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#F8FAFC] border-b border-slate-200 text-slate-500 font-semibold uppercase tracking-wider text-[11px]">
              <tr>
                <th className="px-5 py-3">Role Name</th>
                <th className="px-3 py-3 text-center">Manage Plots</th>
                <th className="px-3 py-3 text-center">Manage Crops</th>
                <th className="px-3 py-3 text-center">Fertilizer Log</th>
                <th className="px-3 py-3 text-center">Diesel Log</th>
                <th className="px-3 py-3 text-center">Labor Log</th>
                <th className="px-3 py-3 text-center">Sales Log</th>
                <th className="px-3 py-3 text-center">View Reports</th>
                <th className="px-5 py-3 text-center">Manage Accounts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {roles.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 transition-colors">
                  <td className="px-5 py-3.5 font-bold text-slate-900">
                    <div className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-[#174D3C]" />
                      <span>{r.name}</span>
                    </div>
                  </td>
                  {[
                    r.canManagePlots,
                    r.canManageCrops,
                    r.canLogFertilizer,
                    r.canLogDiesel,
                    r.canLogLabor,
                    r.canLogSales,
                    r.canViewReports,
                    r.canManageUsers,
                  ].map((allowed, idx) => (
                    <td key={idx} className="px-3 py-3.5 text-center">
                      {allowed ? (
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-[#EAF3EE] text-[#16805D]">
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      ) : (
                        <span className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 text-slate-400">
                          <X className="w-3 h-3 stroke-[2.5]" />
                        </span>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ContentCard>

      {/* Add Account Modal (Admin Only) */}
      {isModalOpen && canManageAccounts && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-2xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-md overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-[#EAF3EE] text-[#174D3C] flex items-center justify-center">
                  <UserPlus className="w-4 h-4" />
                </div>
                <h2 className="text-sm font-bold text-slate-900">Add New Account</h2>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateAccount} className="p-6 space-y-4">
              {formError && (
                <div
                  role="alert"
                  className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-rose-700 text-xs flex items-center gap-2"
                >
                  <ShieldAlert className="w-4 h-4 text-[#DC3545] shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label htmlFor="new-account-username" className="block text-xs font-semibold text-slate-700">
                  Username *
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-account-username"
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="e.g. manager1"
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#174D3C] focus:ring-1 focus:ring-[#174D3C]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-account-fullname" className="block text-xs font-semibold text-slate-700">
                  Display Name (Optional)
                </label>
                <input
                  id="new-account-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Estate Manager"
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#174D3C] focus:ring-1 focus:ring-[#174D3C]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-account-password" className="block text-xs font-semibold text-slate-700">
                  Password *
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    id="new-account-password"
                    type={showPassword ? "text" : "password"}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full pl-9 pr-10 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-[#174D3C] focus:ring-1 focus:ring-[#174D3C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4 text-[#16805D]" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="new-account-role" className="block text-xs font-semibold text-slate-700">
                  Role *
                </label>
                <select
                  id="new-account-role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as RoleType)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg text-slate-900 focus:bg-white focus:border-[#174D3C] focus:ring-1 focus:ring-[#174D3C]"
                >
                  <option value="FIELD_STAFF">Field Staff</option>
                  <option value="MANAGER">Manager</option>
                  <option value="ADMIN">Admin / Estate Owner</option>
                </select>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  id="create-account-submit-btn"
                  disabled={submitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#174D3C] hover:bg-[#103C30] disabled:opacity-50 rounded-lg transition-colors"
                >
                  {submitting ? "Creating..." : "Create Account"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </PageContainer>
  );
}
