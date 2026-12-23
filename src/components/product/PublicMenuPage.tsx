import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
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

  // A long menu is unusable on a phone without a filter. Search matches the
  // item name and its description, and keeps each match under its own section.
  const sections = useMemo(() => {
    const all = (data?.sections ?? []).map((section) => ({
      ...section,
      items: (section.items ?? []).filter((item) => item.active !== false),
    }));
    const total = all.reduce((sum, section) => sum + section.items.length, 0);
    const q = query.trim().toLowerCase();
    if (!q) return { all, total, shown: total };
    const filtered = all
      .map((section) => ({
        ...section,
        items: section.items.filter((item) =>
          `${item.name} ${item.description ?? ""}`.toLowerCase().includes(q)
        ),
      }))
      .filter((section) => section.items.length > 0);
    return {
      all: filtered,
      total,
      shown: filtered.reduce((sum, section) => sum + section.items.length, 0),
    };
  }, [data, query]);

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

  return (
    <ProductShell maxWidth="max-w-lg" label="Digital Menu">
      <div className="mx-auto w-full max-w-lg pb-24">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <BusinessLogo
              logo={data.restaurant.logo}
              name={data.restaurant.name}
              fallback={<UtensilsCrossed className="h-5 w-5" aria-hidden="true" />}
              className="h-11 w-11 shrink-0 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[13px] font-bold text-ink-950"
            />
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-semibold text-white">{data.restaurant.name}</h1>
              <p className="truncate text-[11.5px] text-silver-500">
                {data.restaurant.address || "Digital menu"}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh"
              className="ml-auto grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-silver-400 transition-transform duration-150 hover:text-amber-300 active:scale-90"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <StoreIdentity store={data.restaurant} purpose="menu" label={data.restaurant.name} />

          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="text-[10.5px] text-silver-500">
              {sections.total} item{sections.total === 1 ? "" : "s"}
              {query.trim() ? ` · ${sections.shown} match${sections.shown === 1 ? "" : "es"}` : ""}
            </span>
            <ShareButton
              title={`${data.restaurant.name} menu`}
              text={`The current menu and prices for ${data.restaurant.name}.`}
            />
          </div>

          {sections.total > 5 ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-ink-950/70 px-3">
              <Search className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search the menu"
                aria-label="Search this menu"
                className="min-h-[40px] w-full bg-transparent text-[12.5px] text-white placeholder:text-silver-600 focus:outline-none"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear menu search"
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-silver-500 transition hover:bg-white/[0.06] hover:text-silver-200"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {sections.total === 0 ? (
            <p className="mt-6 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-5 text-center text-[12.5px] text-silver-400">
              The menu is being updated. Please ask the staff for today&apos;s items.
            </p>
          ) : menuSections.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-5 text-center">
              <p className="text-[12.5px] text-silver-400">
                Nothing on this menu matched &quot;{query.trim()}&quot;.
              </p>
              <button
                type="button"
                onClick={() => setQuery("")}
                className="mt-2 inline-flex min-h-[32px] items-center rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
              >
                Show the full menu
              </button>
            </div>
          ) : (
            <div className="mt-5 space-y-6">
              {menuSections.map((section) => {
                const items = section.items;
                if (items.length === 0) return null;
                return (
                  <section key={section.id}>
                    <h2 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-amber-300">
                      {section.name}
                    </h2>
                    <ul className="mt-2.5 space-y-2">
                      {items.map((item) => {
                        const inCart = cart[item.id] || 0;
                        return (
                          <li
                            key={item.id}
                            className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-2.5"
                          >
                            {item.image ? (
                              <img
                                src={item.image}
                                alt={item.name}
                                loading="lazy"
                                className="h-16 w-16 shrink-0 rounded-xl object-cover"
                              />
                            ) : null}
                            <div className="min-w-0 flex-1">
                              <div className="flex items-baseline justify-between gap-2">
                                <p className="flex min-w-0 items-center gap-1.5 text-[13px] font-semibold text-white">
                                  <DietDot diet={item.diet} />
                                  <span className="truncate">{item.name}</span>
                                </p>
                                <p className="shrink-0 text-[12.5px] font-bold text-amber-300">
                                  {item.price}
                                </p>
                              </div>
                              {item.description ? (
                                <p className="mt-0.5 text-[11.5px] leading-relaxed text-silver-400">
                                  {item.description}
                                </p>
                              ) : null}
                            </div>

                            {isDemo ? null : inCart > 0 ? (
                              <div className="flex shrink-0 flex-col items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setQty(item.id, inCart + 1)}
                                  aria-label={`Add another ${item.name}`}
                                  className="grid h-6 w-6 place-items-center rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-300"
                                >
                                  <Plus className="h-3 w-3" aria-hidden="true" />
                                </button>
                                <span className="text-[11px] font-bold text-white">{inCart}</span>
                                <button
                                  type="button"
                                  onClick={() => setQty(item.id, inCart - 1)}
                                  aria-label={`Remove one ${item.name}`}
                                  className="grid h-6 w-6 place-items-center rounded-md border border-white/15 text-silver-400"
                                >
                                  <Minus className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => addItem(item)}
                                className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[10.5px] font-bold text-amber-200 transition hover:bg-amber-500/20"
                              >
                                <Plus className="h-3 w-3" aria-hidden="true" /> Add
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}

          <p className="mt-5 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2 text-[10px] leading-relaxed text-silver-500">
            Orders are requests. Pay at the counter; your name and phone are shown to the staff only.
          </p>
        </div>

        <div className="mt-4 text-center">
          <a
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Silveri Connect
          </a>
        </div>
      </div>

      {!isDemo && cartCount > 0 ? (
        <div className="fixed inset-x-0 bottom-3 z-40 mx-auto w-[calc(100%-1.5rem)] max-w-lg">
          <button
            type="button"
            onClick={() => {
              setCartOpen(true);
              setOrderError("");
            }}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-amber-500/40 bg-ink-900/95 px-4 py-3 shadow-[0_20px_60px_-10px_rgba(0,0,0,0.9)] backdrop-blur-md transition hover:border-amber-400"
          >
            <span className="flex items-center gap-2 text-[12px] font-semibold text-white">
              <ShoppingBag className="h-4 w-4 text-amber-300" aria-hidden="true" />
              {cartCount} item{cartCount === 1 ? "" : "s"}
            </span>
            <span className="text-[13px] font-bold text-amber-300">
              ₹{cartTotal.toLocaleString("en-IN")} · Review order
            </span>
          </button>
        </div>
      ) : null}

      {cartOpen ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/70 p-3 backdrop-blur-sm sm:items-center">
          <div className="w-full max-w-lg rounded-3xl border border-white/10 bg-ink-900 p-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[14px] font-semibold text-white">
                {placed ? "Order placed" : "Your order"}
              </h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close order"
                className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-silver-400 transition hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {placed ? (
              <div className="mt-4 text-center">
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
                  className="mt-3 inline-flex min-h-[38px] w-full items-center justify-center rounded-xl bg-amber-500 px-3 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Back to the menu
                </button>
              </div>
            ) : (
              <>
                <ul className="mt-3 max-h-[38vh] space-y-2 overflow-y-auto pr-1">
                  {cartLines.map((line) => (
                    <li
                      key={line.item.id}
                      className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] p-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[12px] font-semibold text-white">
                          {line.item.name}
                        </p>
                        <p className="text-[10.5px] text-silver-500">
                          {line.item.price} × {line.qty} = ₹{line.lineTotal.toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQty(line.item.id, line.qty - 1)}
                          aria-label={`Remove one ${line.item.name}`}
                          className="grid h-7 w-7 place-items-center rounded-md border border-white/15 text-silver-400"
                        >
                          <Minus className="h-3 w-3" aria-hidden="true" />
                        </button>
                        <span className="w-5 text-center text-[12px] font-bold text-white">
                          {line.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQty(line.item.id, line.qty + 1)}
                          aria-label={`Add another ${line.item.name}`}
                          className="grid h-7 w-7 place-items-center rounded-md border border-amber-500/40 bg-amber-500/10 text-amber-300"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>

                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your name (for the staff)"
                    maxLength={80}
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
                  />
                  <input
                    value={phone}
                    onChange={(event) => setPhone(event.target.value)}
                    placeholder="Phone (optional)"
                    inputMode="tel"
                    maxLength={20}
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
                  />
                </div>
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Any note for the kitchen (optional)"
                  maxLength={280}
                  className="mt-2 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
                />

                {orderError ? (
                  <p role="alert" className="mt-2 text-[11px] text-red-300">
                    {orderError}
                  </p>
                ) : null}

                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="text-[13px] font-bold text-white">
                    Total ₹{cartTotal.toLocaleString("en-IN")}
                  </p>
                  <button
                    type="button"
                    onClick={() => void submitOrder()}
                    disabled={placing || cartLines.length === 0}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
                  >
                    {placing ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {placing ? "Sending…" : "Place order"}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}
    </ProductShell>
  );
}
