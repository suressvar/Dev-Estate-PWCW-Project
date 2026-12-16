import { cn } from "@/lib/utils";

interface DevEstatesMarkProps {
  className?: string;
  variant?: "dark" | "light";
}

/**
 * Geometric Dev Estates leaf-and-terrace logomark.
 */
export function DevEstatesMark({
  className,
  variant = "dark",
}: DevEstatesMarkProps) {
  const strokeColor = variant === "light" ? "#F8FAFC" : "#173E2B";

  return (
    <svg
      viewBox="0 0 120 132"
      fill="none"
      aria-hidden="true"
      className={cn("shrink-0", className)}
    >
      <g
        stroke={strokeColor}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M60 10C34 31 22 52 22 72C22 93 38.5 106 60 106C81.5 106 98 93 98 72C98 52 86 31 60 10Z" />
        <path d="M60 12V122" />
        <path d="M60 35L42 25" />
        <path d="M60 35L78 25" />
        <path d="M60 56C48 48.5 36.5 43.5 27 41" />
        <path d="M60 56C72 48.5 83.5 43.5 93 41" />
        <path d="M41.5 46L36 63" />
        <path d="M78.5 46L84 63" />
        <path d="M60 76C47 67.5 34.5 64 23 64" />
        <path d="M60 76C73 67.5 85.5 64 97 64" />
        <path d="M60 90C48.5 81.5 36.5 77.5 24.5 77.5" />
        <path d="M60 90C71.5 81.5 83.5 77.5 95.5 77.5" />
        <path d="M60 104C50 96 39.5 92 30 90.5" />
        <path d="M60 104C70 96 80.5 92 90 90.5" />
      </g>
    </svg>
  );
}

interface DevEstatesWordmarkProps {
  className?: string;
  align?: "center" | "left";
  layout?: "stacked" | "inline";
  size?: "sm" | "md" | "lg";
  subtitle?: string;
}

/**
 * Brand wordmark: stacked "DEV / ESTATES" for vertical lockups, or single-line "DEV ESTATES" for horizontal headers.
 */
export function DevEstatesWordmark({
  className,
  align = "left",
  layout = "stacked",
  size = "md",
  subtitle,
}: DevEstatesWordmarkProps) {
  if (layout === "inline") {
    const inlineSizes = {
      sm: {
        title: "text-[14px] tracking-[0.04em] leading-none",
        subtitle: "text-[9px] tracking-[0.22em] leading-none mt-1",
      },
      md: {
        title: "text-[18px] tracking-[0.04em] leading-none",
        subtitle: "text-[10px] tracking-[0.22em] leading-none mt-1",
      },
      lg: {
        title: "text-[22px] tracking-[0.04em] leading-none",
        subtitle: "text-[11px] tracking-[0.22em] leading-none mt-1.5",
      },
    }[size];

    return (
      <div
        className={cn(
          "flex flex-col select-none",
          align === "center" ? "items-center text-center" : "items-start text-left",
          className
        )}
      >
        <span className={cn("font-extrabold text-[#1E2520] uppercase", inlineSizes.title)}>
          DEV ESTATES
        </span>
        {subtitle ? (
          <span className={cn("font-medium uppercase text-[#173E2B]", inlineSizes.subtitle)}>
            {subtitle}
          </span>
        ) : null}
      </div>
    );
  }

  const sizeClasses = {
    sm: {
      dev: "text-[15px] tracking-[0.08em] leading-none",
      estates: "text-[9.5px] tracking-[0.22em] leading-none mt-0.5",
      subtitle: "text-[9px] tracking-[0.12em] mt-1",
    },
    md: {
      dev: "text-xl tracking-[0.08em] leading-none",
      estates: "text-[11px] tracking-[0.24em] leading-none mt-1",
      subtitle: "text-[10px] tracking-[0.14em] mt-1.5",
    },
    lg: {
      dev: "text-[30px] tracking-[0.08em] leading-none",
      estates: "text-[14px] tracking-[0.26em] leading-none mt-1",
      subtitle: "text-[11px] tracking-[0.12em] mt-2",
    },
  }[size];

  return (
    <div
      className={cn(
        "flex flex-col select-none",
        align === "center" ? "items-center text-center" : "items-start text-left",
        className
      )}
    >
      <span className={cn("font-extrabold text-[#232B24] uppercase", sizeClasses.dev)}>
        DEV
      </span>
      <span className={cn("font-semibold text-[#173E2B] uppercase", sizeClasses.estates)}>
        ESTATES
      </span>
      {subtitle ? (
        <span
          className={cn(
            "font-semibold uppercase text-[#16805D]",
            sizeClasses.subtitle
          )}
        >
          {subtitle}
        </span>
      ) : null}
    </div>
  );
}

interface DevEstatesLogoProps {
  className?: string;
  layout?: "stacked" | "horizontal";
  size?: "sm" | "md" | "lg";
  subtitle?: string;
  showBadge?: boolean;
}

/**
 * Full Dev Estates lockup combining the geometric leaf logomark and DEV / ESTATES wordmark.
 */
export function DevEstatesLogo({
  className,
  layout = "horizontal",
  size = "md",
  subtitle,
  showBadge = false,
}: DevEstatesLogoProps) {
  const markSizes = {
    sm: showBadge ? "w-5 h-5" : "w-7 h-7",
    md: showBadge ? "w-6 h-6" : "w-9 h-9",
    lg: showBadge ? "w-10 h-10" : "w-16 h-16",
  }[size];

  return (
    <div
      className={cn(
        "inline-flex items-center",
        layout === "stacked" ? "flex-col gap-2" : "flex-row gap-3",
        className
      )}
    >
      {showBadge ? (
        <div
          className={cn(
            "rounded-xl bg-white border border-slate-200/90 flex items-center justify-center shadow-2xs shrink-0",
            size === "sm" && "w-9 h-9 rounded-xl",
            size === "md" && "w-11 h-11 rounded-xl",
            size === "lg" && "w-16 h-16 rounded-2xl"
          )}
        >
          <DevEstatesMark variant="dark" className={markSizes} />
        </div>
      ) : (
        <DevEstatesMark variant="dark" className={markSizes} />
      )}
      <DevEstatesWordmark
        align={layout === "stacked" ? "center" : "left"}
        layout={layout === "stacked" ? "stacked" : "inline"}
        size={size}
        subtitle={subtitle}
      />
    </div>
  );
}
