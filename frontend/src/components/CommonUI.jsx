import React from "react";
import { AlertCircle, CheckCircle2, Clock, Info, Loader2 } from "lucide-react";

export function formatCurrency(value, fallback = "Data not available") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return fallback;
  }
  return `₹${Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCompactCurrency(value, fallback = "Data not available") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return fallback;
  }
  const num = Number(value);
  if (Math.abs(num) >= 1e7) {
    return `₹${(num / 1e7).toFixed(2)} Cr`;
  }
  if (Math.abs(num) >= 1e5) {
    return `₹${(num / 1e5).toFixed(2)} L`;
  }
  return formatCurrency(num, fallback);
}

export function formatAxisCurrency(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return "";
  }
  const num = Number(value);
  if (num === 0) return "₹0";
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1e7) {
    return `${sign}₹${(abs / 1e7).toFixed(1).replace(/\.0$/, "")}Cr`;
  }
  if (abs >= 1e5) {
    return `${sign}₹${(abs / 1e5).toFixed(1).replace(/\.0$/, "")}L`;
  }
  if (abs >= 1e3) {
    return `${sign}₹${(abs / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

export function formatNumber(value, fallback = "Data not available") {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return fallback;
  }
  return Number(value).toLocaleString("en-IN");
}

export function KpiCard({
  title,
  value,
  subtitle,
  icon: Icon,
  tone = "navy",
  valueClassName = "",
  valueTooltip = "",
}) {
  const toneClasses = {
    navy: "border-navy-700/20 bg-white dark:bg-slate-900 dark:border-slate-800",
    green: "border-emerald-200 bg-emerald-50/50 dark:bg-emerald-950/20 dark:border-emerald-900",
    red: "border-rose-200 bg-rose-50/50 dark:bg-rose-950/20 dark:border-rose-900",
    amber: "border-amber-200 bg-amber-50/50 dark:bg-amber-950/20 dark:border-amber-900",
  };
  const iconBg = {
    navy: "bg-navy-700/10 text-navy-700 dark:bg-blue-500/15 dark:text-blue-300",
    green: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/60 dark:text-emerald-300",
    red: "bg-rose-100 text-rose-700 dark:bg-rose-900/60 dark:text-rose-300",
    amber: "bg-amber-100 text-amber-700 dark:bg-amber-900/60 dark:text-amber-300",
  };

  const strLen = value !== null && value !== undefined ? String(value).length : 0;
  const autoSizeClass =
    strLen <= 10
      ? "whitespace-nowrap text-lg xl:text-xl"
      : strLen > 12
      ? "whitespace-normal break-words text-lg xl:text-xl"
      : "whitespace-normal break-words text-xl xl:text-2xl";
  const nativeTitle =
    valueTooltip ||
    (typeof value === "string" || typeof value === "number" ? String(value) : undefined);

  return (
    <div
      className={`rounded-xl border p-5 shadow-sm transition-all hover:shadow-md ${toneClasses[tone] || toneClasses.navy}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            {title}
          </p>
          <div className="group relative mt-2 inline-block max-w-full">
            <p
              title={nativeTitle}
              tabIndex={valueTooltip ? 0 : undefined}
              className={`font-bold leading-snug text-slate-900 dark:text-white ${
                valueClassName || autoSizeClass
              } ${valueTooltip ? "cursor-help underline decoration-dotted decoration-slate-400 underline-offset-4" : ""}`}
            >
              {value}
            </p>
            {valueTooltip && (
              <div
                role="tooltip"
                className="pointer-events-none absolute left-0 top-full z-20 mt-1.5 w-max max-w-[240px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-[11px] font-medium text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-within:opacity-100 dark:border-slate-600 dark:bg-slate-800"
              >
                {valueTooltip}
              </div>
            )}
          </div>
          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">{subtitle}</p>
          )}
        </div>
        {Icon && (
          <div className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${iconBg[tone] || iconBg.navy}`}>
            <Icon className="h-5 w-5" />
          </div>
        )}
      </div>
    </div>
  );
}

export function LoadingSpinner({ label = "Loading analytics from backend..." }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-slate-200 bg-white p-12 text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
      <Loader2 className="h-7 w-7 animate-spin text-navy-700 dark:text-blue-400" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

export function ErrorBanner({ message, onRetry }) {
  if (!message) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200">
      <div className="flex items-center gap-2.5">
        <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
        <span>{message}</span>
      </div>
      {onRetry && (
        <button
          onClick={onRetry}
          className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-800"
        >
          Retry
        </button>
      )}
    </div>
  );
}

export function SuccessBanner({ message }) {
  if (!message) return null;
  return (
    <div className="flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">
      <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span>{message}</span>
    </div>
  );
}

export function PendingNotice({
  title = "Reliance Retail dataset pending",
  description = "Genuine Reliance Retail product, price, and sales records have not been uploaded yet. No fabricated comparisons or selling prices are displayed.",
  action,
}) {
  return (
    <div className="flex flex-col justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50/80 p-5 text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100 sm:flex-row sm:items-center">
      <div className="flex items-start gap-3">
        <Clock className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
        <div>
          <h3 className="text-sm font-bold">{title}</h3>
          <p className="mt-1 text-xs leading-relaxed text-amber-800 dark:text-amber-200/90">
            {description}
          </p>
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function InfoCallout({ children }) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-navy-800 dark:border-blue-900 dark:bg-blue-950/30 dark:text-blue-200">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-navy-700 dark:text-blue-400" />
      <div className="leading-relaxed">{children}</div>
    </div>
  );
}

export function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="mb-6 flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 dark:border-slate-800 sm:flex-row sm:items-center">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          {title}
        </h2>
        {subtitle && (
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
