import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Clock,
  LocateFixed,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Star,
  Store as StoreIcon,
} from "lucide-react";
import clsx from "clsx";
import {
  getPublicBrand,
  type PublicBrandPayload,
  type StoreInfo,
} from "../../lib/app-api";
import {
  distanceKm,
  formatDistance,
  getLastStore,
  locationPermission,
  requestLocation,
  storeLabel,
  storePlace,
} from "../../lib/store";
import { ProductShell } from "./ProductShell";
import { RatingBadge } from "./RatingBadge";
import { ShareButton } from "./ShareButton";
import { usePageMeta } from "../../lib/meta";

type Purpose = "review" | "menu" | "queue";

const PURPOSE_LABEL: Record<Purpose, string> = {
  review: "Review",
  menu: "Menu",
  queue: "Queue",
};

const PURPOSE_TITLE: Record<Purpose, string> = {
  review: "Which store are you reviewing?",
  menu: "Which store's menu?",
  queue: "Which store's queue?",
};

const ORDERS = [
  { id: "nearest", label: "Nearest" },
  { id: "rating", label: "Best rated" },
  { id: "reviews", label: "Most reviewed" },
] as const;

const ACTION_LABEL: Record<Purpose, string> = {
  review: "Review this store",
  menu: "Open this menu",
  queue: "Join this queue",
};

type Coords = { lat: number; lng: number };

