import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  History,
  Loader2,
  RefreshCw,
  ScanLine,
  Settings2,
} from "lucide-react";
import clsx from "clsx";
import { listOwnerActivity, listOwnerScans } from "../../../lib/app-api";

type Props = {
  credential: string;
  modules: { review?: boolean; menu?: boolean; queue?: boolean };
  /** Locks the panel to one product for a child tab (e.g. Menu → Activity). */
  kindFilter?: Kind;
};

type ActivityRow = {
  id: string;
  type: string;
  message: string;
  createdAt: string;
};

type Kind = "scan" | "queue" | "menu";

type HistoryRow = {
  id: string;
  kind: Kind;
  when: string;
  label: string;
  detail: string;
};

const KIND_LABEL: Record<Kind, string> = {
  scan: "QR scan",
  queue: "Waiting queue",
  menu: "Digital menu",
};

const ACTIVITY_LABEL: Record<string, string> = {
  queue_join: "Guest joined",
  queue_next: "Next token called",
  queue_done: "Token completed",
  queue_skip: "Token skipped",
  queue_recall: "Token recalled",
  queue_reset: "Queue reset",
  queue_open: "Queue opened / paused",
  menu_save: "Menu published",
  menu_image: "Menu image uploaded",
};

const PRODUCT_LABEL: Record<string, string> = {
  review: "Review QR",
  menu: "Menu QR",
  queue: "Queue QR",
};

function formatWhen(value: string | number): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function kindFrom(type: string): Kind {
  return type.startsWith("queue_") ? "queue" : type.startsWith("menu_") ? "menu" : "scan";
}

export function HistoryPanel({ credential, modules, kindFilter }: Props) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"all" | Kind>(kindFilter ?? "all");
  const [dates, setDates] = useState({ from: "", to: "" });
  const [applied, setApplied] = useState({ from: "", to: "" });

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      const [scans, activity] = await Promise.all([
        listOwnerScans(credential, { from: applied.from, to: applied.to, limit: 100 }),
        listOwnerActivity(credential, { from: applied.from, to: applied.to, limit: 300 }),
      ]);
      const scanRows: HistoryRow[] = (scans.scans || []).map((scan) => ({
        id: `scan-${scan.id}`,
        kind: "scan",
        when: scan.createdAt || String(scan.ts),
        label: PRODUCT_LABEL[scan.product] || "QR scan",
        detail: `Scanned via ${PRODUCT_LABEL[scan.product] || "QR"}`,
      }));
      const activityRows: HistoryRow[] = (activity.activity || [])
        .filter((row) => row.type.startsWith("queue_") || row.type.startsWith("menu_"))
        .map((row: ActivityRow) => ({
          id: `activity-${row.id}`,
          kind: kindFrom(row.type),
          when: row.createdAt,
          label: ACTIVITY_LABEL[row.type] || row.type.replace(/_/g, " "),
          detail: row.message || "—",
        }));
      setRows(
        [...scanRows, ...activityRows].sort(
          (a, b) => new Date(b.when).getTime() - new Date(a.when).getTime()
        )
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load history.");
    } finally {
      setBusy(false);
    }
  }, [credential, applied]);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = useMemo(
    () => (kind === "all" ? rows : rows.filter((row) => row.kind === kind)),
    [rows, kind]
  );

  const counts = useMemo(
    () => ({
      scan: rows.filter((row) => row.kind === "scan").length,
      queue: rows.filter((row) => row.kind === "queue").length,
      menu: rows.filter((row) => row.kind === "menu").length,
    }),
    [rows]
  );

  return (
    <div className="mt-4 space-y-4">
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
              <History className="h-4 w-4 text-amber-400" aria-hidden="true" />
              {kindFilter ? `${KIND_LABEL[kindFilter]} activity` : "Activity history"}
            </h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
              {kindFilter
                ? `Only ${KIND_LABEL[kindFilter].toLowerCase()} events for this business are shown.`
                : "Scans show when and which QR was used. Queue and menu entries are recorded when something changes. Only this business is shown."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition hover:text-white disabled:opacity-60"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            )}
            Refresh
          </button>
        </div>

        <p className="mt-3 text-[11.5px] text-silver-400">
          {counts.scan} scans · {counts.queue} queue events · {counts.menu} menu updates
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {kindFilter ? null : (
            <div
              role="tablist"
              aria-label="History type"
              className="inline-flex flex-wrap gap-1 rounded-xl border border-white/10 bg-white/[0.02] p-1"
            >
              {(["all", "scan", "queue", "menu"] as const).map((option) => (
                <button
                  key={option}
                  type="button"
                  role="tab"
                  aria-selected={kind === option}
                  onClick={() => setKind(option)}
                  className={clsx(
                    "min-h-[30px] rounded-lg px-2.5 text-[11px] font-semibold capitalize transition",
                    kind === option ? "bg-white text-black" : "text-silver-400 hover:text-white"
                  )}
                >
                  {option === "all" ? "All" : KIND_LABEL[option]}
                </button>
              ))}
            </div>
          )}
          <label className="block">
            <span className="sr-only">From date</span>
            <input
              type="date"
              value={dates.from}
              onChange={(event) => setDates((d) => ({ ...d, from: event.target.value }))}
              className="min-h-[34px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11.5px] text-white"
            />
          </label>
          <label className="block">
            <span className="sr-only">To date</span>
            <input
              type="date"
              value={dates.to}
              onChange={(event) => setDates((d) => ({ ...d, to: event.target.value }))}
              className="min-h-[34px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11.5px] text-white"
            />
          </label>
          <button
            type="button"
            onClick={() => setApplied(dates)}
            className="min-h-[34px] rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 hover:bg-amber-400"
          >
            Apply
          </button>
          <button
            type="button"
            onClick={() => {
              setDates({ from: "", to: "" });
              setApplied({ from: "", to: "" });
            }}
            className="min-h-[34px] rounded-lg border border-white/10 px-2.5 text-[11px] font-semibold text-silver-300"
          >
            Reset
          </button>
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
            {error}
          </p>
        ) : null}

        <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-ink-950/40">
          <table className="w-full min-w-[620px] text-left text-[11.5px]">
            <thead className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Activity</th>
                <th className="px-3 py-2">Details</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={3} className="px-3 py-8 text-center text-silver-500">
                    {busy ? "Loading history…" : "No history for this selection yet."}
                  </td>
                </tr>
              ) : (
                visible.map((row) => (
                  <tr key={row.id} className="border-t border-white/[0.06]">
                    <td className="whitespace-nowrap px-3 py-2 text-silver-400">{formatWhen(row.when)}</td>
                    <td className="px-3 py-2">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-white">
                        {row.kind === "scan" ? (
                          <ScanLine className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                        ) : row.kind === "queue" ? (
                          <ClipboardList className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Settings2 className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
                        )}
                        {row.label}
                      </span>
                    </td>
                    <td className="px-3 py-2 text-silver-400">{row.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <p className="text-[10.5px] leading-relaxed text-silver-600">
        {modules.review ? "Review QR scans are tracked. " : ""}
        {modules.queue ? "Queue joins and token actions are tracked. " : ""}
        {modules.menu ? "Menu publishes are tracked. " : ""}
        Queue and menu events appear from the moment they happen; older events are not reconstructed.
      </p>
    </div>
  );
}
