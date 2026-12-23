import type { ReactNode } from "react";
import { Download, Search } from "lucide-react";
import { downloadCsv, type CsvColumn } from "../../lib/csv";
import { QuickRangePicker } from "./QuickRangePicker";

export type DataColumn<T> = {
  key: string;
  header: string;
  cell: (row: T) => ReactNode;
  className?: string;
};

type Pagination = {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
};

type DateFilter = {
  from: string;
  to: string;
  onFromChange: (value: string) => void;
  onToChange: (value: string) => void;
  onApply?: () => void;
  /** Preferred: apply a complete range in one go, without stale React state. */
  onApplyRange?: (from: string, to: string) => void;
  onReset?: () => void;
};

type Props<T> = {
  rows: T[];
  columns: DataColumn<T>[];
  rowKey: (row: T, index: number) => string;
  loading?: boolean;
  error?: string;
  empty?: ReactNode;
  pagination?: Pagination;
  dateFilter?: DateFilter;
  search?: {
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    onApply?: () => void;
  };
  /** Dashboard tables stay search-free; list pages keep the easy search. */
  hideSearch?: boolean;
  csv?: { filename: string; columns: CsvColumn<T>[]; rows?: T[] };
  toolbar?: ReactNode;
  /** Dashboard boxes: fixed height, rows scroll under a sticky header. */
  scroll?: boolean;
};

export function DataTable<T>({
  rows,
  columns,
  rowKey,
  loading = false,
  error = "",
  empty = "Nothing here yet.",
  pagination,
  dateFilter,
  search,
  hideSearch = false,
  csv,
  toolbar,
  scroll = false,
}: Props<T>) {
  const totalPages = pagination ? Math.max(1, Math.ceil(pagination.total / pagination.pageSize)) : 1;
  const csvRows = csv?.rows ?? rows;

  const applyRange = (from: string, to: string) => {
    if (dateFilter?.onApplyRange) {
      dateFilter.onApplyRange(from, to);
      return;
    }
    dateFilter?.onFromChange(from);
    dateFilter?.onToChange(to);
    dateFilter?.onApply?.();
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {search && !hideSearch ? (
          <>
            <label className="relative min-w-[12rem] flex-1">
              <span className="sr-only">{search.placeholder || "Search"}</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
              <input
                value={search.value}
                onChange={(event) => search.onChange(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") search.onApply?.();
                }}
                placeholder={search.placeholder || "Search"}
                className="w-full rounded-lg border border-white/10 bg-white/5 py-2 pl-9 pr-3 text-sm text-white outline-none focus:border-amber-400/50"
              />
            </label>
            {search.onApply ? (
              <button
                type="button"
                onClick={search.onApply}
                className="rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-silver-200 transition hover:bg-white/5 hover:text-white"
              >
                Apply
              </button>
            ) : null}
          </>
        ) : null}
        {dateFilter ? (
          <QuickRangePicker
            from={dateFilter.from}
            to={dateFilter.to}
            onApply={applyRange}
            onReset={dateFilter.onReset}
          />
        ) : null}
        {toolbar}
        {csv ? (
          <button
            type="button"
            onClick={() => downloadCsv(csv.filename, csvRows, csv.columns)}
            disabled={csvRows.length === 0}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-2.5 py-2 text-xs hover:bg-white/5 disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" /> Export CSV
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-2" aria-label="Loading">
          {[0, 1, 2].map((key) => (
            <div key={key} className="h-12 animate-pulse rounded-lg bg-white/5" />
          ))}
        </div>
      ) : error ? (
        <p className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-200" role="alert">{error}</p>
      ) : rows.length === 0 ? (
        <div className="rounded-lg border border-dashed border-white/15 p-6 text-center text-sm text-silver-400">{empty}</div>
      ) : (
        <div
          className={`rounded-xl border border-white/10 ${scroll ? "max-h-[420px] overflow-auto" : "overflow-x-auto"}`}
          tabIndex={scroll ? 0 : undefined}
        >
          <table className="w-full min-w-[42rem] text-left text-sm">
            <thead
              className={`text-[10px] uppercase tracking-wider text-silver-400 ${
                scroll ? "sticky top-0 z-10 bg-ink-900" : "bg-white/5"
              }`}
            >
              <tr>
                {columns.map((column) => (
                  <th key={column.key} scope="col" className={`px-3 py-2 font-semibold ${column.className || ""}`}>{column.header}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {rows.map((row, index) => (
                <tr key={rowKey(row, index)} className="hover:bg-white/[0.03]">
                  {columns.map((column) => (
                    <td key={column.key} className={`px-3 py-2 align-top ${column.className || ""}`}>{column.cell(row)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {pagination && pagination.total > pagination.pageSize ? (
        <div className="flex items-center justify-end gap-2 text-xs text-silver-400">
          <span>{pagination.page} / {totalPages}</span>
          <button
            type="button"
            disabled={pagination.page <= 1}
            onClick={() => pagination.onPageChange(pagination.page - 1)}
            className="rounded-lg border border-white/15 px-2.5 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={pagination.page >= totalPages}
            onClick={() => pagination.onPageChange(pagination.page + 1)}
            className="rounded-lg border border-white/15 px-2.5 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
