import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronLeft, ChevronRight, Loader2, QrCode, RefreshCw, Star, UserCheck, Users } from "lucide-react";
import { FILTER_CONTROL, FilterDates, FilterSelect, LIST_ACTION, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";
import { listOwnerUsers, type VisitorList, type VisitorParams } from "../../../lib/app-api";

function shortDevice(user: { browser?: string; platform?: string; deviceId?: string }): string {
  const label = [user.browser, user.platform].filter(Boolean).join(" · ");
  if (label) return label;
  const id = String(user.deviceId || "");
  if (!id) return "—";
  return id.length > 12 ? `${id.slice(0, 10)}…` : id;
}

function reviewStatus(user: { reviews: number; posted: number }): { text: string; done: boolean } {
  if (user.posted > 0) return { text: "Submitted", done: true };
  if (user.reviews > 0) return { text: "Given, not submitted", done: false };
  return { text: "No review", done: false };
}

const NO_FILTERS = {
  search: "",
  source: "all" as VisitorParams["source"],
  reviewed: "all" as VisitorParams["reviewed"],
  posted: "all" as VisitorParams["posted"],
  from: "",
  to: "",
};

export function CustomersPanel({ credential }: { credential: string }) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [data, setData] = useState<VisitorList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const params = useMemo<VisitorParams>(
    () => ({ ...applied, sort: "newest", page, pageSize }),
    [applied, page, pageSize]
  );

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
  const rows = users.filter((u) => u.reviews > 0);

  return (
    <div className="mt-4">
      <ListLayout
        title="Customer reviews"
        summary={data ? `${data.total} customer${data.total === 1 ? "" : "s"}` : "Loading…"}
        cards={
          <>
            <StatCard label="Customers" value={summary?.visitors ?? 0} icon={Users} loading={!data && !error} />
            <StatCard label="Known name" value={summary?.known ?? 0} icon={UserCheck} loading={!data && !error} />
            <StatCard label="Scanned QR" value={summary?.scanned ?? 0} icon={QrCode} loading={!data && !error} />
            <StatCard label="Review given" value={summary?.reviewed ?? 0} icon={Star} loading={!data && !error} />
          </>
        }
        onApply={() => {
          setApplied({ ...draft, search: draft.search.trim() });
          setPage(1);
        }}
        onReset={() => {
          setDraft(NO_FILTERS);
          setApplied(NO_FILTERS);
          setPage(1);
        }}
        filters={
          <>
            <input
              value={draft.search}
              onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
              placeholder="Search name or phone"
              aria-label="Search name or phone"
              className={`${FILTER_CONTROL} sm:w-56`}
            />
            <FilterSelect
              label="Source"
              value={draft.source ?? "all"}
              onChange={(value) => setDraft((current) => ({ ...current, source: value as VisitorParams["source"] }))}
              options={[
                { value: "all", label: "Any source" },
                { value: "qr", label: "QR scan" },
                { value: "direct", label: "Direct link" },
              ]}
            />
            <FilterSelect
              label="Review"
              value={draft.reviewed ?? "all"}
              onChange={(value) => setDraft((current) => ({ ...current, reviewed: value as VisitorParams["reviewed"] }))}
              options={[
                { value: "all", label: "Review: any" },
                { value: "yes", label: "Review given" },
                { value: "no", label: "No review yet" },
              ]}
            />
            <FilterSelect
              label="Posted"
              value={draft.posted ?? "all"}
              onChange={(value) => setDraft((current) => ({ ...current, posted: value as VisitorParams["posted"] }))}
              options={[
                { value: "all", label: "Posted: any" },
                { value: "yes", label: "Submitted" },
                { value: "no", label: "Not submitted" },
              ]}
            />
            <FilterDates from={draft.from} to={draft.to} onChange={(range) => setDraft((value) => ({ ...value, ...range }))} />
          </>
        }
        actions={
            <button type="button" onClick={() => void load()} className={LIST_ACTION}>
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
            </button>
        }
      >
        <p className="text-[11px] text-silver-500">Customers who gave a review/feedback. Scan count shows repeat visits from the same visitor; a reviewed-but-not-submitted row means the guest picked a rating but never posted it.</p>
        {error ? <p role="alert" className="text-[11.5px] text-red-300">{error}</p> : null}

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400"><Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Loading...</div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <Users className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">{"No customer reviews yet. Example: a guest gives 5★ and picks “Food was great” — it will appear here."}</p>
          </div>
        ) : (
          <>
            <div className="-mx-1 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[860px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">Name</th>
                    <th className="px-2 py-1">Phone</th>
                    <th className="px-2 py-1">IP</th>
                    <th className="px-2 py-1">Device</th>
                    <th className="px-2 py-1">Address</th>
                    <th className="px-2 py-1">Scanned</th>
                    <th className="px-2 py-1">Review</th>
                    <th className="px-2 py-1">Posted</th>
                    <th className="px-2 py-1">Scans</th>
                    <th className="px-2 py-1">Clicks</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((user) => {
                    const status = reviewStatus(user);
                    return (
                      <tr key={user.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                        <td className="rounded-l-lg px-2 py-2"><span className="block max-w-[140px] truncate text-[12px] font-semibold text-white">{user.name || "Anonymous visitor"}</span></td>
                        <td className="px-2 py-2 text-[11px] text-silver-300">{user.phone || "—"}</td>
                        <td className="px-2 py-2 font-mono text-[10.5px] text-silver-400">{user.ip || "—"}</td>
                        <td className="px-2 py-2 text-[10.5px] text-silver-400" title={user.deviceId || ""}>{shortDevice(user)}</td>
                        <td className="px-2 py-2 text-[10.5px] text-silver-400">{user.location || "—"}</td>
                        <td className="px-2 py-2">{user.scans > 0 ? <span className="text-emerald-300">Yes</span> : <span className="text-silver-500">No</span>}</td>
                        <td className="px-2 py-2">{user.reviews > 0 ? <span className={status.done ? "text-emerald-300" : "text-amber-300"}>{status.text}{user.rating ? ` • ${user.rating}★` : ""}</span> : <span className="text-silver-500">No</span>}</td>
                        <td className="px-2 py-2">{user.posted > 0 ? <span className="text-emerald-300">Posted</span> : <span className="text-silver-500">Not posted</span>}</td>
                        <td className="px-2 py-2 text-silver-400">{user.scans}</td>
                        <td className="rounded-r-lg px-2 py-2 text-silver-400">{user.clicks}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 sm:hidden">
              {rows.map((user) => {
                const status = reviewStatus(user);
                return (
                  <li key={user.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                    <p className="truncate text-[12.5px] font-semibold text-white">{user.name || "Anonymous visitor"}</p>
                    <p className="truncate text-[10.5px] text-silver-500">{user.phone || "No phone"}</p>
                    <p className="mt-1 font-mono text-[10.5px] text-silver-500">IP: {user.ip || "—"} · Device: {shortDevice(user)}</p>
                    <p className="mt-1 text-[10.5px] text-silver-400">Scanned: {user.scans > 0 ? `Yes (${user.scans}×)` : "No"} · {user.reviews > 0 ? status.text : "No review"}</p>
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {rows.length > 0 ? (
          <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-3">
            <span className="text-[10.5px] text-silver-500">Page {data?.page ?? 1} of {data?.pages ?? 1}</span>
            <div className="flex items-center gap-1.5">
              <button type="button" disabled={(data?.page ?? 1) <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"><ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev</button>
              <button type="button" disabled={(data?.page ?? 1) >= (data?.pages ?? 1)} onClick={() => setPage((current) => current + 1)} className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40">Next <ChevronRight className="h-3 w-3" aria-hidden="true" /></button>
            </div>
          </div>
        ) : null}
      </section>
      </ListLayout>
    </div>
  );
}
