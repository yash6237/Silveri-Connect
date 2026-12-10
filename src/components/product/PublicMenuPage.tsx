import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  Loader2,
  RefreshCw,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { getPublicMenu, type MenuPayload } from "../../lib/app-api";
import { rememberStore, storePlace } from "../../lib/store";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { StoreIdentity } from "./StoreIdentity";
import { ShareButton } from "./ShareButton";

type Step = "loading" | "error" | "ready";

export function PublicMenuPage({ slug }: { slug: string }) {
  const [step, setStep] = useState<Step>("loading");
  const [data, setData] = useState<MenuPayload | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");

  const load = async () => {
    setStep("loading");
    setError("");
    try {
      const result = await getPublicMenu(slug);
      setData(result);
      rememberStore(result.restaurant);
      setStep("ready");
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

  if (step !== "ready" || !data) {
    return (
      <ProductShell maxWidth="max-w-md" label="Menu">
        <div className="mx-auto mt-10 w-full max-w-md">
          {step === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Opening the menu…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">Menu unavailable</p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This QR code may be old or the business was removed."}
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

  const menuSections = sections.all;

  return (
    <ProductShell maxWidth="max-w-lg" label="Digital Menu">
      <div className="mx-auto w-full max-w-lg">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <div className="flex items-center gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-ink-950">
              <UtensilsCrossed className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-[17px] font-semibold text-white">{data.restaurant.name}</h1>
              <p className="truncate text-[11.5px] text-silver-500">
                {data.restaurant.address || "Digital menu"}
              </p>
            </div>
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

          {slug === "silveri-demo" ? (
            <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.08] px-3 py-2 text-[10.5px] font-semibold leading-relaxed text-amber-200">
              Demo menu · sample items. Nothing here is saved.
            </p>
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
                      {items.map((item) => (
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
                              <p className="text-[13px] font-semibold text-white">{item.name}</p>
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
                        </li>
                      ))}
                    </ul>
                  </section>
                );
              })}
            </div>
          )}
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
    </ProductShell>
  );
}
