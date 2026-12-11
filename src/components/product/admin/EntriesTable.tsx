import { useMemo } from "react";
import clsx from "clsx";
import type { RecentEvent, Restaurant } from "../../../lib/app-api";

const EVENT_LABEL: Record<string, string> = {
  scan: "QR scan",
  rate: "Rating",
  select: "Text picked",
  push: "Posted to Google",
  private: "Feedback submitted",
};

const EVENT_TONE: Record<string, string> = {
  scan: "bg-silver-500",
  rate: "bg-amber-400",
  select: "bg-sky-400",
  push: "bg-emerald-400",
  private: "bg-red-400",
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
    const map = new Map<string, { name: string; meta: string }>();
    for (const business of businesses) {
      const place = [business.area, business.city].filter(Boolean).join(", ");
      map.set(business.id, {
        name: business.name,
        meta: [business.storeCode, place].filter(Boolean).join(" · "),
      });
    }
    return map;
  }, [businesses]);

  if (entries.length === 0) {
    return (
      <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-4 text-center text-[12px] text-silver-500">
        No entries for this filter yet.
      </p>
    );
  }

  return (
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
          {entries.map((event, index) => (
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
                        <span className="block">
                          <span className="block truncate">{store.name}</span>
                          {store.meta ? (
                            <span className="block truncate text-[9.5px] text-silver-500">
                              {store.meta}
                            </span>
                          ) : null}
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
  );
}
