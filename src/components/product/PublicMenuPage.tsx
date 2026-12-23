import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  Leaf,
  Loader2,
  RefreshCw,
  Search,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import clsx from "clsx";
import { getPublicMenu, recordEvent, type MenuItem, type MenuPayload } from "../../lib/app-api";
import { rememberStore, storePlace } from "../../lib/store";
import { isFeatureDisabled } from "../../lib/entitlements";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { BusinessHeader } from "./customer/BusinessHeader";
import { ShareButton } from "./ShareButton";

type Step = "loading" | "error" | "ready";

// Demo previews live under the preview store code, but events must keep the
// demo slug so the server can recognise and discard them without a lookup.
function eventSlugFor(restaurant: Pick<MenuPayload["restaurant"], "id" | "slug" | "storeCode">, fallback: string): string {
  if (restaurant.id === "demo_business" || fallback === "silveri-demo") return fallback;
  return restaurant.storeCode || restaurant.slug || fallback;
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
  const [easeChoice, setEaseChoice] = useState<"" | "easy" | "hard">("");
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

  // One category at a time keeps a long menu short. A search looks in every
  // category and keeps each match under its own heading.
  const activeCategory = menuStats.sections.some((section) => section.id === activeSection)
    ? activeSection
    : menuStats.sections[0]?.id || "";
  const sections = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = menuStats.sections
      .filter((section) => q || section.id === activeCategory)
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
  }, [menuStats, query, vegOnly, activeCategory]);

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
  const showSearch = menuStats.total > 3 || Boolean(query);
  const showVegFilter = menuStats.hasVeg && menuStats.hasNonVeg;
  const filtering = Boolean(query.trim()) || vegOnly;
  const resetFilters = () => {
    setQuery("");
    setVegOnly(false);
  };

  return (
    <ProductShell maxWidth="max-w-xl" label="Digital Menu">
      <div className="mx-auto w-full max-w-xl">
        <BusinessHeader
          store={data.restaurant}
          outletPurpose="menu"
          actions={
            <button
              type="button"
              onClick={() => void load()}
              aria-label="Refresh menu"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.02] text-silver-400 transition hover:border-white/20 hover:text-amber-300"
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
            </button>
          }
        />

        <div className="mt-3 rounded-3xl border border-white/10 bg-ink-900/85 p-4">
          <div>
            {menuStats.sections.length > 1 ? (
              <label className="block text-[12px] font-semibold text-silver-300">
                Category
                <select
                  value={activeCategory}
                  onChange={(event) => {
                    setActiveSection(event.target.value);
                    setQuery("");
                  }}
                  className="mt-1.5 min-h-[46px] w-full rounded-2xl border border-white/10 bg-ink-950 px-3 text-[14px] font-semibold text-white focus:border-amber-500/45 focus:outline-none"
                >
                  {menuStats.sections.map((section) => (
                    <option key={section.id} value={section.id}>
                      {section.name} ({section.items.length})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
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
                      placeholder="Search all categories"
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
              Clear search and filters
            </button>
          </div>
        ) : (
          <>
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
                        return (
                          <li
                            key={item.id}
                            className={clsx(
                              "flex gap-3 rounded-2xl border p-2.5 transition sm:p-3",
                              "border-white/[0.07] bg-white/[0.025]",
                              item.outOfStock && "opacity-70"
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

                              {item.outOfStock ? (
                                <p className="mt-auto pt-2">
                                  <span className="rounded-full border border-rose-400/30 bg-rose-400/10 px-2.5 py-1 text-[11px] font-semibold text-rose-200">
                                    Out of stock
                                  </span>
                                </p>
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                );
              })}
            </div>

            <div className="mt-5 rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3">
              {easeChoice === "" ? (
                <>
                  <p className="text-[12px] font-medium text-silver-300">
                    Was this menu easy to use?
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
                        className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition hover:brightness-110 ${option.tone}`}
                      >
                        <option.icon className="h-3.5 w-3.5" aria-hidden="true" />
                        {option.label}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p role="status" className="text-center text-[12px] text-silver-400">
                  Thanks, noted.
                </p>
              )}
            </div>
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

    </ProductShell>
  );
}
