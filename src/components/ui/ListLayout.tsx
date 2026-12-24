import type { FormEvent, ReactNode } from "react";
import { quickRanges } from "./QuickRangePicker";

/**
 * One order for every console list: count cards, filter bar, table, pagination.
 *
 * Filters are drafts. Nothing reloads while someone is still choosing; the
 * list changes on Apply (or Enter in a text box), and Apply always comes last.
 */
export const FILTER_CONTROL =
  "min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none";

/** Small button on the title row of a list: Export CSV, Refresh. */
export const LIST_ACTION =
  "inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11px] font-semibold text-silver-200 transition hover:border-white/30 hover:text-white disabled:opacity-40";

export function ListLayout({
  title,
  summary,
  cards,
  filters,
  onApply,
  onReset,
  actions,
  pagination,
  children,
}: {
  title: string;
  summary?: ReactNode;
  cards?: ReactNode;
  filters: ReactNode;
  onApply: () => void;
  onReset: () => void;
  actions?: ReactNode;
  pagination?: ReactNode;
  children: ReactNode;
}) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onApply();
  };
  return (
    <section className="space-y-3">
      {cards ? <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">{cards}</div> : null}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">{title}</h2>
        {summary ? <span className="text-[11px] text-silver-500">{summary}</span> : null}
        {actions ? <div className="ml-auto flex items-center gap-2">{actions}</div> : null}
      </div>
      <form
        onSubmit={submit}
        aria-label={`${title} filters`}
        className="grid grid-cols-1 gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-2.5 sm:flex sm:flex-wrap sm:items-center"
      >
        {filters}
        <div className="flex gap-2">
          <button
            type="submit"
            className="min-h-[38px] flex-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 text-[11.5px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={onReset}
            className="min-h-[38px] flex-1 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-300 transition hover:bg-white/5 hover:text-white"
          >
            Reset
          </button>
        </div>
      </form>
      {children}
      {pagination}
    </section>
  );
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <label className="block min-w-0 sm:w-44">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={FILTER_CONTROL}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Date range for a filter bar: a preset fills both dates, Apply runs it. */
export function FilterDates({
  from,
  to,
  onChange,
}: {
  from: string;
  to: string;
  onChange: (range: { from: string; to: string }) => void;
}) {
  const presets = quickRanges();
  const active = presets.find((range) => range.from === from && range.to === to);
  return (
    <>
      <label className="block min-w-0 sm:w-32">
        <span className="sr-only">Date range</span>
        <select
          value={active?.label ?? "Custom"}
          onChange={(event) => {
            const next = presets.find((range) => range.label === event.target.value);
            if (next) onChange({ from: next.from, to: next.to });
          }}
          className={FILTER_CONTROL}
        >
          {presets.map((range) => (
            <option key={range.label} value={range.label}>
              {range.label === "All" ? "All dates" : range.label}
            </option>
          ))}
          {active ? null : <option value="Custom">Custom dates</option>}
        </select>
      </label>
      <div className="flex items-center gap-1.5">
        <input
          type="date"
          aria-label="From date"
          value={from}
          max={to || undefined}
          onChange={(event) => onChange({ from: event.target.value, to })}
          className={`${FILTER_CONTROL} sm:w-[8.5rem]`}
        />
        <span className="text-[11px] text-silver-500">to</span>
        <input
          type="date"
          aria-label="To date"
          value={to}
          min={from || undefined}
          onChange={(event) => onChange({ from, to: event.target.value })}
          className={`${FILTER_CONTROL} sm:w-[8.5rem]`}
        />
      </div>
    </>
  );
}
