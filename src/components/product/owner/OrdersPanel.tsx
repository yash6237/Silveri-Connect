import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Phone,
  RefreshCw,
  Search,
  ShoppingBag,
  UtensilsCrossed,
} from "lucide-react";
import {
  getOwnerOrders,
  updateOwnerOrder,
  type Order,
  type OrdersPayload,
} from "../../../lib/app-api";

type Filter = "new" | "all" | "served" | "cancelled";

const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: "new", label: "New" },
  { id: "all", label: "All" },
  { id: "served", label: "Served" },
  { id: "cancelled", label: "Cancelled" },
];

function timeLabel(order: Order): string {
  const ts = Number(order.ts) || Date.parse(order.tsLabel || "") || 0;
  if (!ts) return "";
  const mins = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return new Date(ts).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

/** Owner order queue: what came in from the public menu, item by item. */
export function OrdersPanel({ credential }: { credential: string }) {
  const [data, setData] = useState<OrdersPayload | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Filter>("new");
  const [saving, setSaving] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setData(await getOwnerOrders(credential));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders.");
    } finally {
      setBusy(false);
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (order: Order, status: Order["status"]) => {
    setSaving(order.id);
    setError("");
    try {
      await updateOwnerOrder(credential, order.id, status);
      setData((current) =>
        current
          ? {
              summary: current.summary,
              orders: current.orders.map((row) =>
                row.id === order.id ? { ...row, status } : row
              ),
            }
          : current
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update that order.");
    } finally {
      setSaving("");
    }
  };

  if (busy && !data) {
    return (
      <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
        <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
        Loading orders…
      </div>
    );
  }

  const orders = useMemo(() => {
    const query = search.trim().toLowerCase();
    return (data?.orders ?? []).filter((order) => {
      if (filter !== "all" && order.status !== filter) return false;
      if (!query) return true;
      const haystack = [
        order.name,
        order.phone,
        order.id,
        order.note,
        ...(order.items ?? []).map((item) => item.name),
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });
  }, [data, filter, search]);

  const pages = Math.max(1, Math.ceil(orders.length / pageSize));
  const current = Math.min(page, pages);
  const visible = orders.slice((current - 1) * pageSize, current * pageSize);

  return (
    <div className="mt-4 space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "New", value: data?.summary.new ?? 0, tone: "text-amber-300" },
          { label: "Served", value: data?.summary.served ?? 0, tone: "text-emerald-300" },
          { label: "All orders", value: data?.summary.total ?? 0, tone: "text-white" },
          {
            label: "Value",
            value: `₹${(data?.summary.revenue ?? 0).toLocaleString("en-IN")}`,
            tone: "text-white",
          },
        ].map((card) => (
          <div key={card.label} className="rounded-xl border border-white/10 bg-ink-900/60 p-2.5">
            <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-silver-600">
              {card.label}
            </p>
            <p className={clsx("mt-0.5 text-[15px] font-bold", card.tone)}>{card.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setFilter(item.id);
                setPage(1);
              }}
              className={clsx(
                "min-h-[30px] rounded-lg border px-2.5 text-[10.5px] font-semibold transition",
                filter === item.id
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                  : "border-white/10 text-silver-400 hover:border-white/25 hover:text-silver-200"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <label className="relative">
            <Search
              className="pointer-events-none absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Search order, customer, item"
              aria-label="Search orders"
              className="min-h-[30px] w-[210px] rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/40 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/25 hover:text-amber-300 active:scale-90"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
          {error}
        </p>
      ) : null}

      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-5 text-center">
          <ShoppingBag className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
          <p className="mt-2 text-[12px] text-silver-500">
            {search.trim()
              ? "No orders match that search."
              : filter === "new"
                ? "No new orders right now. Customers order from your public menu page."
                : "No orders in this filter yet."}
          </p>
        </div>
      ) : (
        <ul className="space-y-2">
          {visible.map((order) => (
            <li
              key={order.id}
              className={clsx(
                "rounded-2xl border p-3",
                order.status === "new"
                  ? "border-amber-500/30 bg-amber-500/[0.04]"
                  : order.status === "served"
                    ? "border-emerald-500/20 bg-emerald-500/[0.03]"
                    : "border-white/10 bg-white/[0.02] opacity-70"
              )}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                    <UtensilsCrossed className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    {order.name || "Guest order"}
                    <span className="text-[10px] font-normal text-silver-500">
                      · #{order.id.slice(-6).toUpperCase()} · {timeLabel(order)}
                    </span>
                  </p>
                  {order.phone ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[10.5px] text-silver-400">
                      <Phone className="h-3 w-3" aria-hidden="true" /> {order.phone}
                    </p>
                  ) : null}
                </div>
                <div className="text-right">
                  <p className="text-[13px] font-bold text-amber-300">
                    ₹{Number(order.total || 0).toLocaleString("en-IN")}
                  </p>
                  <p className="text-[9.5px] uppercase tracking-wide text-silver-500">
                    {order.status}
                  </p>
                </div>
              </div>

              <ul className="mt-2 space-y-1">
                {order.items.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-2 text-[11.5px]">
                    <span className="min-w-0 truncate text-silver-300">
                      {item.qty} × {item.name}
                    </span>
                    <span className="shrink-0 text-silver-500">
                      ₹{(item.price * item.qty).toLocaleString("en-IN")}
                    </span>
                  </li>
                ))}
              </ul>

              {order.note ? (
                <p className="mt-1.5 rounded-lg border border-white/10 bg-ink-950/50 px-2 py-1 text-[10.5px] text-silver-400">
                  Note: {order.note}
                </p>
              ) : null}

              {order.status === "new" ? (
                <div className="mt-2 flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void setStatus(order, "served")}
                    disabled={saving === order.id}
                    className="inline-flex min-h-[32px] flex-1 items-center justify-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 text-[10.5px] font-bold text-emerald-300 transition hover:bg-emerald-500/20 disabled:opacity-50"
                  >
                    {saving === order.id ? (
                      <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                    ) : (
                      <Check className="h-3 w-3" aria-hidden="true" />
                    )}
                    Mark served
                  </button>
                  <button
                    type="button"
                    onClick={() => void setStatus(order, "cancelled")}
                    disabled={saving === order.id}
                    className="inline-flex min-h-[32px] items-center justify-center gap-1 rounded-lg border border-white/12 px-2.5 text-[10.5px] font-semibold text-silver-400 transition hover:border-red-500/40 hover:text-red-300 disabled:opacity-50"
                  >
                    <Ban className="h-3 w-3" aria-hidden="true" /> Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => void setStatus(order, "new")}
                  disabled={saving === order.id}
                  className="mt-2 inline-flex min-h-[28px] items-center rounded-md border border-white/10 px-2 text-[10px] font-semibold text-silver-500 transition hover:text-silver-300 disabled:opacity-50"
                >
                  Reopen
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {orders.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[10.5px] text-silver-500">
            Showing {(current - 1) * pageSize + 1}–{Math.min(current * pageSize, orders.length)} of{" "}
            {orders.length}
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={current <= 1}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 disabled:opacity-40"
            >
              <ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev
            </button>
            <span className="text-[10.5px] text-silver-500">
              Page {current} of {pages}
            </span>
            <button
              type="button"
              disabled={current >= pages}
              onClick={() => setPage((value) => Math.min(pages, value + 1))}
              className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 disabled:opacity-40"
            >
              Next <ChevronRight className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
