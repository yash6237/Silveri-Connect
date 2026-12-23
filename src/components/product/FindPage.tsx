import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  Clock,
  Loader2,
  LocateFixed,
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
import { BusinessLogo } from "./BusinessLogo";
import { RatingBadge } from "./RatingBadge";
import {
  distanceKm,
  formatDistance,
  requestLocation,
  storePlace,
} from "../../lib/store";
import { usePageMeta } from "../../lib/meta";
import { searchPublic, type SearchPayload } from "../../lib/app-api";

const SORTS = [
  { id: "rating", label: "Best rated" },
  { id: "reviews", label: "Most reviewed" },
  { id: "nearest", label: "Nearest" },
  { id: "name", label: "A–Z" },
] as const;

type SortId = (typeof SORTS)[number]["id"];

const RECENTS_KEY = "silveri_recent_searches";
const RECENTS_MAX = 6;

function readRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const list = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    return list.filter((item): item is string => typeof item === "string").slice(0, RECENTS_MAX);
  } catch {
    return [];
  }
}

function writeRecents(list: string[]): void {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(list.slice(0, RECENTS_MAX)));
  } catch {
    /* private mode — the page still works, it just forgets */
  }
}

/**
 * The directory: type a brand, an outlet, an area or a city.
 *
 * It answers the two questions a chain guest actually has — "how many outlets
 * does this brand have?" and "which one am I at?" — and never invents a score:
 * a store with no stars yet says "No ratings yet".
 *
 * Recent searches and "Nearest" are stored/located in the browser only; the
 * page never sends a guest's position to the server.
 */
