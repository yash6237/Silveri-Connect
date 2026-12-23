import { useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import type { RecentEvent, Restaurant } from "../../../lib/app-api";
import { BusinessLogo } from "../BusinessLogo";

const EVENT_LABEL: Record<string, string> = {
  scan: "QR scan",
  rate: "Rating",
  select: "Text picked",
  push: "Posted to Google",
  private: "Feedback submitted",
  order: "Menu order",
  menu_view: "Menu opened",
  ease: "Ease answer",
};

const EVENT_TONE: Record<string, string> = {
  scan: "bg-silver-500",
  rate: "bg-amber-400",
  select: "bg-sky-400",
  push: "bg-emerald-400",
  private: "bg-red-400",
  order: "bg-amber-400",
  menu_view: "bg-sky-400",
  ease: "bg-emerald-400",
};

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function shortDevice(event: RecentEvent): string {
  if (event.deviceId) return event.deviceId.slice(0, 10);
  if (event.sessionId) return `s:${event.sessionId.slice(0, 8)}`;
  return "—";
}

export function EntriesTable({
  entries,
  businesses,
  showBusiness = true,
  showTracking = true,
}: {
  entries: RecentEvent[];
  businesses: Restaurant[];
  showBusiness?: boolean;
  showTracking?: boolean;
}) {
  const stores = useMemo(() => {
    const map = new Map<string, { name: string; meta: string; logo?: string }>();
    for (const business of businesses) {
      const place = [business.area, business.city].filter(Boolean).join(", ");
      map.set(business.id, {
        name: business.name,
        meta: [business.storeCode, place].filter(Boolean).join(" · "),
        logo: business.logo,
      });
    }
    return map;
  }, [businesses]);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<"newest" | "oldest">("newest");
  const [page, setPage] = useState(1);
  const pageSize = 20;

  const rows = useMemo(() => {
    const query = search.trim().toLowerCase();
    const filtered = entries.filter((event) => {
      if (!query) return true;
      const store = event.restaurantId ? stores.get(event.restaurantId) : undefined;
      return [
        EVENT_LABEL[event.type],
        event.type,
        event.review,
        event.ip,
        event.deviceId,
        event.sessionId,
        event.userAgent,
        store?.name,
        store?.meta,
        event.restaurantId,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase()
        .includes(query);
    });
    return [...filtered].sort((a, b) => {
      const diff = new Date(a.ts).getTime() - new Date(b.ts).getTime();
      return sort === "newest" ? -diff : diff;
    });
  }, [entries, search, sort, stores]);

  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const current = Math.min(page, pages);
  const visible = rows.slice((current - 1) * pageSize, current * pageSize);

  if (entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[12px] text-silver-500">
        No entries for this filter yet.
      </p>
    );
  }

  return (
    <div>
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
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
              placeholder="Search store, action, text, IP, device"
              aria-label="Search entries"
              className="min-h-[32px] w-[250px] rounded-lg border border-white/10 bg-ink-950/70 pl-7 pr-2 text-[11px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as "newest" | "oldest");
              setPage(1);
            }}
            aria-label="Sort entries"
            className="min-h-[32px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
          </select>
          <span className="text-[10px] text-silver-500">
            {rows.length}
            {search.trim() ? ` of ${entries.length}` : ""} rows
          </span>
        </div>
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

      {visible.length === 0 ? (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[12px] text-silver-500">
          No entries match that search.
        </p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[760px] border-separate border-spacing-y-1 px-1 text-left">
            <thead>
              <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                <th className="px-2 py-1">When</th>
                {showBusiness ? <th className="px-2 py-1">Store</th> : null}
                <th className="px-2 py-1">Action</th>
                <th className="px-2 py-1">Rating</th>
                <th className="px-2 py-1">Picked text</th>
                <th className="px-2 py-1">Clicked</th>
                {showTracking ? <th className="px-2 py-1">IP</th> : null}
                {showTracking ? <th className="px-2 py-1">Device</th> : null}
                {showTracking ? <th className="px-2 py-1">User agent</th> : null}
              </tr>
            </thead>
            <tbody>
              {visible.map((event, index) => (
            <tr
              key={`${event.ts}-${index}`}
              className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300"
            >
              <td className="whitespace-nowrap rounded-l-lg px-2 py-1.5 text-silver-400">
                {formatDate(event.ts)}
              </td>
              {showBusiness ? (
                <td className="max-w-[170px] px-2 py-1.5 text-silver-200">
                  {event.restaurantId ? (
                    (() => {
                      const store = stores.get(event.restaurantId);
                      if (!store) return event.restaurantId;
                      return (
                        <span className="flex items-center gap-2">
                          <BusinessLogo
                            logo={store.logo}
                            name={store.name}
                            className="h-6 w-6 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[9px] font-bold uppercase text-silver-300"
                          />
                          <span className="min-w-0">
                            <span className="block truncate">{store.name}</span>
                            {store.meta ? (
                              <span className="block truncate text-[9.5px] text-silver-500">
                                {store.meta}
                              </span>
                            ) : null}
                          </span>
                        </span>
                      );
                    })()
                  ) : (
                    "—"
                  )}
                </td>
              ) : null}
              <td className="whitespace-nowrap px-2 py-1.5">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={clsx("h-1.5 w-1.5 rounded-full", EVENT_TONE[event.type] ?? "bg-silver-500")}
                    aria-hidden="true"
                  />
                  {EVENT_LABEL[event.type] ?? event.type}
                </span>
              </td>
              <td className="px-2 py-1.5">{event.rating ? `${event.rating}★` : "—"}</td>
              <td className="max-w-[240px] truncate px-2 py-1.5 text-silver-400" title={event.review ?? ""}>
                {event.review || "—"}
              </td>
              <td className="px-2 py-1.5">
                {event.type === "push" || event.type === "private" ? (
                  <span className={event.clicked ? "text-emerald-300" : "text-silver-500"}>
                    {event.clicked ? "Yes" : "No"}
                  </span>
                ) : (
                  "—"
                )}
              </td>
              {showTracking ? (
                <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[10px] text-silver-400">
                  {event.ip || "—"}
                </td>
              ) : null}
              {showTracking ? (
                <td className="whitespace-nowrap px-2 py-1.5 font-mono text-[10px] text-silver-400">
                  {shortDevice(event)}
                </td>
              ) : null}
              {showTracking ? (
                <td
                  className="max-w-[180px] truncate rounded-r-lg px-2 py-1.5 text-[10px] text-silver-500"
                  title={event.userAgent ?? ""}
                >
                  {event.userAgent || "—"}
                </td>
              ) : null}
            </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
