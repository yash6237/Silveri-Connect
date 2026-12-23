import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from "lucide-react";
import {
  createReviewCategory,
  deleteReviewCategory,
  listAdminReviews,
  listReviewCategories,
  updateReviewCategory,
  type AdminReviewList,
  type AdminReviewRow,
  type Restaurant,
  type ReviewCategory,
  type ReviewParams,
} from "../../../lib/app-api";
import { downloadCsv } from "../../../lib/csv";
import { useConfirm } from "../../ui/ConfirmDialog";
import { HoverTabs } from "../../ui/HoverTabs";
import { QuickRangePicker } from "../../ui/QuickRangePicker";
import { BusinessLogo } from "../BusinessLogo";

type CategoryType = "restaurant" | "salon" | "shop";

const CATEGORY_TYPES: { id: CategoryType; label: string }[] = [
  { id: "restaurant", label: "Restaurant" },
  { id: "salon", label: "Salon" },
  { id: "shop", label: "Shop" },
];

const TYPE_LABEL: Record<AdminReviewRow["type"], string> = {
  select: "Text picked",
  push: "Posted",
  private: "Private note",
};

const TYPE_CLASS: Record<AdminReviewRow["type"], string> = {
  select: "border-sky-400/30 bg-sky-400/10 text-sky-200",
  push: "border-emerald-400/30 bg-emerald-400/10 text-emerald-200",
  private: "border-red-400/30 bg-red-400/10 text-red-200",
};

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function initials(name: string): string {
  const clean = (name || "").trim();
  if (!clean) return "?";
  return clean
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

/**
 * Reviews across every business: rating-only, picked text, Google posts and
 * private notes. The category manager beside it edits the chips guests see on
 * the public review page (per business type).
 */
export function ReviewsPanel({
  token,
  restaurants,
  section,
  onSectionChange,
}: {
  token: string;
  restaurants: Restaurant[];
  /** Driven by the sidebar child tab when the parent console provides it. */
  section?: "reviews" | "categories";
  onSectionChange?: (section: "reviews" | "categories") => void;
}) {
  const [data, setData] = useState<AdminReviewList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<AdminReviewRow | null>(null);
  const restaurantsById = useMemo(
    () => new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
    [restaurants]
  );

  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [businessId, setBusinessId] = useState("");
  const [category, setCategory] = useState("all");
  const [rating, setRating] = useState(0);
  const [posted, setPosted] = useState<ReviewParams["posted"]>("all");
  const [sort, setSort] = useState<ReviewParams["sort"]>("newest");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [internalTab, setInternalTab] = useState<"reviews" | "categories">("reviews");
  const tab = section ?? internalTab;
  const setTab = (next: "reviews" | "categories") => {
    setInternalTab(next);
    onSectionChange?.(next);
  };

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  const params = useMemo<ReviewParams>(
    () => ({
      search: query,
      businessId,
      category,
      rating,
      posted,
      sort,
      from,
      to,
      page,
      pageSize,
    }),
    [query, businessId, category, rating, posted, sort, from, to, page, pageSize]
  );

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      setData(await listAdminReviews(token, params));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load reviews.");
    } finally {
      setLoading(false);
    }
  }, [token, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const summary = data?.summary;
  const rows = data?.rows ?? [];

  return (
    <div className="space-y-4">
      <HoverTabs
        label="Reviews sections"
        value={tab}
        onChange={setTab}
        options={[
          { id: "reviews", label: "Reviews" },
          { id: "categories", label: "Review categories" },
        ]}
      />

      {tab === "reviews" ? (
        <>
      <section className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          { label: "Reviews", value: summary?.total ?? 0 },
          { label: "Average rating", value: summary ? summary.average.toFixed(1) : "0.0" },
          { label: "Posted to Google", value: summary?.posted ?? 0 },
          { label: "With text", value: summary?.withText ?? 0 },
          { label: "Scanned first", value: summary?.scanned ?? 0 },
          { label: "Categories used", value: summary?.categories ?? 0 },
          { label: "Rated", value: summary?.rated ?? 0 },
          {
            label: "Businesses",
            value: summary?.businesses ?? new Set(rows.map((row) => row.businessId)).size,
          },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              {card.label}
            </p>
            <p className="mt-1.5 font-display text-2xl font-semibold text-white">{card.value}</p>
          </div>
        ))}
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[190px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search business, customer, review"
              className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <QuickRangePicker
            from={from}
            to={to}
            onApply={(nextFrom, nextTo) => {
              setFrom(nextFrom);
              setTo(nextTo);
              setPage(1);
            }}
            onReset={() => {
              setFrom("");
              setTo("");
              setPage(1);
            }}
          />
          <select
            value={businessId}
            onChange={(event) => {
              setBusinessId(event.target.value);
              setPage(1);
            }}
            className="min-h-[38px] max-w-[190px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All businesses</option>
            {restaurants.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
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
                {value} star{value > 1 ? "s" : ""}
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
            <option value="yes">Posted to Google</option>
            <option value="no">Not posted</option>
          </select>
          <select
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as ReviewParams["sort"]);
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="rating">Highest rating</option>
          </select>
          <select
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            {[10, 20, 50, 100].map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() =>
              downloadCsv("silveri-reviews", rows, [
                { header: "When", value: (r) => r.ts },
                { header: "Business", value: (r) => r.businessName },
                { header: "Customer", value: (r) => r.customerName || "" },
                { header: "Phone", value: (r) => r.customerPhone || "" },
                { header: "Rating", value: (r) => r.rating || "" },
                { header: "Type", value: (r) => r.type },
                { header: "Category", value: (r) => r.category || "" },
                { header: "Review", value: (r) => r.review || "" },
                { header: "Posted", value: (r) => (r.posted ? "yes" : "no") },
              ])
            }
            disabled={rows.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition-transform duration-150 hover:border-white/30 hover:text-white active:scale-90"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
        <p className="mt-2 text-[10.5px] text-silver-600">
          {data
            ? `${data.total} review event${data.total === 1 ? "" : "s"} · posted counts real Google clicks only`
            : "Loading reviews…"}
        </p>
        {error ? <p className="mt-2 text-[11.5px] text-red-300">{error}</p> : null}
      </section>

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
            Loading reviews…
          </div>
        ) : rows.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <MessageSquare className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">
              No reviews match these filters yet. Reviews appear when a guest rates a business
              through its QR page.
            </p>
          </div>
        ) : (
          <>
            <div className="-mx-1 hidden overflow-x-auto md:block">
              <table className="w-full min-w-[920px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">When</th>
                    <th className="px-2 py-1">Business</th>
                    <th className="px-2 py-1">Customer</th>
                    <th className="px-2 py-1">Category</th>
                    <th className="px-2 py-1">Rating</th>
                    <th className="px-2 py-1">Review</th>
                    <th className="px-2 py-1">Scanned</th>
                    <th className="px-2 py-1">Posted</th>
                    <th className="px-2 py-1 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                      <td className="whitespace-nowrap rounded-l-lg px-2 py-2 text-[10.5px] text-silver-400">
                        {formatWhen(row.ts)}
                      </td>
                      <td className="max-w-[180px] px-2 py-2">
                        <span className="flex items-center gap-2">
                          <BusinessLogo
                            logo={restaurantsById.get(row.businessId)?.logo}
                            name={row.businessName}
                            className="h-6 w-6 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[9px] font-bold uppercase text-silver-300"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-[11.5px] font-semibold text-white">
                              {row.businessName}
                            </span>
                            <span className={clsx("mt-0.5 inline-flex rounded border px-1 py-0.5 text-[9px] font-semibold", TYPE_CLASS[row.type])}>
                              {TYPE_LABEL[row.type]}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="max-w-[150px] px-2 py-2">
                        <span className="block truncate text-[11px] text-silver-200">
                          {row.customerName || "Anonymous"}
                        </span>
                        <span className="block truncate text-[10px] text-silver-500">
                          {row.customerPhone || "No phone"}
                        </span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-[10.5px] text-silver-300">
                        {row.category === "All" ? "—" : row.category}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {row.rating ? (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            {row.rating}
                            <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                          </span>
                        ) : (
                          <span className="text-silver-500">—</span>
                        )}
                      </td>
                      <td className="max-w-[260px] truncate px-2 py-2 text-[10.5px] text-silver-400" title={row.review}>
                        {row.review || "—"}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {row.scanned ? (
                          <span className="text-emerald-300" title={`${row.scans} scan(s) from this device`}>
                            Yes
                          </span>
                        ) : (
                          <span className="text-silver-500">No</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap px-2 py-2">
                        {row.posted ? (
                          <span className="text-emerald-300">Yes</span>
                        ) : (
                          <span className="text-silver-500">No</span>
                        )}
                      </td>
                      <td className="rounded-r-lg px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => setDetail(row)}
                          aria-label="View review"
                          className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <ul className="space-y-2 md:hidden">
              {rows.map((row) => (
                <li key={row.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <BusinessLogo
                        logo={restaurantsById.get(row.businessId)?.logo}
                        name={row.businessName}
                        className="mt-0.5 h-6 w-6 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[9px] font-bold uppercase text-silver-300"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-white">
                          {row.businessName}
                        </p>
                        <p className="truncate text-[10.5px] text-silver-500">
                          {row.customerName || "Anonymous"} · {formatWhen(row.ts)}
                        </p>
                      </div>
                    </div>
                    <span className={clsx("shrink-0 rounded border px-1.5 py-0.5 text-[9px] font-semibold", TYPE_CLASS[row.type])}>
                      {TYPE_LABEL[row.type]}
                    </span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-[11px] text-silver-300">{row.review || "No text"}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]">
                    {row.rating ? (
                      <span className="inline-flex items-center gap-0.5 text-amber-300">
                        {row.rating}
                        <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                      </span>
                    ) : null}
                    {row.category !== "All" ? (
                      <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-silver-400">
                        {row.category}
                      </span>
                    ) : null}
                    <span className={row.posted ? "text-emerald-300" : "text-silver-500"}>
                      {row.posted ? "Posted" : "Not posted"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setDetail(row)}
                      className="ml-auto text-[10px] font-semibold text-silver-300 underline-offset-2 hover:underline"
                    >
                      View
                    </button>
                  </div>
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

        </>
      ) : null}

      {tab === "categories" ? <CategoryManager token={token} restaurants={restaurants} /> : null}


      {detail ? (
        <ReviewDetail
          row={detail}
          business={restaurantsById.get(detail.businessId)}
          onClose={() => setDetail(null)}
        />
      ) : null}
    </div>
  );
}

/**
 * History = every tracked action (QR scan, review click, queue join) with date
 * filters, so "kab scan hua, kitne scan hue" is answerable from Reviews itself.
 */
function ReviewDetail({
  row,
  business,
  onClose,
}: {
  row: AdminReviewRow;
  business?: Restaurant;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-3 backdrop-blur-sm" role="dialog" aria-modal="true">
      <div className="mx-auto mt-8 w-full max-w-lg rounded-2xl border border-white/12 bg-ink-900 p-4 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            <BusinessLogo
              logo={business?.logo}
              name={row.businessName}
              className="h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-silver-300"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-white">{row.businessName}</h2>
              <p className="text-[11px] text-silver-500">{formatWhen(row.ts)}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-md border border-white/12 p-1.5 text-silver-400 transition hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-[11.5px]">
          <div className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Customer</p>
            <p className="mt-0.5 text-silver-200">{row.customerName || "Anonymous"}</p>
            <p className="text-[10.5px] text-silver-500">{row.customerPhone || "No phone captured"}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Category</p>
            <p className="mt-0.5 text-silver-200">{row.category === "All" ? "Not set" : row.category}</p>
            <p className="text-[10.5px] text-silver-500">{TYPE_LABEL[row.type]}</p>
          </div>
          <div className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Rating</p>
            <p className="mt-0.5 inline-flex items-center gap-1 text-amber-300">
              {row.rating ?? "—"}
              {row.rating ? <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" /> : null}
            </p>
          </div>
          <div className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
            <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Funnel</p>
            <p className="mt-0.5 text-silver-200">
              Scans {row.scans} · Posted {row.posts ?? (row.posted ? 1 : 0)}
            </p>
            <p className={row.posted ? "text-emerald-300" : "text-silver-500"}>
              {row.posted ? "Posted to Google" : "Not posted"}
            </p>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-white/10 bg-ink-950/60 p-3">
          <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Review</p>
          <p className="mt-1 whitespace-pre-wrap text-[12px] leading-relaxed text-silver-200">
            {row.review || "No text — rating only."}
          </p>
        </div>

        <div className="mt-3 flex items-center justify-between gap-2 text-[10px] text-silver-600">
          <span className="truncate font-mono">{row.deviceId || "device not captured"}</span>
          {row.scanned ? (
            <span className="inline-flex items-center gap-1 text-emerald-300">
              <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verified scan
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function CategoryManager({ token, restaurants }: { token: string; restaurants: Restaurant[] }) {
  const { confirm } = useConfirm();
  const restaurantsById = useMemo(
    () => new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
    [restaurants]
  );
  const [type, setType] = useState<CategoryType>("restaurant");
  const [items, setItems] = useState<ReviewCategory[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [label, setLabel] = useState("");
  const [editing, setEditing] = useState("");
  const [editLabel, setEditLabel] = useState("");
  const [busy, setBusy] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("");
  const [categoryReviews, setCategoryReviews] = useState<AdminReviewRow[]>([]);
  const [categoryTotal, setCategoryTotal] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState("");

  const load = useCallback(
    async (nextType: CategoryType) => {
      if (!token) return;
      setLoading(true);
      setError("");
      try {
        const result = await listReviewCategories(token, nextType);
        setItems(result.categories);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load categories.");
      } finally {
        setLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void load(type);
    setSelectedCategory("");
    setCategoryReviews([]);
    setCategoryTotal(0);
    setReviewsError("");
  }, [load, type]);

  const loadCategoryReviews = useCallback(
    async (categoryLabel: string) => {
      if (!token || !categoryLabel) {
        setCategoryReviews([]);
        setCategoryTotal(0);
        return;
      }
      setReviewsLoading(true);
      setReviewsError("");
      try {
        const result = await listAdminReviews(token, {
          category: categoryLabel,
          page: 1,
          pageSize: 25,
          sort: "newest",
        });
        setCategoryReviews(result.rows);
        setCategoryTotal(result.total);
      } catch (err) {
        setReviewsError(
          err instanceof Error ? err.message : "Could not load reviews for this category."
        );
        setCategoryReviews([]);
        setCategoryTotal(0);
      } finally {
        setReviewsLoading(false);
      }
    },
    [token]
  );

  useEffect(() => {
    void loadCategoryReviews(selectedCategory);
  }, [loadCategoryReviews, selectedCategory]);

  const flash = (message: string) => {
    setNotice(message);
    window.setTimeout(() => setNotice(""), 2200);
  };

  const add = async (event: React.FormEvent) => {
    event.preventDefault();
    const clean = label.trim();
    if (!clean || busy) return;
    setBusy("add");
    setError("");
    try {
      const result = await createReviewCategory(token, { type, label: clean });
      setItems(result.categories);
      setLabel("");
      flash("Category added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the category.");
    } finally {
      setBusy("");
    }
  };

  const save = async (id: string) => {
    const clean = editLabel.trim();
    if (!clean || busy) return;
    setBusy(id);
    setError("");
    try {
      const result = await updateReviewCategory(token, id, { type, label: clean });
      setItems(result.categories);
      setEditing("");
      flash("Category saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the category.");
    } finally {
      setBusy("");
    }
  };

  const toggle = async (item: ReviewCategory) => {
    if (busy) return;
    setBusy(item.id);
    setError("");
    try {
      const result = await updateReviewCategory(token, item.id, { type, active: !item.active });
      setItems(result.categories);
      flash(item.active ? "Category hidden from guests." : "Category is live again.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the category.");
    } finally {
      setBusy("");
    }
  };

  const remove = async (item: ReviewCategory) => {
    const ok = await confirm({
      title: "Delete this category?",
      message: `"${item.label}" will be removed from guest choices. Existing review records stay safe.`,
      confirmLabel: "Delete category",
      danger: true,
    });
    if (!ok) return;
    setBusy(item.id);
    setError("");
    try {
      const result = await deleteReviewCategory(token, item.id, type);
      setItems(result.categories);
      if (selectedCategory === item.label) {
        setSelectedCategory("");
        setCategoryReviews([]);
        setCategoryTotal(0);
      }
      flash("Category deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete the category.");
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="panel p-4">
      <div className="flex flex-wrap items-center gap-2">
        <div>
          <h2 className="font-display text-[15px] font-semibold text-white">Review categories</h2>
          <p className="text-[10.5px] text-silver-500">
            Chips shown on the public review page for each business type. Select a category to see the reviews users gave in it.
          </p>
        </div>
        <div className="ml-auto flex items-center gap-1 rounded-lg border border-white/10 bg-ink-950/60 p-1">
          {CATEGORY_TYPES.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setType(item.id);
                setEditing("");
                setError("");
              }}
              className={clsx(
                "min-h-[28px] rounded-md px-2.5 text-[10.5px] font-semibold transition",
                type === item.id
                  ? "bg-white text-ink-950"
                  : "text-silver-400 hover:text-white"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={add} className="mt-3 flex flex-wrap items-center gap-2">
        <input
          value={label}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="New category e.g. Desserts"
          maxLength={40}
          className="min-h-[36px] min-w-[180px] flex-1 rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!label.trim() || busy === "add"}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
        </button>
        {notice ? (
          <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300">
            <Check className="h-3 w-3" aria-hidden="true" /> {notice}
          </span>
        ) : null}
      </form>

      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}

      <div className="mt-3 space-y-1.5">
        {loading ? (
          <p className="flex items-center gap-2 text-[11.5px] text-silver-400">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" aria-hidden="true" /> Loading categories...
          </p>
        ) : items.length === 0 ? (
          <p className="rounded-lg border border-dashed border-white/12 p-3 text-[11.5px] text-silver-500">
            No categories yet. Add one above.
          </p>
        ) : (
          items.map((item) => {
            const selected = selectedCategory === item.label;
            return (
              <div
                key={item.id}
                className={clsx(
                  "flex flex-wrap items-center gap-2 rounded-lg border px-2.5 py-1.5",
                  selected
                    ? "border-amber-500/40 bg-amber-500/[0.08]"
                    : item.active
                      ? "border-white/10 bg-ink-950/50"
                      : "border-white/[0.06] bg-ink-950/30 opacity-70"
                )}
              >
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/[0.06] text-[9px] font-bold text-silver-300">
                  {initials(item.label)}
                </span>
                {editing === item.id ? (
                  <>
                    <input
                      value={editLabel}
                      onChange={(event) => setEditLabel(event.target.value)}
                      maxLength={40}
                      autoFocus
                      className="min-h-[30px] min-w-[140px] flex-1 rounded-md border border-white/15 bg-ink-950 px-2 text-[11.5px] text-white focus:border-white/35 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void save(item.id)}
                      disabled={busy === item.id}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md bg-white px-2 text-[10px] font-bold text-ink-950 disabled:opacity-50"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditing("")}
                      className="inline-flex min-h-[28px] items-center rounded-md border border-white/12 px-2 text-[10px] font-semibold text-silver-300"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCategory((current) => (current === item.label ? "" : item.label))
                      }
                      className="min-w-0 flex-1 truncate text-left text-[11.5px] font-medium text-silver-200 transition hover:text-white"
                      aria-pressed={selected}
                      title={`Show reviews for ${item.label}`}
                    >
                      {item.label}
                      {item.custom ? (
                        <span className="ml-1.5 rounded border border-amber-400/30 bg-amber-400/10 px-1 py-0.5 text-[8.5px] font-semibold uppercase tracking-wide text-amber-200">
                          Custom
                        </span>
                      ) : null}
                      {!item.active ? (
                        <span className="ml-1.5 text-[9px] uppercase tracking-wide text-silver-600">hidden</span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedCategory((current) => (current === item.label ? "" : item.label))
                      }
                      className={clsx(
                        "inline-flex min-h-[28px] items-center rounded-md border px-2 text-[10px] font-semibold transition",
                        selected
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                          : "border-white/12 text-silver-300 hover:text-white"
                      )}
                    >
                      {selected ? "Showing reviews" : "View reviews"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(item.id);
                        setEditLabel(item.label);
                      }}
                      aria-label={`Rename ${item.label}`}
                      className="inline-flex min-h-[28px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10px] font-semibold text-silver-300 transition hover:text-white"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggle(item)}
                      disabled={busy === item.id}
                      className="inline-flex min-h-[28px] items-center rounded-md border border-white/12 px-2 text-[10px] font-semibold text-silver-300 transition hover:text-white disabled:opacity-50"
                    >
                      {item.active ? "Hide" : "Show"}
                    </button>
                    <button
                      type="button"
                      onClick={() => void remove(item)}
                      disabled={busy === item.id}
                      aria-label={`Delete ${item.label}`}
                      className="inline-flex min-h-[28px] items-center rounded-md border border-red-400/25 px-2 text-[10px] font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      <div className="mt-4 rounded-xl border border-white/10 bg-ink-950/40 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-silver-400">
              Reviews in category
            </p>
            <p className="mt-0.5 text-[10.5px] text-silver-500">
              {selectedCategory
                ? `Showing reviews users gave for "${selectedCategory}".`
                : "Select a category above to see the reviews users gave in it."}
            </p>
          </div>
          {selectedCategory ? (
            <span className="ml-auto rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
              {categoryTotal} review{categoryTotal === 1 ? "" : "s"}
            </span>
          ) : null}
        </div>

        {selectedCategory ? (
          <div className="mt-3">
            {reviewsLoading ? (
              <p className="flex items-center gap-2 text-[11.5px] text-silver-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" aria-hidden="true" /> Loading reviews...
              </p>
            ) : reviewsError ? (
              <p className="rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-300">{reviewsError}</p>
            ) : categoryReviews.length === 0 ? (
              <p className="rounded-lg border border-dashed border-white/12 p-3 text-[11.5px] text-silver-500">
                No reviews received in "{selectedCategory}" yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {categoryReviews.map((row) => (
                  <li key={row.id} className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex min-w-0 items-start gap-2">
                        <BusinessLogo
                          logo={restaurantsById.get(row.businessId)?.logo}
                          name={row.businessName}
                          className="mt-0.5 h-6 w-6 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[9px] font-bold uppercase text-silver-300"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[11.5px] font-semibold text-white">{row.businessName}</p>
                          <p className="truncate text-[10px] text-silver-500">
                            {(row.customerName || "Anonymous")} · {formatWhen(row.ts)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 text-[10px]">
                        {row.rating ? (
                          <span className="inline-flex items-center gap-0.5 text-amber-300">
                            {row.rating}
                            <Star className="h-3 w-3 fill-amber-300" aria-hidden="true" />
                          </span>
                        ) : null}
                        <span className={row.posted ? "text-emerald-300" : "text-silver-500"}>
                          {row.posted ? "Posted" : "Not posted"}
                        </span>
                      </div>
                    </div>
                    <p className="mt-1.5 whitespace-pre-wrap text-[11px] leading-relaxed text-silver-300">
                      {row.review || "No text — rating only."}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}