export function FindPage({ initialQuery = "", initialSort = "rating" }: { initialQuery?: string; initialSort?: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [sort, setSort] = useState<SortId>(
    (SORTS.find((item) => item.id === initialSort)?.id ?? "rating") as SortId
  );
  const [data, setData] = useState<SearchPayload | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [geo, setGeo] = useState<"idle" | "asking" | "denied">("idle");
  const inputRef = useRef<HTMLInputElement | null>(null);

  usePageMeta({
    title: "Find a store | Silveri Connect",
    description:
      "Search every brand and outlet on Silveri Connect. Real ratings per outlet, its own review, menu and queue link, and a clear “No ratings yet” when nobody has rated it.",
    path: "/find",
  });

  const load = useCallback(
    async (q: string, order: SortId) => {
      setState((prev) => (prev === "ready" ? "ready" : "loading"));
      try {
        // "Nearest" is ranked in the browser, because that is where the
        // position lives — the server only ever gets the text query.
        const result = await searchPublic(q, order === "nearest" ? "rating" : order);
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

  useEffect(() => {
    setRecents(readRecents());
  }, []);

  // "/" focuses the box, the way every search-heavy site behaves.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      const typing =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (typing) return;
      event.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rememberQuery = useCallback((value: string) => {
    const clean = value.trim();
    if (clean.length < 2) return;
    setRecents((prev) => {
      const next = [
        clean,
        ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase()),
      ].slice(0, RECENTS_MAX);
      writeRecents(next);
      return next;
    });
  }, []);

  const enableNearest = async () => {
    if (sort === "nearest" && coords) return;
    if (coords) {
      setSort("nearest");
      return;
    }
    setGeo("asking");
    const point = await requestLocation();
    if (!point) {
      setGeo("denied");
      return;
    }
    setCoords(point);
    setGeo("idle");
    setSort("nearest");
  };

  const brands = data?.brands ?? [];
  const stores = data?.stores ?? [];
  const totals = data?.totals;

  const cities = useMemo(() => {
    const set = new Set<string>();
    for (const brand of brands) {
      for (const city of brand.cities) {
        const clean = (city || "").trim();
        if (clean) set.add(clean);
      }
    }
    return [...set].slice(0, 8);
  }, [brands]);

  const shownStores = useMemo(() => {
    if (sort !== "nearest" || !coords) return stores;
    const withDistance = stores.map((store) => ({
      store,
      km: distanceKm(coords, store.geo ?? {}),
    }));
    withDistance.sort((a, b) => {
      const da = a.km ?? Number.POSITIVE_INFINITY;
      const db = b.km ?? Number.POSITIVE_INFINITY;
      if (da !== db) return da - db;
      return (b.store.rating.avg ?? 0) - (a.store.rating.avg ?? 0);
    });
    return withDistance.map((row) => row.store);
  }, [stores, sort, coords]);

  const distanceFor = useCallback(
    (store: (typeof stores)[number]) => {
      if (!coords) return null;
      const km = distanceKm(coords, store.geo ?? {});
      return km == null ? null : formatDistance(km);
    },
    [coords]
  );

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
          Find any brand's outlet.
        </h1>
        <p className="mt-2 text-[12.5px] leading-relaxed text-silver-400">
          Type a brand, an outlet, an area or a city. The brand comes first, then all of its
          outlets, and every outlet's real score from the reviews on this site. An outlet nobody
          has rated yet says <span className="text-silver-300">No ratings yet</span> — never a
          made-up score.
        </p>

        <form
          className="mt-5 rounded-2xl border border-amber-500/25 bg-amber-500/[0.05] p-2"
          onSubmit={(event) => {
            event.preventDefault();
            rememberQuery(query);
          }}
          role="search"
        >
          <div className="flex items-center gap-2 rounded-xl bg-ink-950/80 px-3">
            <Search className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onBlur={(event) => rememberQuery(event.target.value)}
              placeholder="Search a brand, outlet, area or city"
              aria-label="Search brands and outlets"
              autoComplete="off"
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
            ) : (
              <kbd
                className="hidden shrink-0 rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9.5px] text-silver-500 sm:block"
                aria-hidden="true"
              >
                /
              </kbd>
            )}
          </div>
        </form>

        {!query.trim() ? (
          <div className="mt-3 space-y-2">
            {recents.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-600">
                  <Clock className="h-3 w-3" aria-hidden="true" /> Recent
                </span>
                {recents.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.02]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setQuery(item);
                        inputRef.current?.focus();
                      }}
                      className="min-h-[28px] py-1 pl-2.5 pr-1.5 text-[11px] font-medium text-silver-300 transition hover:text-amber-300"
                    >
                      {item}
                    </button>
                    <button
                      type="button"
                      aria-label={`Remove "${item}" from recent searches`}
                      onClick={() => {
                        setRecents((prev) => {
                          const next = prev.filter((value) => value !== item);
                          writeRecents(next);
                          return next;
                        });
                      }}
                      className="grid h-6 w-5 place-items-center text-silver-600 transition hover:text-silver-300"
                    >
                      <X className="h-2.5 w-2.5" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {cities.length ? (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-600">
                  Cities
                </span>
                {cities.map((city) => (
                  <button
                    key={city}
                    type="button"
                    onClick={() => {
                      setQuery(city);
                      rememberQuery(city);
                    }}
                    className="inline-flex min-h-[28px] items-center gap-1 rounded-full border border-white/10 bg-white/[0.02] px-2.5 text-[11px] font-medium text-silver-300 transition hover:border-amber-500/40 hover:text-amber-300"
                  >
                    <MapPin className="h-2.5 w-2.5" aria-hidden="true" /> {city}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {SORTS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === "nearest") void enableNearest();
                  else setSort(item.id);
                }}
                aria-pressed={sort === item.id}
                className={clsx(
                  "inline-flex min-h-[32px] items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold transition",
                  sort === item.id
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                    : "border-white/10 bg-white/[0.02] text-silver-400 hover:border-white/20 hover:text-silver-200"
                )}
              >
                {item.id === "rating" ? <Star className="h-3 w-3" aria-hidden="true" /> : null}
                {item.id === "nearest" ? (
                  <LocateFixed
                    className={clsx("h-3 w-3", geo === "asking" && "animate-pulse")}
                    aria-hidden="true"
                  />
                ) : null}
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

        {geo === "denied" ? (
          <p className="mt-2 text-[10.5px] leading-relaxed text-silver-500">
            Location is off, so outlets can't be sorted by distance. Turn it on for this site and
            tap Nearest again.
          </p>
        ) : null}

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
            <p className="text-[13px] font-semibold text-white">Nothing matched</p>
            <p className="mt-1 text-[12px] text-silver-400">
              No brand or outlet matched "{data?.query}". Check the spelling, or try a city name.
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
                    onClick={() => rememberQuery(query || brand.name)}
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

        {shownStores.length ? (
          <section className="mt-6">
            <h2 className="text-[11px] font-bold uppercase tracking-[0.16em] text-silver-500">
              Outlets
            </h2>
            <ul className="mt-2 space-y-2">
              {shownStores.map((store) => {
                const distance = distanceFor(store);
                return (
                  <li
                    key={store.id}
                    className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5 transition hover:border-white/20"
                  >
                    <div className="flex items-start gap-3">
                      <BusinessLogo
                        logo={store.logo}
                        name={store.name}
                        fallback={<MapPin className="h-4 w-4" aria-hidden="true" />}
                        className="mt-0.5 h-9 w-9 shrink-0 rounded-xl border border-white/10 bg-white/[0.03] text-[11px] font-bold uppercase text-amber-300"
                      />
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
                          {distance ? <span className="text-amber-300/80">{distance} · </span> : null}
                          {store.hours ? <span>{store.hours} · </span> : null}
                          <span className="font-mono text-[9.5px]">/{store.storeCode}</span>
                        </p>
                      </div>
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                      <a
                        href={store.links.review}
                        onClick={() => rememberQuery(query || store.brandName || store.name)}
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
          Ratings come only from the review pages on this site. Every outlet has its own link and
          its own score. Recent searches stay on this device.
        </p>
      </div>
    </ProductShell>
  );
}
