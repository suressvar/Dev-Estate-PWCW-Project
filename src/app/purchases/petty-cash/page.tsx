"use client";

import { useEffect, useState, type FormEvent } from "react";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { PrintDocument, PrintTable, printAmount } from "@/components/reports/print-document";
import { PrintReportButton } from "@/components/reports/print-report-button";
import { ReportTable } from "@/components/reports/report-table";
import type { PettyCashStatus } from "@/lib/expenses-data";
import { pettyCashPaymentMethods, type PettyCashVoucher } from "@/types/storage";

const endpoint = "/api/expenses/petty-cash";
const fieldStyle = "min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#174d3c]";

type Register = { vouchers: PettyCashVoucher[]; status: PettyCashStatus };
type Result = { success: true; data: Register } | { success: false; error: string };

export default function PettyCashPage() {
  const headers = ["Voucher No.", "Date", "Type", "Payment Method", "Purpose", "Amount (INR)"];
  const [kind, setKind] = useState<PettyCashVoucher["kind"]>("PAYMENT");
  const [register, setRegister] = useState<Register | null>(null);
  const [date, setDate] = useState(() => new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date()));
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(endpoint, { signal: controller.signal, cache: "no-store" });
        const result: Result = await response.json();
        if (!result.success) throw new Error(result.error);
        if (!response.ok) throw new Error("Could not load petty cash vouchers.");
        setRegister(result.data);
      } catch (failure) {
        if (!controller.signal.aborted) {
          setError(failure instanceof Error ? failure.message : "Could not load petty cash vouchers.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || loading) return;
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...data, action: "voucher", kind }),
      });
      const result: Result = await response.json();
      if (!result.success) throw new Error(result.error);
      if (!response.ok) throw new Error("Could not save the voucher.");
      setRegister(result.data);
      form.reset();
      setMessage("Voucher saved.");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not save the voucher.");
    } finally {
      setSaving(false);
    }
  }

  const rows = (register?.vouchers ?? []).map((voucher) => ({
    id: voucher.id,
    cells: [
      voucher.voucherNo ?? "—",
      voucher.date,
      voucher.kind === "TOP_UP" ? "Cash added" : "Payment",
      voucher.paymentMethod ?? "—",
      voucher.description,
      printAmount(voucher.amount),
    ],
  }));

  return (
    <PageContainer className="print-report-page">
      {register && (
        <PrintDocument title="Petty Cash Voucher Register" landscape metadata={[[ "Cash in hand (INR)", printAmount(register.status.currentBalance) ]]}>
          <PrintTable headers={headers} rows={rows} numeric={[5]} />
        </PrintDocument>
      )}
      <PageHeader
        title="Petty Cash"
        breadcrumbs={[{ label: "Vouchers", href: "/purchases" }, { label: "Petty Cash" }]}
        actions={register && <PrintReportButton />}
      />

      <section className="rounded-xl border border-slate-200 bg-white p-4 sm:p-5" aria-labelledby="voucher-form-heading">
        <h2 id="voucher-form-heading" className="text-base font-semibold text-slate-900">New voucher</h2>
        <form onSubmit={save} className="mt-4 space-y-4">
          <fieldset disabled={saving || loading} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Voucher No.</span>
              <input name="voucherNo" required maxLength={80} placeholder="e.g. PC-001" className={fieldStyle} />
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Voucher type</span>
              <select value={kind} onChange={(event) => setKind(event.target.value === "TOP_UP" ? "TOP_UP" : "PAYMENT")} className={fieldStyle}>
                <option value="PAYMENT">Payment</option>
                <option value="TOP_UP">Receipts</option>
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Date</span>
              <input name="date" type="date" value={date} onChange={(event) => setDate(event.target.value)} required className={fieldStyle} />
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Payment method</span>
              <select name="paymentMethod" className={fieldStyle} aria-describedby="petty-cash-balance-note">
                {pettyCashPaymentMethods.map((method) => <option key={method}>{method}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700">
              <span>Amount (₹)</span>
              <input name="amount" type="number" min="0.01" step="0.01" inputMode="decimal" required className={fieldStyle} />
            </label>
            <label className="space-y-1 text-sm font-medium text-slate-700 sm:col-span-2 lg:col-span-3">
              <span>Purpose</span>
              <input name="description" required maxLength={300} placeholder={kind === "TOP_UP" ? "e.g. Refill field cash" : "e.g. Packing supplies"} className={fieldStyle} />
            </label>
          </fieldset>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="petty-cash-balance-note" className="text-xs leading-relaxed text-slate-600">
              Cash and Petty Cash payments reduce cash in hand.
            </p>
            <button type="submit" disabled={saving || loading} className="min-h-10 rounded-lg bg-[#174d3c] px-4 text-sm font-semibold text-white hover:bg-[#103c30] disabled:opacity-50">
              {saving ? "Saving…" : "Save Voucher"}
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
          {message && <p role="status" className="text-sm text-[#174d3c]">{message}</p>}
        </form>
      </section>

      {loading
        ? <p role="status" className="text-sm text-slate-600">Loading vouchers…</p>
        : register && <ReportTable title="Voucher Register" headers={headers} rows={rows} emptyMessage="No petty cash vouchers recorded yet." />}
    </PageContainer>
  );
}
