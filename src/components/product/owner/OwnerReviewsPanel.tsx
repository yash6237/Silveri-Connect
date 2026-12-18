import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw, Search, Star } from "lucide-react";
import { QuickRangePicker } from "../../ui/QuickRangePicker";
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

export function OwnerReviewsPanel({ credential }: { credential: string }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [rating, setRating] = useState(0);
  const [posted, setPosted] = useState<ReviewParams["posted"]>("all");
  const [sort, setSort] = useState<ReviewParams["sort"]>("newest");
  const [dates, setDates] = useState({ from: "", to: "" });
  const [appliedDates, setAppliedDates] = useState({ from: "", to: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<OwnerReviewList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const params = useMemo<ReviewParams>(
    () => ({ search: query, category, rating, posted, sort, from: appliedDates.from, to: appliedDates.to, page, pageSize: 20 }),
    [query, category, rating, posted, sort, appliedDates, page]
  );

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

  const applySearch = () => {
    setQuery(search.trim());
    setPage(1);
  };

  const rows = data?.rows ?? [];

  return (
    <div className="mt-4 space-y-4">
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          { label: "Reviews", value: data?.summary.total ?? 0 },
          { label: "Rated", value: data?.summary.rated ?? 0 },
          { label: "Average", value: data?.summary.average ? data.summary.average.toFixed(1) : "—" },
          { label: "Posted", value: data?.summary.posted ?? 0 },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
            <div className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              {card.label}
            </div>
            <p className="mt-1.5 font-display text-2xl font-semibold text-white">{card.value}</p>
          </div>
        ))}
      </section>

      <section className="panel p-4">
        <p className="mb-3 text-[11px] text-silver-500">
          Every review event for your business. Scans counts repeat visits from the same visitor; a reviewed row that is not posted means the guest picked a rating but never submitted it.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") applySearch();
              }}
              placeholder="Search review, name or phone"
              className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={applySearch}
            className="inline-flex min-h-[38px] items-center rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
          >
            Apply
          </button>
          <select
            value={category}
            onChange={(event) => {
              setCategory(event.target.value);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Any category</option>
            {(data?.categories ?? []).map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <select
            value={rating}
            onChange={(event) => {
              setRating(Number(event.target.value));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value={0}>Any rating</option>
            {[5, 4, 3, 2, 1].map((value) => (
              <option key={value} value={value}>
                {value} star
              </option>
            ))}
          </select>
          <select
            value={posted}
            onChange={(event) => {
              setPosted(event.target.value as ReviewParams["posted"]);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Posted: any</option>
            <option value="yes">Submitted</option>
            <option value="no">Not submitted</option>
          </select>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as ReviewParams["sort"]);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
            aria-label="Sort reviews"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="rating">Top rated</option>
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
        <div className="mt-2">
          <QuickRangePicker
            from={dates.from}
            to={dates.to}
            onApply={(from, to) => {
              setDates({ from, to });
              setAppliedDates({ from, to });
              setPage(1);
            }}
            onReset={() => {
              setDates({ from: "", to: "" });
              setAppliedDates({ from: "", to: "" });
              setPage(1);
            }}
          />
        </div>
        <p className="mt-2 text-[10.5px] text-silver-600">
          {data ? `${data.total} review${data.total === 1 ? "" : "s"}` : "Loading..."}
        </p>
        {error ? <p className="mt-2 text-[11.5px] text-red-300">{error}</p> : null}
      </section>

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
    </div>
  );
}
