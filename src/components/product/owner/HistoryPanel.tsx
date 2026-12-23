import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ClipboardList,
  History,
  RefreshCw,
  ScanLine,
  Settings2,
} from "lucide-react";
import { HoverTabs } from "../../ui/HoverTabs";
import { QuickRangePicker } from "../../ui/QuickRangePicker";
import {
  listOwnerActivity,
  listOwnerScans,
  type ActivityChange,
  type OwnerActivityRow,
} from "../../../lib/app-api";
import { ActivityChanges, activityRoleLabel } from "../ActivityChanges";

type Props = {
  credential: string;
  modules: { review?: boolean; menu?: boolean; queue?: boolean };
  /** Locks the panel to one product for a child tab (e.g. Menu → Activity). */
  kindFilter?: Kind;
};

type Kind = "scan" | "queue" | "menu" | "other";

type HistoryRow = {
  id: string;
  kind: Kind;
  when: string;
  label: string;
  detail: string;
  who: string;
  changes?: ActivityChange[];
};

const KIND_LABEL: Record<Kind, string> = {
  scan: "QR scan",
  queue: "Waiting queue",
  menu: "Digital menu",
  other: "Other updates",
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
  plan_changed: "Plan updated",
  owner_password_changed: "Password changed",
  order_created: "Order received",
  order_done: "Order completed",
  order_cancelled: "Order cancelled",
  order_status: "Order status changed",
  review_texts: "Review texts saved",
  review_texts_reset: "Review texts reset",
  business_updated: "Business details updated",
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
  return type.startsWith("queue_") ? "queue" : type.startsWith("menu_") ? "menu" : "other";
}

export function HistoryPanel({ credential, modules, kindFilter }: Props) {
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [kind, setKind] = useState<"all" | Kind>(kindFilter ?? "all");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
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
        who: "Customer",
      }));
      const activityRows: HistoryRow[] = (activity.activity || []).map((row: OwnerActivityRow) => ({
        id: `activity-${row.id}`,
        kind: kindFrom(row.type),
        when: row.createdAt,
        label: ACTIVITY_LABEL[row.type] || row.type.replace(/_/g, " "),
        detail: row.message || "—",
        who: activityRoleLabel(row.actorRole),
        changes: row.changes,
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

  const visible = useMemo(() => {
    const filtered = kind === "all" ? rows : rows.filter((row) => row.kind === kind);
    return [...filtered].sort((a, b) =>
      sort === "oldest"
        ? new Date(a.when).getTime() - new Date(b.when).getTime()
        : new Date(b.when).getTime() - new Date(a.when).getTime()
    );
  }, [rows, kind, sort]);

  const counts = useMemo(
    () => ({
      scan: rows.filter((row) => row.kind === "scan").length,
      queue: rows.filter((row) => row.kind === "queue").length,
      menu: rows.filter((row) => row.kind === "menu").length,
      other: rows.filter((row) => row.kind === "other").length,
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
                : "Every scan and update for this business, newest first. Use All to see everything, or filter by type."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            disabled={busy}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition-transform duration-150 hover:text-white active:scale-90 disabled:opacity-60"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>

        <p className="mt-3 text-[11.5px] text-silver-400">
          {counts.scan} scans · {counts.queue} queue events · {counts.menu} menu updates
          {counts.other ? ` · ${counts.other} other` : ""}
        </p>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {kindFilter ? null : (
            <HoverTabs
              label="History type"
              options={[
                { id: "all" as const, label: "All" },
                { id: "scan" as const, label: KIND_LABEL.scan },
                { id: "queue" as const, label: KIND_LABEL.queue },
                { id: "menu" as const, label: KIND_LABEL.menu },
                ...(counts.other > 0 ? [{ id: "other" as const, label: KIND_LABEL.other }] : []),
              ]}
              value={kind}
              onChange={setKind}
            />
          )}
          <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11px] font-semibold text-silver-300">
            <span className="sr-only">Sort history</span>
            <select
              value={sort}
              onChange={(event) => setSort(event.target.value as "newest" | "oldest")}
              className="bg-transparent py-1.5 text-[11px] font-semibold text-silver-200 focus:outline-none"
              aria-label="Sort history"
            >
              <option value="newest" className="bg-ink-900 text-white">Newest first</option>
              <option value="oldest" className="bg-ink-900 text-white">Oldest first</option>
            </select>
          </label>
          <QuickRangePicker
            from={dates.from}
            to={dates.to}
            onApply={(from, to) => {
              setDates({ from, to });
              setApplied({ from, to });
            }}
            onReset={() => {
              setDates({ from: "", to: "" });
              setApplied({ from: "", to: "" });
            }}
          />
        </div>

        {error ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
            {error}
          </p>
        ) : null}

        <div className="mt-3 overflow-x-auto rounded-xl border border-white/10 bg-ink-950/40">
          <table className="w-full min-w-[820px] text-left text-[11.5px]">
            <thead className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">
              <tr>
                <th className="px-3 py-2">When</th>
                <th className="px-3 py-2">Activity</th>
                <th className="px-3 py-2">Details</th>
                <th className="px-3 py-2">Who</th>
                <th className="px-3 py-2">Before → After</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-8 text-center text-silver-500">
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
                    <td className="whitespace-nowrap px-3 py-2 text-silver-400">{row.who}</td>
                    <td className="px-3 py-2"><ActivityChanges changes={row.changes} /></td>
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
        Plan and account updates appear here too. Events appear from the moment they happen; older events are not reconstructed.
      </p>
    </div>
  );
}
