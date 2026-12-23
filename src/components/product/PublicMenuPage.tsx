import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Leaf,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShoppingBag,
  ThumbsDown,
  ThumbsUp,
  UtensilsCrossed,
  X,
} from "lucide-react";
import clsx from "clsx";
import { getPublicMenu, placeOrder, recordEvent, type MenuItem, type MenuPayload } from "../../lib/app-api";
import { rememberStore, storePlace } from "../../lib/store";
import { isFeatureDisabled } from "../../lib/entitlements";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { BusinessLogo } from "./BusinessLogo";
import { StoreIdentity } from "./StoreIdentity";
import { ShareButton } from "./ShareButton";

type Step = "loading" | "error" | "ready";

// Demo previews live under the preview store code, but events must keep the
// demo slug so the server can recognise and discard them without a lookup.
function eventSlugFor(restaurant: Pick<MenuPayload["restaurant"], "id" | "slug" | "storeCode">, fallback: string): string {
  if (restaurant.id === "demo_business" || fallback === "silveri-demo") return fallback;
  return restaurant.storeCode || restaurant.slug || fallback;
}

function priceNumber(value: string): number {
  const match = String(value || "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

function DietDot({ diet }: { diet?: MenuItem["diet"] }) {
  if (diet !== "veg" && diet !== "nonveg") return null;
  return (
    <span
      title={diet === "veg" ? "Vegetarian" : "Non-vegetarian"}
      className={clsx(
        "inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border",
        diet === "veg" ? "border-emerald-500" : "border-red-500"
      )}
    >
      <span
        className={clsx("h-1.5 w-1.5 rounded-full", diet === "veg" ? "bg-emerald-400" : "bg-red-400")}
        aria-hidden="true"
      />
    </span>
  );
}

export function PublicMenuPage({ slug }: { slug: string }) {
  const [step, setStep] = useState<Step>("loading");
  const [data, setData] = useState<MenuPayload | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [activeSection, setActiveSection] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [orderError, setOrderError] = useState("");
  const [placed, setPlaced] = useState<{ id: string; total: number } | null>(null);
  const [easeChoice, setEaseChoice] = useState<"" | "easy" | "hard">("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const menuViewLogged = useRef("");

  const load = async () => {
    setStep("loading");
    setError("");
    try {
      const result = await getPublicMenu(slug);
      setData(result);
      rememberStore(result.restaurant);
      setStep("ready");
      if (menuViewLogged.current !== result.restaurant.id) {
        menuViewLogged.current = result.restaurant.id;
        void recordEvent({
          slug: eventSlugFor(result.restaurant, slug),
          restaurantId: result.restaurant.id,
          brandId: result.restaurant.brandId,
          type: "menu_view",
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "This menu is unavailable.");
      setStep("error");
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (!cartOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setCartOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cartOpen]);

  const place = data ? storePlace(data.restaurant) : "";
  const menuPath = data
    ? `/m/${encodeURIComponent(data.restaurant.storeCode || data.restaurant.slug)}`
    : `/menu/${encodeURIComponent(slug)}`;

  usePageMeta({
    title: data
      ? `${data.restaurant.name} — menu${place ? `, ${place}` : ""} | Silveri Connect`
      : "Digital menu | Silveri Connect",
    description: data
      ? `The live menu for ${data.restaurant.name}${place ? ` in ${place}` : ""}. ${
          (data.sections ?? []).length
        } sections, prices included, always the current version.`
      : undefined,
    path: menuPath,
    jsonLd: data
      ? localBusinessJsonLd({
          name: data.restaurant.name,
          url: menuPath,
          address: data.restaurant.address,
          phone: data.restaurant.phone,
          rating: data.restaurant.rating,
        })
      : undefined,
  });

  const menuStats = useMemo(() => {
    const all = (data?.sections ?? [])
      .map((section) => ({
        ...section,
        items: (section.items ?? []).filter((item) => item.active !== false),
      }))
      .filter((section) => section.items.length > 0);
    const items = all.flatMap((section) => section.items);
    return {
      sections: all,
      total: items.length,
      hasVeg: items.some((item) => item.diet === "veg"),
      hasNonVeg: items.some((item) => item.diet !== "veg"),
    };
  }, [data]);

  // A long menu is unusable on a phone without a filter. Search matches the
  // item name and its description, and keeps each match under its own section.
  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = menuStats.sections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          if (vegOnly && item.diet !== "veg") return false;
          if (!q) return true;
          return `${item.name} ${item.description ?? ""}`.toLowerCase().includes(q);
        }),
      }))
      .filter((section) => section.items.length > 0);
    return {
      all: filtered,
      total: menuStats.total,
      shown: filtered.reduce((sum, section) => sum + section.items.length, 0),
    };
  }, [menuStats, query, vegOnly]);

  const catalogue = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const section of data?.sections ?? []) {
      for (const item of section.items ?? []) {
        if (item.active !== false) map.set(item.id, item);
      }
    }
    return map;
  }, [data]);

  const cartLines = useMemo(
    () =>
      Object.entries(cart)
        .map(([id, qty]) => {
          const item = catalogue.get(id);
          if (!item || qty <= 0) return null;
          return { item, qty, lineTotal: priceNumber(item.price) * qty };
        })
        .filter(Boolean) as Array<{ item: MenuItem; qty: number; lineTotal: number }>,
    [cart, catalogue]
  );

  const cartCount = cartLines.reduce((sum, line) => sum + line.qty, 0);
  const cartTotal = cartLines.reduce((sum, line) => sum + line.lineTotal, 0);

  const addItem = (item: MenuItem) => {
    setCart((current) => ({ ...current, [item.id]: Math.min(50, (current[item.id] || 0) + 1) }));
    setPlaced(null);
  };

  const setQty = (id: string, qty: number) => {
    setCart((current) => {
      const next = { ...current };
      if (qty <= 0) delete next[id];
      else next[id] = Math.min(50, qty);
      return next;
    });
  };

  const submitOrder = async () => {
    if (!data || cartLines.length === 0 || placing) return;
    setPlacing(true);
    setOrderError("");
    setEaseChoice("");
    try {
      const result = await placeOrder({
        slug: data.restaurant.storeCode || data.restaurant.slug,
        restaurantId: data.restaurant.id,
        items: cartLines.map((line) => ({ id: line.item.id, qty: line.qty })),
        name: name.trim(),
        phone: phone.trim(),
        note: note.trim(),
      });
      setPlaced({ id: result.order.id, total: result.order.total });
      void recordEvent({
        slug: eventSlugFor(data.restaurant, slug),
        restaurantId: data.restaurant.id,
        type: "order",
      });
      setCart({});
      setNote("");
    } catch (err) {
      setOrderError(err instanceof Error ? err.message : "Could not place the order.");
    } finally {
      setPlacing(false);
    }
  };

  if (step !== "ready" || !data) {
    return (
      <ProductShell maxWidth="max-w-md" label="Menu">
        <div className="mx-auto w-full max-w-md">
          {step === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Opening the menu…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">
                {isFeatureDisabled(error) ? "Feature unavailable" : "Menu unavailable"}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This QR code may be old or the business was removed."}
              </p>
              {isFeatureDisabled(error) ? (
                <p className="mt-2 text-[12px] font-medium text-amber-200">Ask the business to enable it.</p>
              ) : null}
              <div className="mt-4 flex justify-center gap-2">
                {!isFeatureDisabled(error) ? (
                  <button
                    type="button"
                    onClick={() => void load()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                  </button>
                ) : null}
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

  const menuSections = sections.all;
  const isDemo = data.restaurant.id === "demo_business" || slug === "silveri-demo";
  const showSearch = menuStats.total > 3 || Boolean(query);
  const showVegFilter = menuStats.hasVeg && menuStats.hasNonVeg;
  const filtering = Boolean(query.trim()) || vegOnly;
  const activeCategory = menuSections.some((section) => section.id === activeSection)
    ? activeSection
    : menuSections[0]?.id || "";

  const resetFilters = () => {
    setQuery("");
    setVegOnly(false);
  };

  const jumpToSection = (id: string) => {
    setActiveSection(id);
    const target = document.getElementById(`menu-section-${id}`);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <ProductShell maxWidth="max-w-xl" label="Digital Menu">
      <div className="mx-auto w-full max-w-xl pb-28">
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-ink-900/85 p-4 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-32 bg-[radial-gradient(ellipse_at_top,rgba(245,166,35,0.16),transparent_65%)]"
          />
          <div className="relative">
            <div className="flex items-center gap-3">
              <BusinessLogo
                logo={data.restaurant.logo}
                name={data.restaurant.name}
                fallback={<UtensilsCrossed className="h-5 w-5" aria-hidden="true" />}
                className="h-12 w-12 shrink-0 rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[13px] font-bold text-ink-950 shadow-lg sm:h-14 sm:w-14"
              />
              <div className="min-w-0 flex-1">
                <h1 className="truncate font-display text-[19px] font-semibold tracking-tight text-white sm:text-[21px]">
                  {data.restaurant.name}
                </h1>
                <p className="mt-0.5 truncate text-[11.5px] text-silver-500">
                  {data.restaurant.address || "Digital menu"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void load()}
                aria-label="Refresh menu"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.02] text-silver-400 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
              >
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <StoreIdentity store={data.restaurant} purpose="menu" label={data.restaurant.name} />

            <div className="mt-3 flex items-center justify-between gap-2">
              <div className="flex min-w-0 flex-wrap items-center gap-1.5 text-[10.5px] text-silver-400">
                <span className="inline-flex items-center rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-medium text-silver-300">
                  {sections.total} item{sections.total === 1 ? "" : "s"}
                </span>
                {filtering ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-medium text-amber-200">
                    {sections.shown} shown
                  </span>
                ) : null}
                {vegOnly ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 font-medium text-emerald-200">
                    <Leaf className="h-3 w-3" aria-hidden="true" /> Veg
                  </span>
                ) : null}
              </div>
              <ShareButton
                title={`${data.restaurant.name} menu`}
                text={`The current menu and prices for ${data.restaurant.name}.`}
              />
            </div>

            {showSearch || showVegFilter ? (
              <div className="mt-4 space-y-2">
                {showSearch ? (
                  <div className="flex items-center gap-2 rounded-2xl border border-white/10 bg-ink-950/70 px-3 transition focus-within:border-amber-500/45">
                    <Search className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
                    <input
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      placeholder="Search dishes or ingredients"
                      aria-label="Search this menu"
                      className="min-h-[44px] w-full bg-transparent text-[13px] text-white placeholder:text-silver-600 focus:outline-none"
                    />
                    {query ? (
                      <button
                        type="button"
                        onClick={() => setQuery("")}
                        aria-label="Clear menu search"
                        className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-silver-500 transition hover:bg-white/[0.06] hover:text-silver-200"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                ) : null}
                {showVegFilter || filtering ? (
                  <div className="flex flex-wrap items-center gap-2">
                    {showVegFilter ? (
                      <button
                        type="button"
                        aria-pressed={vegOnly}
                        onClick={() => setVegOnly((value) => !value)}
                        className={clsx(
                          "inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition",
                          vegOnly
                            ? "border-emerald-400/50 bg-emerald-400/15 text-emerald-200"
                            : "border-white/10 bg-white/[0.03] text-silver-400 hover:border-white/20 hover:text-silver-200"
                        )}
                      >
                        <Leaf className="h-3.5 w-3.5" aria-hidden="true" /> Veg only
                      </button>
                    ) : null}
                    {filtering ? (
                      <button
                        type="button"
                        onClick={resetFilters}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-full border border-white/10 px-3 text-[11px] font-semibold text-silver-400 transition hover:border-amber-500/30 hover:text-amber-200"
                      >
                        Clear filters
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {menuStats.total === 0 ? (
          <p className="mt-4 rounded-3xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center text-[12.5px] leading-relaxed text-silver-400">
            The menu is being updated. Please ask the staff for today&apos;s items.
          </p>
        ) : menuSections.length === 0 ? (
          <div className="mt-4 rounded-3xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <p className="text-[12.5px] text-silver-400">
              {query.trim()
                ? `Nothing on this menu matched "${query.trim()}".`
                : vegOnly
                  ? "No vegetarian items are listed right now."
                  : "No items match the current filters."}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-3 inline-flex min-h-[36px] items-center rounded-xl border border-white/10 bg-white/[0.03] px-3.5 text-[11.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
            >
              Show the full menu
            </button>
          </div>
        ) : (
          <>
            {menuSections.length > 1 ? (
              <nav
                aria-label="Menu categories"
                className="sticky top-2 z-20 -mx-1 mt-3 overflow-x-auto rounded-2xl border border-white/10 bg-ink-950/90 p-1.5 shadow-[0_18px_50px_-25px_rgba(0,0,0,0.95)] backdrop-blur-xl [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                <div className="flex w-max min-w-full gap-1.5">
                  {menuSections.map((section) => {
                    const selected = section.id === activeCategory;
                    return (
                      <button
                        key={section.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => jumpToSection(section.id)}
                        className={clsx(
                          "inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-[11.5px] font-semibold transition",
                          selected
                            ? "bg-amber-500 text-ink-950 shadow-amber"
                            : "text-silver-300 hover:bg-white/[0.06] hover:text-white"
                        )}
                      >
                        {section.name}
                        <span
                          className={clsx(
                            "rounded-full px-1.5 py-0.5 text-[9.5px] font-bold",
                            selected ? "bg-ink-950/15 text-ink-950" : "bg-white/[0.06] text-silver-500"
                          )}
                        >
                          {section.items.length}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </nav>
            ) : null}

            <div className="mt-5 space-y-6">
              {menuSections.map((section) => {
                const items = section.items;
                return (
                  <section
                    key={section.id}
                    id={`menu-section-${section.id}`}
                    aria-labelledby={`menu-heading-${section.id}`}
                    className="scroll-mt-20"
                  >
                    <div className="mb-2.5 flex items-center gap-2.5 px-0.5">
                      <div className="min-w-0">
                        <h2
                          id={`menu-heading-${section.id}`}
                          className="truncate font-display text-[17px] font-semibold tracking-tight text-white"
                        >
                          {section.name}
                        </h2>
                        <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                          {items.length} item{items.length === 1 ? "" : "s"}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className="h-px flex-1 bg-gradient-to-r from-amber-500/25 to-transparent"
                      />
                    </div>
                    <ul className="space-y-2.5">
                      {items.map((item) => {
                        const inCart = cart[item.id] || 0;
                        return (
                          <li
                            key={item.id}
                            className={clsx(
                              "flex gap-3 rounded-2xl border p-2.5 transition sm:p-3",
                              inCart > 0
                                ? "border-amber-500/35 bg-amber-500/[0.05]"
                                : "border-white/[0.07] bg-white/[0.025] hover:border-white/15"
                            )}
                          >
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.name}
                                loading="lazy"
                                decoding="async"
                                className="h-[76px] w-[76px] shrink-0 rounded-xl object-cover ring-1 ring-white/10 sm:h-20 sm:w-20"
                              />
                            ) : null}
                            <div className="flex min-w-0 flex-1 flex-col">
                              <div className="flex items-start justify-between gap-2">
                                <p className="flex min-w-0 items-start gap-1.5 text-[13.5px] font-semibold leading-snug text-white">
                                  <span className="mt-1 inline-flex">
                                    <DietDot diet={item.diet} />
                                  </span>
                                  <span className="line-clamp-2">{item.name}</span>
                                </p>
                                <span className="shrink-0 rounded-full border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11.5px] font-bold leading-none text-amber-200">
                                  {item.price}
                                </span>
                              </div>
                              {item.description ? (
                                <p className="mt-1 line-clamp-3 text-[11.5px] leading-relaxed text-silver-400">
                                  {item.description}
                                </p>
                              ) : null}

                              {isDemo ? null : (
                                <div className="mt-auto flex items-center justify-end pt-2">
                                  {inCart > 0 ? (
                                    <div className="inline-flex items-center overflow-hidden rounded-xl border border-amber-500/40 bg-ink-950/60">
                                      <button
                                        type="button"
                                        onClick={() => setQty(item.id, inCart - 1)}
                                        aria-label={`Remove one ${item.name}`}
                                        className="grid h-8 w-8 place-items-center text-silver-300 transition hover:bg-white/[0.06] hover:text-white"
                                      >
                                        <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                      <span className="w-7 text-center text-[12px] font-bold text-white">
                                        {inCart}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => setQty(item.id, inCart + 1)}
                                        aria-label={`Add another ${item.name}`}
                                        className="grid h-8 w-8 place-items-center bg-amber-500/15 text-amber-200 transition hover:bg-amber-500/25"
                                      >
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => addItem(item)}
                                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 text-[11px] font-bold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/20 active:scale-[0.98]"
                                    >
                                      <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add
                                    </button>
                                  )}
                                </div>
                              )}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>

            <p className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] px-3.5 py-3 text-[10.5px] leading-relaxed text-silver-500">
              Orders are requests. Pay at the counter; your name and phone are shown to the staff only.
            </p>
          </>
        )}

        <div className="mt-4 text-center">
          <a
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Silveri Connect
          </a>
        </div>
      </div>

      {!isDemo && cartCount > 0 && !cartOpen ? (
        <div className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-1.5rem)] max-w-xl">
          <button
            type="button"
            onClick={() => {
              setCartOpen(true);
              setOrderError("");
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/45 bg-ink-900/95 px-4 py-3 shadow-[0_20px_60px_-10px_rgba(0,0,0,0.9)] backdrop-blur-xl transition hover:border-amber-400 active:scale-[0.995]"
          >
            <span className="flex items-center gap-2.5">
              <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/15 text-amber-300">
                <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                <span className="absolute -right-1.5 -top-1.5 grid h-4 min-w-[16px] place-items-center rounded-full bg-amber-500 px-1 text-[9px] font-bold text-ink-950">
                  {cartCount}
                </span>
              </span>
              <span className="flex flex-col items-start leading-tight">
                <span className="text-[12px] font-semibold text-white">
                  {cartCount} item{cartCount === 1 ? "" : "s"}
                </span>
                <span className="text-[10px] font-medium text-silver-500">Tap to review your order</span>
              </span>
            </span>
            <span className="flex items-center gap-1 text-[13px] font-bold text-amber-300">
              ₹{cartTotal.toLocaleString("en-IN")}
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </span>
          </button>
        </div>
      ) : null}

      {cartOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 backdrop-blur-sm sm:items-center sm:p-4"
          role="presentation"
          onClick={(event) => {
            if (event.target === event.currentTarget) setCartOpen(false);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-dialog-title"
            className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border border-white/10 bg-ink-900 shadow-2xl sm:rounded-3xl"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3.5 sm:px-5">
              <div className="min-w-0">
                <h2 id="order-dialog-title" className="font-display text-[16px] font-semibold text-white">
                  {placed ? "Order placed" : "Your order"}
                </h2>
                {!placed ? (
                  <p className="mt-0.5 truncate text-[10.5px] text-silver-500">
                    {cartCount} item{cartCount === 1 ? "" : "s"} · {data.restaurant.name}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close order"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 text-silver-400 transition hover:border-white/20 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {placed ? (
              <div className="overflow-y-auto p-5 text-center">
                <span className="mx-auto grid h-12 w-12 place-items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 text-emerald-300">
                  <Check className="h-6 w-6" aria-hidden="true" />
                </span>
                <p className="mt-3 text-[13px] font-semibold text-white">
                  Order sent to {data.restaurant.name}
                </p>
                <p className="mt-1 text-[11.5px] text-silver-400">
                  {placed.id.slice(-6).toUpperCase()} · ₹{placed.total.toLocaleString("en-IN")}
                </p>
                <p className="mt-2 text-[10.5px] leading-relaxed text-silver-500">
                  The staff will call your name or phone. Pay at the counter when you collect.
                </p>
                <div className="mt-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2.5 text-left">
                  {easeChoice === "" ? (
                    <>
                      <p className="text-[10.5px] font-medium text-silver-300">
                        Was ordering easy?
                      </p>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        {(
                          [
                            { key: "easy", label: "Easy", icon: ThumbsUp, tone: "text-emerald-200 border-emerald-400/25 bg-emerald-400/[0.08]" },
                            { key: "hard", label: "Not easy", icon: ThumbsDown, tone: "text-silver-300 border-white/10 bg-white/[0.03]" },
                          ] as const
                        ).map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => {
                              setEaseChoice(option.key);
                              void recordEvent({
                                slug: eventSlugFor(data.restaurant, slug),
                                restaurantId: data.restaurant.id,
                                brandId: data.restaurant.brandId,
                                type: "ease",
                                rating: option.key === "easy" ? 5 : 1,
                              });
                            }}
                            className={`inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition hover:brightness-110 ${option.tone}`}
                          >
                            <option.icon className="h-3.5 w-3.5" aria-hidden="true" />
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p role="status" className="text-center text-[10.5px] text-silver-400">
                      Thanks, noted.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPlaced(null);
                    setCartOpen(false);
                  }}
                  className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center rounded-xl bg-amber-500 px-3 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Back to the menu
                </button>
              </div>
            ) : (
              <>
                <div className="flex-1 overflow-y-auto px-4 py-3 sm:px-5">
                  <ul className="space-y-2">
                    {cartLines.map((line) => (
                      <li
                        key={line.item.id}
                        className="flex items-center gap-2.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-2.5"
                      >
                        {line.item.image ? (
                          <img
                            src={line.item.image}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-11 w-11 shrink-0 rounded-lg object-cover ring-1 ring-white/10"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
                            <DietDot diet={line.item.diet} />
                            <span className="truncate">{line.item.name}</span>
                          </p>
                          <p className="mt-0.5 text-[10.5px] text-silver-500">
                            {line.item.price} × {line.qty}{" "}
                            <span className="font-semibold text-silver-300">
                              · ₹{line.lineTotal.toLocaleString("en-IN")}
                            </span>
                          </p>
                        </div>
                        <div className="flex shrink-0 items-center overflow-hidden rounded-lg border border-white/10 bg-ink-950/60">
                          <button
                            type="button"
                            onClick={() => setQty(line.item.id, line.qty - 1)}
                            aria-label={`Remove one ${line.item.name}`}
                            className="grid h-7 w-7 place-items-center text-silver-300 transition hover:bg-white/[0.06] hover:text-white"
                          >
                            <Minus className="h-3 w-3" aria-hidden="true" />
                          </button>
                          <span className="w-6 text-center text-[12px] font-bold text-white">
                            {line.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQty(line.item.id, line.qty + 1)}
                            aria-label={`Add another ${line.item.name}`}
                            className="grid h-7 w-7 place-items-center bg-amber-500/15 text-amber-200 transition hover:bg-amber-500/25"
                          >
                            <Plus className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>

                  <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                        Name for staff
                      </span>
                      <input
                        value={name}
                        onChange={(event) => setName(event.target.value)}
                        placeholder="Your name"
                        autoComplete="name"
                        maxLength={80}
                        className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/45 focus:outline-none"
                      />
                    </label>
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                        Phone <span className="normal-case tracking-normal text-silver-600">(optional)</span>
                      </span>
                      <input
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="98765 43210"
                        inputMode="tel"
                        autoComplete="tel"
                        maxLength={20}
                        className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/45 focus:outline-none"
                      />
                    </label>
                    <label className="block sm:col-span-2">
                      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                        Note for the kitchen <span className="normal-case tracking-normal text-silver-600">(optional)</span>
                      </span>
                      <input
                        value={note}
                        onChange={(event) => setNote(event.target.value)}
                        placeholder="Less spicy, no onion, etc."
                        maxLength={280}
                        className="mt-1.5 min-h-[42px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/45 focus:outline-none"
                      />
                    </label>
                  </div>

                  {orderError ? (
                    <p role="alert" className="mt-2.5 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11px] text-red-300">
                      {orderError}
                    </p>
                  ) : null}
                </div>

                <div className="border-t border-white/[0.07] bg-ink-950/60 px-4 py-3.5 sm:px-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                        Total
                      </p>
                      <p className="font-display text-xl font-bold text-white">
                        ₹{cartTotal.toLocaleString("en-IN")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void submitOrder()}
                      disabled={placing || cartLines.length === 0}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      {placing ? (
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {placing ? "Sending…" : "Place order"}
                    </button>
                  </div>
                  <p className="mt-2 text-[10px] leading-relaxed text-silver-500">
                    Pay at the counter. Your name and phone are shared with staff only.
                  </p>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </ProductShell>
  );
}
