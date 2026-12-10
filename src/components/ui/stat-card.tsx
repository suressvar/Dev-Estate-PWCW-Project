import React from "react";
import { cn } from "@/lib/utils";

export type StatCardVariant = "default" | "emerald" | "violet" | "rose" | "amber" | "cyan" | "blue";

interface StatCardProps {
  title: string;
  value: string | number;
  change?: string;
  isPositive?: boolean;
  trend?: { value: string; isPositive?: boolean };
  subtitle?: string;
  description?: string;
  icon?: React.ComponentType<{ className?: string }> | React.ReactElement;
  variant?: StatCardVariant;
  badge?: string;
  trendPeriod?: string;
  className?: string;
}

const variantStyles: Record<
  StatCardVariant,
  {
    accentBar: string;
    surface: string;
    title: string;
    value: string;
    iconBg: string;
    iconColor: string;
    divider: string;
    badgeBg: string;
    badgeText: string;
    positiveBadge: string;
    negativeBadge: string;
    metaText: string;
  }
> = {
  default: {
    accentBar: "bg-slate-500",
    surface: "bg-gradient-to-br from-slate-50 via-slate-50/70 to-white border-slate-200/90 hover:border-slate-300",
    title: "text-slate-600",
    value: "text-slate-900",
    iconBg: "bg-slate-100 ring-1 ring-slate-200/80",
    iconColor: "text-slate-700",
    divider: "border-slate-200/80",
    badgeBg: "bg-white/90 border border-slate-200/80",
    badgeText: "text-slate-700",
    positiveBadge: "bg-[#EAF3EE] text-[#16805D] border border-[#16805D]/20",
    negativeBadge: "bg-rose-100/80 text-[#DC3545] border border-rose-200",
    metaText: "text-slate-500",
  },
  emerald: {
    accentBar: "bg-[#16805D]",
    surface: "bg-gradient-to-br from-emerald-50 via-emerald-50/70 to-white border-emerald-200/90 hover:border-emerald-300",
    title: "text-emerald-800/90",
    value: "text-emerald-950",
    iconBg: "bg-emerald-100/90 ring-1 ring-emerald-200/80",
    iconColor: "text-[#174D3C]",
    divider: "border-emerald-200/70",
    badgeBg: "bg-white/90 border border-emerald-200",
    badgeText: "text-[#174D3C]",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-emerald-700/80",
  },
  violet: {
    accentBar: "bg-violet-600",
    surface: "bg-gradient-to-br from-violet-50 via-violet-50/70 to-white border-violet-200/90 hover:border-violet-300",
    title: "text-violet-800/90",
    value: "text-violet-950",
    iconBg: "bg-violet-100/90 ring-1 ring-violet-200/80",
    iconColor: "text-violet-700",
    divider: "border-violet-200/70",
    badgeBg: "bg-white/90 border border-violet-200",
    badgeText: "text-violet-700",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-violet-700/80",
  },
  rose: {
    accentBar: "bg-[#DC3545]",
    surface: "bg-gradient-to-br from-rose-50 via-rose-50/70 to-white border-rose-200/90 hover:border-rose-300",
    title: "text-rose-800/90",
    value: "text-rose-950",
    iconBg: "bg-rose-100/90 ring-1 ring-rose-200/80",
    iconColor: "text-rose-600",
    divider: "border-rose-200/70",
    badgeBg: "bg-white/90 border border-rose-200",
    badgeText: "text-rose-700",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-rose-700/80",
  },
  amber: {
    accentBar: "bg-amber-600",
    surface: "bg-gradient-to-br from-amber-50 via-amber-50/70 to-white border-amber-200/90 hover:border-amber-300",
    title: "text-amber-800/90",
    value: "text-amber-950",
    iconBg: "bg-amber-100/90 ring-1 ring-amber-200/80",
    iconColor: "text-amber-700",
    divider: "border-amber-200/70",
    badgeBg: "bg-white/90 border border-amber-200",
    badgeText: "text-amber-800",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-amber-700/80",
  },
  cyan: {
    accentBar: "bg-sky-600",
    surface: "bg-gradient-to-br from-sky-50 via-sky-50/70 to-white border-sky-200/90 hover:border-sky-300",
    title: "text-sky-800/90",
    value: "text-sky-950",
    iconBg: "bg-sky-100/90 ring-1 ring-sky-200/80",
    iconColor: "text-sky-700",
    divider: "border-sky-200/70",
    badgeBg: "bg-white/90 border border-sky-200",
    badgeText: "text-sky-800",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-sky-700/80",
  },
  blue: {
    accentBar: "bg-blue-600",
    surface: "bg-gradient-to-br from-blue-50 via-blue-50/70 to-white border-blue-200/90 hover:border-blue-300",
    title: "text-blue-800/90",
    value: "text-blue-950",
    iconBg: "bg-blue-100/90 ring-1 ring-blue-200/80",
    iconColor: "text-blue-700",
    divider: "border-blue-200/70",
    badgeBg: "bg-white/90 border border-blue-200",
    badgeText: "text-blue-800",
    positiveBadge: "bg-white/90 text-[#16805D] border border-emerald-200",
    negativeBadge: "bg-white/90 text-[#DC3545] border border-rose-200",
    metaText: "text-blue-700/80",
  },
};

export function StatCard({
  title,
  value,
  change,
  isPositive,
  trend,
  subtitle,
  description,
  icon,
  variant = "blue",
  badge,
  trendPeriod,
  className,
}: StatCardProps) {
  const styles = variantStyles[variant] || variantStyles.default;
  const effectiveChange = change || trend?.value;
  const effectiveIsPositive = isPositive !== undefined ? isPositive : trend?.isPositive;

  return (
    <div
      className={cn(
        "relative overflow-hidden flex flex-col justify-between rounded-xl border p-5 shadow-[0_1px_3px_rgba(0,0,0,0.04)] transition-all duration-150",
        styles.surface,
        className
      )}
    >
      <div className={cn("absolute inset-x-0 top-0 h-[3px]", styles.accentBar)} />

      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <span className={cn("text-[11px] font-semibold tracking-wider uppercase", styles.title)}>
            {title}
          </span>
          <div className={cn("text-2xl sm:text-[26px] font-bold tracking-tight leading-none pt-1", styles.value)}>
            {value}
          </div>
        </div>

        {icon && (
          <div
            className={cn(
              "flex size-9 shrink-0 items-center justify-center rounded-lg",
              styles.iconBg,
              styles.iconColor
            )}
          >
            {React.isValidElement(icon) ? (
              icon
            ) : (
              React.createElement(icon as React.ComponentType<{ className?: string }>, {
                className: "size-4",
              })
            )}
          </div>
        )}
      </div>

      <div className={cn("mt-4 flex flex-wrap items-center justify-between gap-2 border-t pt-3 text-xs", styles.divider)}>
        <div className="flex items-center gap-1.5 flex-wrap">
          {effectiveChange && (
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold",
                effectiveIsPositive ? styles.positiveBadge : styles.negativeBadge
              )}
            >
              {effectiveChange}
            </span>
          )}
          {badge && (
            <span
              className={cn(
                "inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold",
                styles.badgeBg,
                styles.badgeText
              )}
            >
              {badge}
            </span>
          )}
          {(subtitle || description) && (
            <span className={cn("font-normal truncate max-w-[180px]", styles.metaText)}>
              {subtitle || description}
            </span>
          )}
        </div>

        {trendPeriod && (
          <span className={cn("text-[11px] font-medium shrink-0", styles.metaText)}>
            {trendPeriod}
          </span>
        )}
      </div>
    </div>
  );
}
