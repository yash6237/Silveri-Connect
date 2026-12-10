import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Loader2,
  MapPin,
  Search,
  Star,
  Store as StoreIcon,
  UtensilsCrossed,
  Users,
  X,
} from "lucide-react";
import clsx from "clsx";
import { ProductShell } from "./ProductShell";
import { RatingBadge } from "./RatingBadge";
import { storePlace } from "../../lib/store";
import { searchPublic, type SearchPayload } from "../../lib/app-api";

const SORTS = [
  { id: "rating", label: "Best rated" },
  { id: "reviews", label: "Most reviewed" },
  { id: "name", label: "A–Z" },
] as const;

type SortId = (typeof SORTS)[number]["id"];

/**
 * The directory: type a brand, an outlet, an area or a city.
 *
 * It answers the two questions a chain guest actually has — "how many outlets
 * does this brand have?" and "which one am I at?" — and never invents a score:
 * a store with no stars yet says "No ratings yet".
 */
export function FindPage({ initialQuery = "", initialSort = "rating" }: { initialQuery?: string; initialSort?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<SortId>(
    (SORTS.find((item) => item.id === initialSort)?.id ?? "rating") as SortId
  );
  const [data, setData] = useState<SearchPayload | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const inputRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(
    async (q: string, order: SortId) => {
      setState((prev) => (prev === "ready" ? "ready" : "loading"));
      try {
        const result = await searchPublic(q, order);
        setData(result);
        setState("ready");
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Search failed.");
        setState("error");
      }
    },
    []
  );

  // Debounced so typing "amazon" is one request, not six.
  useEffect(() => {
    const timer = setTimeout(() => void load(query.trim(), sort), 220);
    return () => clearTimeout(timer);
  }, [query, sort, load]);

  // Keep the URL shareable: /find?q=amazon&sort=rating
  useEffect(() => {
    const params = new URLSearchParams();
    if (query.trim()) params.set("q", query.trim());
    if (sort !== "rating") params.set("sort", sort);
    const next = `/find${params.toString() ? `?${params.toString()}` : ""}`;
    window.history.replaceState(null, "", next);
  }, [query, sort]);

  const brands = data?.brands ?? [];
  const stores = data?.stores ?? [];
  const totals = data?.totals;

  const headline = useMemo(() => {
    if (!data) return "";
    if (!data.query) return `${totals?.brands ?? 0} brands · ${totals?.stores ?? 0} outlets`;
    return `${totals?.brands ?? 0} brand${totals?.brands === 1 ? "" : "s"} · ${
      totals?.stores ?? 0
    } outlet${totals?.stores === 1 ? "" : "s"} match "${data.query}"`;
  }, [data, totals]);

  return (
    <ProductShell maxWidth="max-w-3xl" label="Find a store">
      <div className="mx-auto w-full max-w-2xl">
        <p className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-amber-300">
          <Search className="h-3 w-3" aria-hidden="true" /> Store finder
        </p>
        <h1 className="mt-3 text-[24px] font-semibold leading-tight tracking-tight text-white sm:text-[30px]">
          Kisi bhi brand ka outlet dhoondo.
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-silver-400">
          Brand, outlet, area ya city — kuch bhi type karo. Pehle brand dikhega, uske saare
          outlets, aur har outlet ki asli rating is site ke reviews se. Jis outlet pe abhi tak
          kisi ne star nahi diya, wahan <span className="text-silver-300">No ratings yet</span>{" "}
          likha aayega — jhoothi rating kabhi nahi.
        </p>

        <div className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-500/[0.05] p-2">
          <div className="flex items-center gap-2 rounded-xl bg-ink-950/80 px-3">
            <Search className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search a brand, outlet, area or city"
              aria-label="Search brands and outlets"
              className="min-h-[46px] w-full bg-transparent text-[13.5px] text-white placeholder:text-silver-600 focus:outline-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-silver-500 transition hover:bg-white/[0.06] hover:text-silver-200"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {SORTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSort(item.id)}
                aria-pressed={sort === item.id}
                className={clsx(
                  "inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition",
                  sort === item.id
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                    : "border-white/10 bg-white/[0.02] text-silver-400 hover:border-white/20 hover:text-silver-200"
                )}
              >
                {item.id === "rating" ? <Star className="h-3 w-3" aria-hidden="true" /> : null}
                {item.label}
              </button>
            ))}
          </div>
          {state === "ready" ? (
            <span className="text-[10.5px] text-silver-500">
              {totals?.rated ?? 0} of {totals?.stores ?? 0} outlets rated
            </span>
          ) : null}
        </div>

        {state === "error" ? (
          <div className="mt-5 rounded-2xl border border-red-500/25 bg-red-500/[0.07] p-4 text-[12px] text-red-300">
            {error}
          </div>
        ) : null}

        {state === "loading" && !data ? (
          <div className="mt-5 flex items-center gap-2 rounded-2xl border border-white/10 bg-ink-900/60 p-4 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Searching…
          </div>
        ) : null}

        {state === "ready" && totals?.brands === 0 && totals?.stores === 0 ? (
          <div className="mt-5 rounded-2xl border border-white/10 bg-ink-900/60 p-5 text-center">
            <p className="text-[13px] font-semibold text-white">Kuch nahi mila</p>
            <p className="mt-1 text-[12px] text-silver-400">
              "{data?.query}" se koi brand ya outlet match nahi hua. Spelling check karo, ya city
              ka naam try karo.
            </p>
          </div>
        ) : null}

        {brands.length ? (
          <section className="mt-6">
            <div className="flex items-baseline justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-silver-500">
                Brands
              </h2>
              <span className="text-[10.5px] text-silver-600">{headline}</span>
            </div>
            <ul className="mt-2 space-y-2">
              {brands.map((brand) => (
                <li key={brand.id}>
                  <a
                    href={`/b/${encodeURIComponent(brand.id)}`}
                    className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-ink-900/60 p-3.5 transition hover:border-amber-500/40 hover:bg-ink-900"
                  >
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
                      <StoreIcon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="truncate text-[13.5px] font-semibold text-white">{brand.name}</p>
                        <RatingBadge rating={brand.rating} />
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-silver-500">
                        {brand.storeCount} outlet{brand.storeCount === 1 ? "" : "s"}
                        {brand.cities.length ? ` · ${brand.cities.join(", ")}` : ""}
                      </p>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-amber-300/80 transition group-hover:text-amber-300">
                      Outlets <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {stores.length ? (
          <section className="mt-6">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-silver-500">
              Outlets
            </h2>
            <ul className="mt-2 space-y-2">
              {stores.map((store) => {
                return (
                  <li
                    key={store.id}
                    className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5 transition hover:border-white/20"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
                        <MapPin className="h-4 w-4" aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="truncate text-[13px] font-semibold text-white">{store.name}</p>
                          <RatingBadge rating={store.rating} />
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-silver-500">
                          {[store.brandName, storePlace(store) || store.address]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                        <p className="mt-1 text-[10px] text-silver-600">
                          {store.hours ? <span>{store.hours} · </span> : null}
                          <span className="font-mono text-[9.5px]">/{store.storeCode}</span>
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <a
                        href={store.links.review}
                        className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
                      >
                        <Star className="h-3 w-3" aria-hidden="true" /> Review
                      </a>
                      {store.modules?.menu ? (
                        <a
                          href={store.links.menu}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
                        >
                          <UtensilsCrossed className="h-3 w-3" aria-hidden="true" /> Menu
                        </a>
                      ) : null}
                      {store.modules?.queue ? (
                        <a
                          href={store.links.queue}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 px-2.5 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
                        >
                          <Users className="h-3 w-3" aria-hidden="true" /> Queue
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <p className="mt-6 text-center text-[10px] leading-relaxed text-silver-600">
          Ratings sirf is site ke review pages se aati hain. Har outlet ka apna link aur apna
          score hota hai.
        </p>
      </div>
    </ProductShell>
  );
}
