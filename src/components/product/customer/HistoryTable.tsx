import type { ReactNode } from "react";

export type HistoryRow = { id: string; cells: ReactNode[] };

/** Small table that fits a 390px phone without sideways scrolling. */
export function HistoryTable({
  title,
  columns,
  rows,
  empty,
}: {
  title: string;
  columns: string[];
  rows: HistoryRow[] | null;
  empty: string;
}) {
  return (
    <section className="mt-4 rounded-3xl border border-white/10 bg-ink-900/80 p-4" aria-label={title}>
      <h2 className="font-display text-[15px] font-semibold text-white">{title}</h2>
      {rows === null ? (
        <p className="mt-2 text-[12px] text-silver-500" role="status">Loading…</p>
      ) : rows.length === 0 ? (
        <p className="mt-2 text-[12px] text-silver-500">{empty}</p>
      ) : (
        <table className="mt-2 w-full text-left text-[12px]">
          <thead>
            <tr className="border-b border-white/10 text-silver-500">
              {columns.map((column) => (
                <th key={column} scope="col" className="py-2 pr-2 font-semibold last:pr-0">{column}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-white/[0.06] align-top last:border-0">
                {row.cells.map((cell, index) => (
                  <td key={columns[index]} className="py-2.5 pr-2 text-silver-200 last:pr-0">{cell}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function historyDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" });
}

export function historyTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}
