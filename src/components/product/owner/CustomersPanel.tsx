import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Star,
  Users,
} from "lucide-react";
import {
  listOwnerUsers,
  type VisitorList,
  type VisitorParams,
} from "../../../lib/app-api";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/**
 * Owner customer view: their own business only, and only the fields the brief
 * allows them to see — name, phone, visit counts and review status. Device ID,
 * IP and browser data stay in the admin console.
 */
type View = "reviews" | "queue";

export function CustomersPanel({ credential }: { credential: string }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<VisitorParams["source"]>("all");
  const [reviewed, setReviewed] = useState<VisitorParams["reviewed"]>("all");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [data, setData] = useState<VisitorList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>("reviews");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = useMemo<VisitorParams>(
    () => ({ search: query, source, reviewed, sort: "newest", page, pageSize }),
    [query, source, reviewed, page, pageSize]
  );

  const load = useCallback(async () => {
    if (!credential) return;
    setLoading(true);
    setError("");
    try {
      setData(await listOwnerUsers(credential, params));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load customers.");
    } finally {
      setLoading(false);
    }
  }, [credential, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const users = data?.users ?? [];
  const summary = data?.summary;

  return (
    <div className="mt-4 space-y-4">
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          { label: "Customers", value: summary?.visitors ?? 0, icon: Users },
          { label: "Known name", value: summary?.known ?? 0, icon: Users },
          { label: "Scanned QR", value: summary?.scanned ?? 0, icon: QrCode },
          { label: "Review given", value: summary?.reviewed ?? 0, icon: Star },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              <card.icon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              {card.label}
            </div>
            <p className="mt-1.5 font-display text-2xl font-semibold text-white">{card.value}</p>
          </div>
        ))}
      </section>

      <section className="panel p-4">
        <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setView("reviews")} className={clsx("rounded-lg border px-3 py-1.5 text-[11px] font-semibold", view === "reviews" ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-white/10 text-silver-400 hover:text-white")}>Customer reviews</button>
          <button type="button" onClick={() => setView("queue")} className={clsx("rounded-lg border px-3 py-1.5 text-[11px] font-semibold", view === "queue" ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-white/10 text-silver-400 hover:text-white")}>Waiting list users</button>
        </div>
        <p className="mb-3 text-[11px] text-silver-500">{view === "reviews" ? "Customer reviews (who rated / gave feedback)." : "Waiting list users (queue guests with name/phone when available)."}</p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search name or phone"
              className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <select
            value={source}
            onChange={(event) => {
              setSource(event.target.value as VisitorParams["source"]);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Any source</option>
            <option value="qr">QR scan</option>
            <option value="direct">Direct link</option>
          </select>
          <select
            value={reviewed}
            onChange={(event) => {
              setReviewed(event.target.value as VisitorParams["reviewed"]);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Review: any</option>
            <option value="yes">Review given</option>
            <option value="no">No review yet</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white"
          >
            <RefreshCw className={clsx("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
            Refresh
          </button>
        </div>
        <p className="mt-2 text-[10.5px] text-silver-600">
          {data
            ? `${data.total} customer${data.total === 1 ? "" : "s"} · names and phones come from your waiting queue`
            : "Loading customers…"}
        </p>
        {error ? <p className="mt-2 text-[11.5px] text-red-300">{error}</p> : null}
      </section>

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
            Loading customers…
          </div>
        ) : (view==="reviews"?users.filter(u=>u.reviews>0):users.filter(u=>u.name||u.phone)).length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <Users className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">
              No customer activity yet. Customers appear when someone scans your QR, opens a link or
              joins the queue on this device.
            </p>
          </div>
        ) : (
          <>
            <div className="-mx-1 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[760px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">Customer</th>
                    <th className="px-2 py-1">First seen</th>
                    <th className="px-2 py-1">Last seen</th>
                    <th className="px-2 py-1">Scans</th>
                    <th className="px-2 py-1">Review</th>
                    <th className="px-2 py-1">Posted</th>
                  </tr>
                </thead>
                <tbody>
                  {(view==="reviews"?users.filter(u=>u.reviews>0):users.filter(u=>u.name||u.phone)).map((user) => (
                    <tr key={user.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                      <td className="max-w-[240px] rounded-l-lg px-2 py-2">
                        <span className="block truncate text-[12px] font-semibold text-white">
                          {user.name || (user.known ? "Saved customer" : "Anonymous visitor")}
                        </span>
                        <span className="block truncate text-[10px] text-silver-500">
                          {user.phone || "No phone captured"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-[10.5px] text-silver-400">
                        {formatWhen(user.firstSeen)}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-[10.5px] text-silver-400">
                        {formatWhen(user.lastSeen)}
                      </td>
                      <td className="px-2 py-2 text-white">{user.scans}</td>
                      <td className="px-2 py-2">
                        {user.reviews > 0 ? (
                          <span className="text-emerald-300">
                            Yes{user.rating ? ` · ${user.rating}★` : ""}
                          </span>
                        ) : (
                          <span className="text-silver-500">No</span>
                        )}
                      </td>
                      <td className="rounded-r-lg px-2 py-2">
                        {user.posted > 0 ? (
                          <span className="text-emerald-300">Posted</span>
                        ) : (
                          <span className="text-silver-500">Not posted</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-2 sm:hidden">
              {(view==="reviews"?users.filter(u=>u.reviews>0):users.filter(u=>u.name||u.phone)).map((user) => (
                <li key={user.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <p className="truncate text-[12.5px] font-semibold text-white">
                    {user.name || (user.known ? "Saved customer" : "Anonymous visitor")}
                  </p>
                  <p className="truncate text-[10.5px] text-silver-500">
                    {user.phone || "No phone captured"}
                  </p>
                  <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[10.5px]">
                    <div>
                      <dt className="text-silver-600">Last seen</dt>
                      <dd className="text-silver-300">{formatWhen(user.lastSeen)}</dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Scans</dt>
                      <dd className="text-silver-300">{user.scans}</dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Review</dt>
                      <dd className={user.reviews > 0 ? "text-emerald-300" : "text-silver-400"}>
                        {user.reviews > 0 ? `Yes${user.rating ? ` · ${user.rating}★` : ""}` : "No"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Google</dt>
                      <dd className={user.posted > 0 ? "text-emerald-300" : "text-silver-400"}>
                        {user.posted > 0 ? "Posted" : "Not posted"}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-[10.5px] text-silver-500">
                Page {data?.page ?? 1} of {data?.pages ?? 1}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={(data?.page ?? 1) <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev
                </button>
                <button
                  type="button"
                  disabled={(data?.page ?? 1) >= (data?.pages ?? 1)}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      <p className="text-[10.5px] text-silver-600">
        <Send className="mr-1 inline h-3 w-3" aria-hidden="true" />
        Device and IP details are kept admin-only; you see your own customers&rsquo; visit summary.
      </p>
    </div>
  );
}
