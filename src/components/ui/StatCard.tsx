import type { ComponentType } from "react";
import clsx from "clsx";

/**
 * One card for every count in both consoles.
 * Values always come from the API (or an explicit aggregation), never from a
 * hard-coded literal in the UI.
 */
export type StatCardProps = {
  label: string;
  value: number | string | null | undefined;
  icon?: ComponentType<{ className?: string }>;
  tone?: string;
  hint?: string;
  loading?: boolean;
  error?: string;
  empty?: string;
  onClick?: () => void;
  className?: string;
};

export function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  hint,
  loading = false,
  error = "",
  empty = "",
  onClick,
  className,
}: StatCardProps) {
  const shell = clsx(
    "rounded-2xl border border-white/10 bg-ink-900/60 p-3.5",
    onClick && "cursor-pointer transition hover:border-amber-400/40 hover:bg-ink-900/80",
    className
  );
  const body = (
    <>
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        {Icon ? <Icon className={clsx("h-3.5 w-3.5", tone || "text-amber-400")} aria-hidden="true" /> : null}
        <span className="truncate">{label}</span>
      </div>
      {loading ? (
        <div className="mt-2 h-7 w-16 animate-pulse rounded bg-white/10" aria-label="Loading" />
      ) : error ? (
        <p className="mt-1.5 text-xs text-red-300" role="status">Try again</p>
      ) : (
        <p className="mt-1.5 font-display text-2xl font-semibold text-white">
          {value === null || value === undefined || value === "" ? (empty || "—") : value}
        </p>
      )}
      {hint && !loading && !error ? <p className="mt-0.5 text-[10px] text-silver-600">{hint}</p> : null}
    </>
  );
  if (!onClick) return <div className={shell}>{body}</div>;
  return (
    <button type="button" className={`${shell} text-left`} onClick={onClick} aria-label={`Open ${label}`}>
      {body}
    </button>
  );
}
