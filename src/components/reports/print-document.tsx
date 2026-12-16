import { DevEstatesMark } from "@/components/brand/dev-estates-logo";
import { BRAND } from "@/lib/brand";
import type { ReactNode } from "react";

const inr = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const printAmount = (value: number) => inr.format(value);

export function printPeriod(from?: string, to?: string) {
  if (from && to) return `${from} to ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Through ${to}`;
  return "All dates";
}

export function PrintDocument({
  title,
  metadata = [],
  landscape = false,
  children,
}: {
  title: string;
  metadata?: [label: string, value: ReactNode][];
  landscape?: boolean;
  children: ReactNode;
}) {
  return (
    <article className={`print-document ${landscape ? "print-document-wide" : ""}`}>
      <header className="print-document-header">
        <div className="flex items-center gap-2 mb-1">
          <DevEstatesMark className="w-5 h-5" />
          <p>{BRAND.name}</p>
        </div>
        <h1>{title}</h1>
        {metadata.length > 0 && (
          <dl>{metadata.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          ))}</dl>
        )}
      </header>
      {children}
    </article>
  );
}

export function PrintTable({
  title,
  headers,
  rows,
  numeric = [],
  totals,
  empty = "No records to display.",
}: {
  title?: string;
  headers: string[];
  rows: { id: string; cells: ReactNode[] }[];
  numeric?: number[];
  totals?: ReactNode[];
  empty?: string;
}) {
  return (
    <table className="print-worksheet">
      {title && <caption>{title}</caption>}
      <thead>
        <tr>{headers.map((header, index) => (
          <th key={index} scope="col" className={numeric.includes(index) ? "print-number" : undefined}>
            {header}
          </th>
        ))}</tr>
      </thead>
      <tbody>
        {rows.map(({ id, cells }) => (
          <tr key={id}>{cells.map((cell, index) => (
            <td key={index} className={numeric.includes(index) ? "print-number" : undefined}>{cell ?? "–"}</td>
          ))}</tr>
        ))}
        {rows.length === 0 && <tr><td colSpan={headers.length}>{empty}</td></tr>}
      </tbody>
      {totals && (
        <tfoot><tr>{totals.map((cell, index) => (
          <td key={index} className={numeric.includes(index) ? "print-number" : undefined}>{cell}</td>
        ))}</tr></tfoot>
      )}
    </table>
  );
}
