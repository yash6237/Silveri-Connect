import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Loader2, QrCode, RefreshCw, Search, Send, Star, Users } from "lucide-react";
import { listOwnerUsers, type VisitorList, type VisitorParams } from "../../../lib/app-api";

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

type View = "reviews" | "queue";

export function CustomersPanel({ credential, mode }: { credential: string; mode?: View }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [source, setSource] = useState<VisitorParams["source"]>("all");
  const [reviewed, setReviewed] = useState<VisitorParams["reviewed"]>("all");
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [data, setData] = useState<VisitorList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<View>(mode ?? "reviews");
  useEffect(() => { if (mode) setView(mode); }, [mode]);

  useEffect(() => {
    const timer = window.setTimeout(() => { setQuery(search.trim()); setPage(1); }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = useMemo<VisitorParams>(() => ({ search: query, source, reviewed, sort: "newest", page, pageSize }), [query, source, reviewed, page, pageSize]);

  const load = useCallback(async () => {
    if (!credential) return;
    setLoading(true);
    setError("");
    try { setData(await listOwnerUsers(credential, params)); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not load customers."); }
    finally { setLoading(false); }
  }, [credential, params]);

  useEffect(() => { void load(); }, [load]);

  const users = data?.users ?? [];
  const summary = data?.summary;
  const showQueue = view === "queue";
  const rows = showQueue ? users.filter((u) => u.name || u.phone) : users.filter((u) => u.reviews > 0);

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
        {!mode ? <div className="mb-3 flex flex-wrap gap-2">
          <button type="button" onClick={() => setView("reviews")} className={clsx("rounded-lg border px-3 py-1.5 text-[11px] font-semibold", view === "reviews" ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-white/10 text-silver-400 hover:text-white")}>Customer reviews</button>
          <button type="button" onClick={() => setView("queue")} className={clsx("rounded-lg border px-3 py-1.5 text-[11px] font-semibold", view === "queue" ? "border-amber-400/40 bg-amber-400/10 text-amber-200" : "border-white/10 text-silver-400 hover:text-white")}>Waiting list</button>
        </div> : null}
        <p className="mb-3 text-[11px] text-silver-500">{showQueue ? "Waiting list users (basic details): name and phone." : "Customers who gave a review/feedback (name, phone, rating)."}</p>

        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name or phone" className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none" />
          </label>
          <select value={source} onChange={(event) => { setSource(event.target.value as VisitorParams["source"]); setPage(1); }} className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none">
            <option value="all">Any source</option>
            <option value="qr">QR scan</option>
            <option value="direct">Direct link</option>
          </select>
          {!showQueue ? <select value={reviewed} onChange={(event) => { setReviewed(event.target.value as VisitorParams["reviewed"]); setPage(1); }} className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none">
            <option value="all">Review: any</option>
            <option value="yes">Review given</option>
            <option value="no">No review yet</option>
          </select> : null}
          <button type="button" onClick={() => void load()} className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white">
            <RefreshCw className={clsx("h-3.5 w-3.5", loading && "animate-spin")} aria-hidden="true" />
            Refresh
          </button>
        </div>
        <p className="mt-2 text-[10.5px] text-silver-600">{data ? `${data.total} customer${data.total === 1 ? "" : "s"}` : "Loading..."}</p>
        {error ? <p className="mt-2 text-[11.5px] text-red-300">{error}</p> : null}
      </section>

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400"><Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Loading...</div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <Users className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">{showQueue ? "No waiting list users yet. Example: Rahul Sharma • 9876543210 (joined queue)." : "No customer reviews yet. Example: A guest gives 5★ and picks “Food was great” — it will appear here."}</p>
          </div>
        ) : (
          <>
            <div className="-mx-1 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[520px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">Name</th>
                    <th className="px-2 py-1">Phone</th>
                    <th className="px-2 py-1">{showQueue ? "Last seen" : "Review"}</th>
                    {!showQueue ? <th className="px-2 py-1">Posted</th> : <th className="px-2 py-1">Visits</th>}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((user) => (
                    <tr key={user.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                      <td className="rounded-l-lg px-2 py-2"><span className="block truncate text-[12px] font-semibold text-white">{user.name || (showQueue ? "Guest" : "Anonymous visitor")}</span></td>
                      <td className="px-2 py-2 text-[11px] text-silver-300">{user.phone || "—"}</td>
                      <td className="px-2 py-2">{showQueue ? <span className="text-silver-400">{formatWhen(user.lastSeen)}</span> : user.reviews > 0 ? <span className="text-emerald-300">Yes{user.rating ? ` • ${user.rating}★` : ""}</span> : <span className="text-silver-500">No</span>}</td>
                      <td className="rounded-r-lg px-2 py-2">{showQueue ? <span className="text-silver-400">{user.scans}</span> : user.posted > 0 ? <span className="text-emerald-300">Posted</span> : <span className="text-silver-500">Not posted</span>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 sm:hidden">
              {rows.map((user) => (
                <li key={user.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <p className="truncate text-[12.5px] font-semibold text-white">{user.name || (showQueue ? "Guest" : "Anonymous visitor")}</p>
                  <p className="truncate text-[10.5px] text-silver-500">{user.phone || "No phone"}</p>
                  <p className="mt-1 text-[10.5px] text-silver-400">{showQueue ? `Last seen: ${formatWhen(user.lastSeen)}` : `Review: ${user.reviews > 0 ? `Yes${user.rating ? ` • ${user.rating}★` : ""}` : "No"}`}</p>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
              <span className="text-[10.5px] text-silver-500">Page {data?.page ?? 1} of {data?.pages ?? 1}</span>
              <div className="flex items-center gap-1.5">
                <button type="button" disabled={(data?.page ?? 1) <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"><ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev</button>
                <button type="button" disabled={(data?.page ?? 1) >= (data?.pages ?? 1)} onClick={() => setPage((current) => current + 1)} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40">Next <ChevronRight className="h-3 w-3" aria-hidden="true" /></button>
              </div>
            </div>
          </>
        )}
      </section>

      <p className="text-[10.5px] text-silver-600"><Send className="mr-1 inline h-3 w-3" aria-hidden="true" />Device and IP details are kept admin-only.</p>
    </div>
  );
}
