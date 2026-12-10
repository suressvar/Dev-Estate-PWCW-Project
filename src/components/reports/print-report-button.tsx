"use client";

import { Printer } from "lucide-react";

export function PrintReportButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      className="inline-flex items-center gap-1.5 rounded-lg bg-[#174D3C] px-3 py-2 text-xs font-semibold text-white hover:bg-[#103C30] print:hidden"
    >
      <Printer aria-hidden="true" className="size-3.5" />
      Print / PDF
    </button>
  );
}
