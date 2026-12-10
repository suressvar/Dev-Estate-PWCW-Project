import type { ReactNode } from "react";
import { ContentCard } from "@/components/ui/content-card";

interface ReportTableProps {
  title: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  emptyMessage: string;
}

export function ReportTable({ title, headers, rows, emptyMessage }: ReportTableProps) {
  return (
    <ContentCard title={title} noPadding>
      <div className="overflow-x-auto">
        <table aria-label={title} className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
            <tr>
              {headers.map((header) => (
                <th key={header} scope="col" className="whitespace-nowrap px-4 py-3 font-semibold">
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-slate-700">
            {rows.map(({ id, cells }) => (
              <tr key={id} className="hover:bg-slate-50">
                {cells.map((cell, index) => (
                  <td key={headers[index]} className="whitespace-nowrap px-4 py-3 tabular-nums first:font-semibold first:text-slate-900">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
            {rows.length === 0 && (
              <tr>
                <td colSpan={headers.length} className="px-4 py-8 text-center text-slate-500">
                  {emptyMessage}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </ContentCard>
  );
}