function StoreRow({
  store,
  purpose,
  distance,
  nearest,
  highlighted,
  current,
}: {
  store: StoreInfo & { links: { review: string; menu: string; queue: string; brand: string } };
  purpose: Purpose;
  distance: number | null;
  nearest: boolean;
  highlighted: boolean;
  current: boolean;
}) {
  const href = store.links[purpose];
  const others = (["review", "menu", "queue"] as Purpose[]).filter((item) => {
    if (item === purpose) return false;
    if (item === "review") return Boolean(store.modules?.review);
    if (item === "menu") return Boolean(store.modules?.menu);
    return Boolean(store.modules?.queue);
  });
  return (
    <li
      className={clsx(
        "rounded-2xl border p-3.5 transition",
        highlighted
          ? "border-amber-500/60 bg-amber-500/[0.10] ring-2 ring-amber-500/25"
          : "border-white/10 bg-ink-900/60 hover:border-white/20"
      )}
    >
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.03] text-amber-300">
          <StoreIcon className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="truncate text-[13px] font-semibold text-white">{store.name}</p>
            <RatingBadge rating={store.rating} />
            {current ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-400 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-ink-950">
                <span className="h-1.5 w-1.5 rounded-full bg-ink-950" aria-hidden="true" />
                You&apos;re here
              </span>
            ) : null}
            {nearest ? (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-emerald-300">
                <Navigation className="h-2.5 w-2.5" aria-hidden="true" /> Nearest
              </span>
            ) : null}
            {store.queueOpen === false ? (
              <span className="rounded-full border border-white/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-silver-500">
                Queue paused
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 truncate text-[11px] text-silver-500">
            {[storePlace(store) || store.address, store.storeNumber ? `#${store.storeNumber}` : ""]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-silver-600">
            {store.hours ? (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" /> {store.hours}
              </span>
            ) : null}
            {distance != null ? (
              <span className="inline-flex items-center gap-1 text-silver-400">
                <MapPin className="h-2.5 w-2.5" aria-hidden="true" /> {formatDistance(distance)} away
              </span>
            ) : null}
            {store.storeCode ? (
              <span className="font-mono text-[9.5px] text-silver-600">/{store.storeCode}</span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <a
          href={href}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          {ACTION_LABEL[purpose]}
        </a>
        {others.map((item) => (
          <a
            key={item}
            href={store.links[item]}
            className="inline-flex min-h-[36px] items-center rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
          >
            {PURPOSE_LABEL[item]}
          </a>
        ))}
      </div>
    </li>
  );
}

export function BrandFinderPage({
  brandId,
  purpose = "review",
  currentStoreCode = "",
}: {
  brandId: string;
  purpose?: Purpose;
  currentStoreCode?: string;
}) {
  const [data, setData] = useState<PublicBrandPayload | null>(null);
  const [step, setStep] = useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = useState("");
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  const [geoState, setGeoState] = useState<"unknown" | "prompt" | "denied" | "done">("unknown");
  const [showAll, setShowAll] = useState(false);
  const [order, setOrder] = useState<"nearest" | "rating" | "reviews">("nearest");

  const load = useCallback(async () => {
    setStep("loading");
    setError("");
    try {
      const result = await getPublicBrand(brandId);
      setData(result);
      setStep("ready");
    } catch (err) {
      setError(err instanceof Error ? err.message : "This brand was not found.");
      setStep("error");
    }
  }, [brandId]);

  useEffect(() => {
    void load();
  }, [load]);

  const locate = useCallback(async () => {
    setLocating(true);
    const found = await requestLocation();
    setLocating(false);
    setGeoState(found ? "done" : "denied");
    if (found) setCoords(found);
    return found;
  }, []);

  // If the guest already allowed location on this device, resolve the nearest
  // store without another permission prompt. Otherwise wait for a tap.
  useEffect(() => {
    let alive = true;
    (async () => {
      const state = await locationPermission();
      if (!alive) return;
      if (state === "granted") {
        setGeoState("done");
        const found = await requestLocation();
        if (alive && found) setCoords(found);
      } else {
        setGeoState(state === "denied" ? "denied" : "prompt");
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  const stores = data?.stores ?? [];
  const last = useMemo(() => getLastStore(brandId) || getLastStore(), [brandId]);

  const ranked = useMemo(() => {
    const rows = stores.map((store) => ({
      store,
      distance: coords ? distanceKm(coords, store.geo ?? {}) : null,
    }));
    const byName = (a: (typeof rows)[number], b: (typeof rows)[number]) =>
      storeLabel(a.store).localeCompare(storeLabel(b.store));

    if (order === "rating") {
      // An outlet with no stars sinks to the bottom: "No ratings yet" is not a
      // 0-star score, and it should never be ranked as one.
      rows.sort(
        (a, b) =>
          Number((b.store.rating?.count ?? 0) > 0) - Number((a.store.rating?.count ?? 0) > 0) ||
          (b.store.rating?.avg ?? 0) - (a.store.rating?.avg ?? 0) ||
          (b.store.rating?.count ?? 0) - (a.store.rating?.count ?? 0) ||
          byName(a, b)
      );
    } else if (order === "reviews") {
      rows.sort(
        (a, b) => (b.store.rating?.count ?? 0) - (a.store.rating?.count ?? 0) || byName(a, b)
      );
    } else {
      rows.sort((a, b) => {
        if (a.distance != null && b.distance != null) return a.distance - b.distance;
        if (a.distance != null) return -1;
        if (b.distance != null) return 1;
        return byName(a, b);
      });
    }
    return rows;
  }, [stores, coords, order]);

  const nearestKm = ranked.find((row) => row.distance != null)?.distance ?? null;
  const visible = showAll ? ranked : ranked.slice(0, 8);
  const brandName = data?.brand.name || brandId;

  usePageMeta({
    title: data
      ? `${brandName} — ${stores.length} ${stores.length === 1 ? "store" : "stores"} | Silveri Connect`
      : "Store finder | Silveri Connect",
    description: data
      ? `Find the ${brandName} outlet you are at, see that outlet's own rating, and open its review, menu or queue page. ${stores.length} ${
          stores.length === 1 ? "store" : "stores"
        } listed.`
      : undefined,
    path: `/b/${encodeURIComponent(brandId)}`,
  });

  if (step !== "ready" || !data) {
    return (
      <ProductShell maxWidth="max-w-lg" label="Stores">
        <div className="mx-auto mt-10 w-full max-w-md">
          {step === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Finding the stores…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">Brand not found</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This store list link may be old."}
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  type="button"
                  onClick={() => void load()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                </button>
                <a
                  href="/"
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-3.5 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Home
                </a>
              </div>
            </div>
          )}
        </div>
      </ProductShell>
    );
  }

  return (
    <ProductShell maxWidth="max-w-lg" label="Store finder">
      <div className="mx-auto w-full max-w-lg">
        <a
          href="/find"
          className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
        >
          <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> All brands
        </a>

        <div className="mt-2 rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-amber-400/90">
              {brandName} · {stores.length} {stores.length === 1 ? "store" : "stores"}
            </p>
            <RatingBadge rating={data.brand.rating} size="md" />
            <ShareButton
              className="ml-auto"
              title={`${brandName} stores`}
              text={`All ${brandName} outlets with each store's own rating.`}
            />
          </div>
          <h1 className="mt-1 font-display text-xl font-semibold text-white">
            {PURPOSE_TITLE[purpose]}
          </h1>
          <p className="mt-1 text-[12px] leading-relaxed text-silver-500">
            Pick the outlet you are at. We never guess silently — the store name stays on the page
            and you can change it anytime.
          </p>

          {last ? (
            <div className="mt-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300/90">
                Back again?
              </p>
              <p className="mt-1 text-[12px] text-silver-200">
                Last time you were at <strong className="text-white">{last.name}</strong>
                {storePlace(last) ? <span className="text-silver-400"> · {storePlace(last)}</span> : null}
              </p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <a
                  href={storeLinkFor(last, purpose)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" /> Continue at this store
                </a>
                <span className="inline-flex min-h-[36px] items-center text-[10.5px] text-silver-500">
                  or pick another below
                </span>
              </div>
            </div>
          ) : null}

          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void locate()}
              disabled={locating}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300 disabled:opacity-60"
            >
              {locating ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {locating ? "Locating…" : coords ? "Update my location" : "Use my location"}
            </button>
            {nearestKm != null ? (
              <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-300">
                <Navigation className="h-3 w-3" aria-hidden="true" />
                {nearestKm <= 0.3
                  ? "You are at the nearest store"
                  : `Closest store is ${formatDistance(nearestKm)} away`}
              </span>
            ) : geoState === "denied" ? (
              <span className="text-[10.5px] text-silver-500">
                Location off — pick a store below.
              </span>
            ) : geoState === "prompt" ? (
              <span className="text-[10.5px] text-silver-500">
                Optional: share location to sort by distance.
              </span>
            ) : null}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-600">
              Sort
            </span>
            {ORDERS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setOrder(item.id)}
                aria-pressed={order === item.id}
                className={clsx(
                  "inline-flex min-h-[30px] items-center gap-1 rounded-full border px-2.5 text-[10.5px] font-semibold transition",
                  order === item.id
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-300"
                    : "border-white/10 bg-white/[0.02] text-silver-400 hover:border-white/20 hover:text-silver-200"
                )}
              >
                {item.id === "rating" ? <Star className="h-2.5 w-2.5" aria-hidden="true" /> : null}
                {item.label}
              </button>
            ))}
          </div>

          <ul className="mt-3 space-y-2">
            {visible.map(({ store, distance }) => (
              <StoreRow
                key={store.id}
                store={store}
                purpose={purpose}
                distance={distance}
                nearest={nearestKm != null && distance != null && distance === nearestKm}
                current={Boolean(currentStoreCode && store.storeCode === currentStoreCode)}
                highlighted={
                  Boolean(currentStoreCode && store.storeCode === currentStoreCode) ||
                  Boolean(last && store.storeCode === last.storeCode)
                }
              />
            ))}
          </ul>

          {ranked.length > visible.length ? (
            <button
              type="button"
              onClick={() => setShowAll(true)}
              className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl border border-white/10 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              Show all {ranked.length} stores
            </button>
          ) : null}
        </div>

        <p className="mt-4 text-center text-[10px] leading-relaxed text-silver-600">
          Store links never expire. Every outlet has its own review, menu and queue link.
        </p>
      </div>
    </ProductShell>
  );
}

/** Local helper so the "continue" button does not depend on the row links. */
function storeLinkFor(
  store: { slug: string; storeCode?: string; id: string },
  purpose: Purpose
): string {
  const page = purpose === "review" ? "review" : purpose === "menu" ? "menu" : "queue";
  const base = `/${page}/${encodeURIComponent(store.storeCode || store.slug)}`;
  return purpose === "review" && store.id ? `${base}?b=${encodeURIComponent(store.id)}` : base;
}
