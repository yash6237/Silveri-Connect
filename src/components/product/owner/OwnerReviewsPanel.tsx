import { useCallback, useEffect, useMemo, useState } from "react";

import { ChevronLeft, ChevronRight, Loader2, MessageSquare, RefreshCw, Send, Star, UserCheck } from "lucide-react";
import { FILTER_CONTROL, FilterDates, FilterSelect, LIST_ACTION, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";
import {
  listOwnerReviews,
  type OwnerReviewList,
  type ReviewParams,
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

function shortDevice(deviceId: string, browser: string, platform: string): string {
  const label = [browser, platform].filter(Boolean).join(" · ");
  if (label) return label;
  if (!deviceId) return "—";
  return deviceId.length > 12 ? `${deviceId.slice(0, 10)}…` : deviceId;
}

const NO_FILTERS = {
  search: "",
  category: "all",
  rating: 0,
  posted: "all" as ReviewParams["posted"],
  sort: "newest" as ReviewParams["sort"],
  from: "",
  to: "",
};

export function OwnerReviewsPanel({ credential }: { credential: string }) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OwnerReviewList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const params = useMemo<ReviewParams>(() => ({ ...applied, page, pageSize: 20 }), [applied, page]);

  const load = useCallback(async () => {
    if (!credential) return;
    setLoading(true);
    setError("");
    try {
      setData(await listOwnerReviews(credential, params));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reviews.");
    } finally {
      setLoading(false);
    }
  }, [credential, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const rows = data?.rows ?? [];

  return (
    <div className="mt-4">
      <ListLayout
        title="User reviews"
        summary={data ? `${data.total} review${data.total === 1 ? "" : "s"}` : "Loading…"}
        cards={
          <>
            <StatCard label="Reviews" value={data?.summary.total ?? 0} icon={MessageSquare} loading={!data && !error} />
            <StatCard label="Rated" value={data?.summary.rated ?? 0} icon={UserCheck} loading={!data && !error} />
            <StatCard label="Average" value={data?.summary.average ? data.summary.average.toFixed(1) : "—"} icon={Star} loading={!data && !error} />
            <StatCard label="Posted" value={data?.summary.posted ?? 0} icon={Send} loading={!data && !error} />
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
              placeholder="Search review, name or phone"
              aria-label="Search review, name or phone"
              className={`${FILTER_CONTROL} sm:w-56`}
            />
            <FilterSelect
              label="Category"
              value={draft.category}
              onChange={(value) => setDraft((current) => ({ ...current, category: value }))}
              options={[
                { value: "all", label: "Any category" },
                ...(data?.categories ?? []).map((item) => ({ value: item, label: item })),
              ]}
            />
            <FilterSelect
              label="Rating"
              value={String(draft.rating)}
              onChange={(value) => setDraft((current) => ({ ...current, rating: Number(value) }))}
              options={[
                { value: "0", label: "Any rating" },
                ...[5, 4, 3, 2, 1].map((value) => ({ value: String(value), label: `${value} star${value > 1 ? "s" : ""}` })),
              ]}
            />
            <FilterSelect
              label="Posted"
              value={draft.posted ?? "all"}
              onChange={(value) => setDraft((current) => ({ ...current, posted: value as ReviewParams["posted"] }))}
              options={[
                { value: "all", label: "Posted: any" },
                { value: "yes", label: "Submitted" },
                { value: "no", label: "Not submitted" },
              ]}
            />
            <FilterSelect
              label="Sort"
              value={draft.sort ?? "newest"}
              onChange={(value) => setDraft((current) => ({ ...current, sort: value as ReviewParams["sort"] }))}
              options={[
                { value: "newest", label: "Newest first" },
                { value: "oldest", label: "Oldest first" },
                { value: "rating", label: "Top rated" },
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
        <p className="text-[11px] text-silver-500">
          Every review event for your business. Scans counts repeat visits from the same visitor; a reviewed row that is not posted means the guest picked a rating but never submitted it.
        </p>
        {error ? <p role="alert" className="text-[11.5px] text-red-300">{error}</p> : null}

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Loading...
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <Star className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">
              No reviews yet. Example: a guest rates 5★ and picks “Food was great” — it will appear here.
            </p>
          </div>
        ) : (
          <>
            <div className="-mx-1 hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[880px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">When</th>
                    <th className="px-2 py-1">Customer</th>
                    <th className="px-2 py-1">Rating</th>
                    <th className="px-2 py-1">IP</th>
                    <th className="px-2 py-1">Device</th>
                    <th className="px-2 py-1">Scanned</th>
                    <th className="px-2 py-1">Posted</th>
                    <th className="px-2 py-1">Scans</th>
                    <th className="px-2 py-1">Review</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="rounded-lg bg-ink-950/50 align-top text-[11px] text-silver-300">
                      <td className="whitespace-nowrap rounded-l-lg px-2 py-2 text-silver-400">{formatWhen(row.ts)}</td>
                      <td className="px-2 py-2">
                        <span className="block max-w-[120px] truncate text-[12px] font-semibold text-white">
                          {row.customerName || "Guest"}
                        </span>
                        {row.customerPhone ? (
                          <span className="block text-[10px] text-silver-500">{row.customerPhone}</span>
                        ) : null}
                      </td>
                      <td className="px-2 py-2">
                        <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                          {row.rating ? `${row.rating}★` : "—"}
                        </span>
                      </td>
                      <td className="px-2 py-2 font-mono text-[10.5px] text-silver-400">{row.ip || "—"}</td>
                      <td className="px-2 py-2 text-[10.5px] text-silver-400" title={row.deviceId || ""}>
                        {shortDevice(row.deviceId || "", row.browser || "", row.platform || "")}
                      </td>
                      <td className="px-2 py-2">{row.scanned ? <span className="text-emerald-300">Yes</span> : <span className="text-silver-500">No</span>}</td>
                      <td className="px-2 py-2">{row.posted ? <span className="text-emerald-300">Posted</span> : <span className="text-amber-300">Not posted</span>}</td>
                      <td className="px-2 py-2 text-silver-400">{row.scans}</td>
                      <td className="max-w-[220px] rounded-r-lg px-2 py-2">
                        {row.review ? (
                          <span className="block text-[11.5px] leading-relaxed text-silver-300">{row.review}</span>
                        ) : (
                          <span className="text-[10.5px] text-silver-600">
                            {row.rating ? "Review given, not submitted" : "No written text."}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="space-y-2 sm:hidden">
              {rows.map((row) => (
                <li key={row.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-white">
                        {row.customerName || "Guest"}
                        {row.customerPhone ? (
                          <span className="ml-2 text-[10.5px] font-normal text-silver-500">{row.customerPhone}</span>
                        ) : null}
                      </p>
                      <p className="mt-0.5 text-[10.5px] text-silver-500">
                        {formatWhen(row.ts)} · {row.category || "General"}
                      </p>
                      <p className="mt-0.5 font-mono text-[10px] text-silver-500">
                        IP: {row.ip || "—"} · Device: {shortDevice(row.deviceId || "", row.browser || "", row.platform || "")}
                      </p>
                      <p className="mt-0.5 text-[10px] text-silver-500">
                        Scanned: {row.scanned ? `Yes (${row.scans}×)` : "No"} · {row.posted ? <span className="text-emerald-300">Posted</span> : <span className="text-amber-300">Not posted</span>}
                      </p>
                    </div>
                    <span className="rounded-md border border-amber-400/25 bg-amber-400/10 px-2 py-0.5 text-[11px] font-semibold text-amber-200">
                      {row.rating ? `${row.rating}★` : "—"}
                    </span>
                  </div>
                  {row.review ? (
                    <p className="mt-2 text-[12px] leading-relaxed text-silver-300">{row.review}</p>
                  ) : (
                    <p className="mt-2 text-[10.5px] text-silver-600">
                      {row.rating ? "Review given, not submitted." : "No written text with this review."}
                    </p>
                  )}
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
      </ListLayout>
    </div>
  );
}
