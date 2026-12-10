import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  Check,
  Copy,
  ExternalLink,
  Loader2,
  MessageSquare,
  QrCode,
  RefreshCw,
  Scissors,
  Star,
  UtensilsCrossed,
} from "lucide-react";
import clsx from "clsx";
import {
  copyText,
  getOwnerRestaurant,
  getOwnerStores,
  menuLink,
  publicLink,
  queueLink,
  switchOwnerStore,
  type OwnerStore,
  type Restaurant,
} from "../../lib/app-api";
import { ProductShell } from "./ProductShell";
import { EntriesTable } from "./admin/EntriesTable";
import { ReviewTextsEditor } from "./admin/ReviewTextsEditor";
import { MenuManager } from "./owner/MenuManager";
import { QueueConsole } from "./owner/QueueConsole";

const EVENT_LABEL: Record<string, string> = {
  scan: "QR scan",
  rate: "Rating",
  select: "Review picked",
  push: "Pushed to Google",
  private: "Feedback submitted",
};

type Tab = "overview" | "texts" | "menu" | "queue";

function timeAgo(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  const mins = Math.round(ms / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.round(hrs / 24)}d ago`;
}

function ratingTotals(stats: Restaurant["stats"] | undefined) {
  const byRating = stats?.byRating ?? {};
  const positive = Number(byRating["3"] || 0) + Number(byRating["4"] || 0) + Number(byRating["5"] || 0);
  const negative = Number(byRating["1"] || 0) + Number(byRating["2"] || 0);
  const total = positive + negative;
  const weighted =
    Number(byRating["1"] || 0) * 1 +
    Number(byRating["2"] || 0) * 2 +
    Number(byRating["3"] || 0) * 3 +
    Number(byRating["4"] || 0) * 4 +
    Number(byRating["5"] || 0) * 5;
  return { positive, negative, total, average: total ? weighted / total : 0 };
}

export function OwnerPage({ token }: { token: string }) {
  const [credential, setCredential] = useState(() => {
    if (token) return token;
    try {
      return sessionStorage.getItem("silveri_owner_session") || "";
    } catch {
      return "";
    }
  });
  const [restaurant, setRestaurant] = useState<Restaurant | null>(null);
  const [stores, setStores] = useState<OwnerStore[]>([]);
  const [switching, setSwitching] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [tab, setTab] = useState<Tab>("overview");
  const [filters, setFilters] = useState({ from: "", to: "" });
  const [applied, setApplied] = useState({ from: "", to: "" });

  useEffect(() => {
    if (token) setCredential(token);
  }, [token]);

  // One login can own several outlets. The list is public-safe (no stats), and
  // switching swaps the credential for a token scoped to the chosen store.
  useEffect(() => {
    let alive = true;
    if (!credential) return;
    (async () => {
      try {
        const list = await getOwnerStores(credential);
        if (alive) setStores(list);
      } catch {
        if (alive) setStores([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [credential]);

  const switchStore = async (id: string) => {
    if (!id || id === restaurant?.id || switching) return;
    setSwitching(true);
    setError("");
    try {
      const data = await switchOwnerStore(credential, id);
      try {
        sessionStorage.setItem("silveri_owner_session", data.token);
        localStorage.setItem("silveri_owner_session", data.token);
      } catch {
        /* ignore */
      }
      window.history.replaceState({}, "", `/owner/${encodeURIComponent(data.token)}`);
      setBusy(true);
      setCredential(data.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not switch store.");
    } finally {
      setSwitching(false);
    }
  };

  const load = useCallback(
    async (credentialValue: string, scope: { from: string; to: string }) => {
      return getOwnerRestaurant(credentialValue, {
        from: scope.from || undefined,
        to: scope.to || undefined,
      });
    },
    []
  );

  useEffect(() => {
    let alive = true;
    if (!credential) {
      setError("This dashboard link is missing its access token.");
      setBusy(false);
      return;
    }
    (async () => {
      try {
        const data = await load(credential, applied);
        if (alive) {
          setRestaurant(data);
          setError("");
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not load dashboard.");
      } finally {
        if (alive) setBusy(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [credential, applied, load]);

  const stats = restaurant?.stats;
  const summary = ratingTotals(stats);
  const maxRating = useMemo(() => {
    const values = Object.values(stats?.byRating ?? {}).map((n) => Number(n) || 0);
    return Math.max(1, ...values);
  }, [stats]);

  const handleCopy = async () => {
    if (!restaurant) return;
    const ok = await copyText(publicLink(restaurant.storeCode || restaurant.slug));
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  if (busy) {
    return (
      <ProductShell maxWidth="max-w-md" label="Dashboard">
        <div className="mt-16 flex flex-col items-center gap-3 text-silver-400">
          <Loader2 className="h-6 w-6 animate-spin text-amber-400" aria-hidden="true" />
          <p className="text-[12.5px]">Loading your dashboard…</p>
        </div>
      </ProductShell>
    );
  }

  if (error || !restaurant) {
    return (
      <ProductShell maxWidth="max-w-md" label="Dashboard">
        <div className="mx-auto mt-10 max-w-sm rounded-2xl border border-red-500/25 bg-red-500/[0.07] p-5 text-center">
          <p className="text-[13px] font-semibold text-red-300">Dashboard unavailable</p>
          <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
            {error || "This link is invalid or has expired."}
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <a
              href="/owner/login"
              className="inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
            >
              Owner login
            </a>
            <a
              href="/"
              className="inline-flex min-h-[40px] items-center rounded-lg border border-white/10 px-4 text-[12px] font-semibold text-silver-300"
            >
              Back to site
            </a>
          </div>
        </div>
      </ProductShell>
    );
  }

  const modules = restaurant.modules ?? { review: true, menu: false, queue: false };
  const events = (restaurant.recent ?? []).slice(0, 12);
  const feedback = (restaurant.feedback ?? []).slice(0, 8);
  const entries = restaurant.entries ?? [];
  const textsCount = restaurant.review?.texts
    ? Object.values(restaurant.review.texts).reduce((n, list) => n + list.length, 0)
    : 0;

  return (
    <ProductShell maxWidth="max-w-5xl" label="Dashboard">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-amber-400/90">
            Owner dashboard
          </p>
          <h1 className="mt-1 font-display text-2xl font-semibold text-white sm:text-3xl">
            {restaurant.name}
          </h1>
          <p className="mt-1 text-[12px] text-silver-500">
            {restaurant.brandName ? `${restaurant.brandName} · ` : ""}
            {[restaurant.area, restaurant.city].filter(Boolean).join(" · ") ||
              restaurant.address ||
              "Add an address in the admin console"}{" "}
            · /{restaurant.storeCode || restaurant.slug}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {stores.length > 1 ? (
            <label className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] pl-2.5 pr-1.5 text-[11px] font-semibold text-silver-300">
              {switching ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" aria-hidden="true" />
              ) : (
                <Building2 className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span className="sr-only">Switch store</span>
              <select
                value={restaurant.id}
                disabled={switching}
                onChange={(event) => void switchStore(event.target.value)}
                className="max-w-[190px] truncate bg-transparent py-1.5 text-[11px] font-semibold text-silver-200 focus:outline-none disabled:opacity-60"
                aria-label="Switch store"
              >
                {stores.map((store) => (
                  <option key={store.id} value={store.id} className="bg-ink-900 text-white">
                    {store.name}
                    {store.area || store.city
                      ? ` — ${[store.area, store.city].filter(Boolean).join(", ")}`
                      : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          {modules.review ? (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
              {copied ? "Copied" : "Copy review link"}
            </button>
          ) : null}
          {modules.review ? (
            <a
              href={publicLink(restaurant.storeCode || restaurant.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Review page
            </a>
          ) : null}
          {modules.menu ? (
            <a
              href={menuLink(restaurant.storeCode || restaurant.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Menu page
            </a>
          ) : null}
          {modules.queue ? (
            <a
              href={queueLink(restaurant.storeCode || restaurant.slug)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Queue page
            </a>
          ) : null}
        </div>
      </div>

      <div className="mt-4 flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-ink-900/60 p-1">
        {[
          { id: "overview" as const, label: "Overview", icon: BarChart3, show: true },
          {
            id: "texts" as const,
            label: `Review texts (${textsCount})`,
            icon: MessageSquare,
            show: modules.review,
          },
          { id: "menu" as const, label: "Menu", icon: UtensilsCrossed, show: modules.menu },
          { id: "queue" as const, label: "Queue", icon: Scissors, show: modules.queue },
        ]
          .filter((item) => item.show)
          .map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                aria-pressed={tab === item.id}
                className={clsx(
                  "inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[11.5px] font-semibold transition",
                  tab === item.id
                    ? "bg-amber-500 text-ink-950"
                    : "text-silver-400 hover:bg-white/[0.04] hover:text-silver-200"
                )}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" /> {item.label}
              </button>
            );
          })}
      </div>

      {tab === "overview" ? (
        <>
          <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <div className="flex items-center gap-2 text-[11px] text-silver-500">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {summary.total ? `${summary.average.toFixed(2)} average` : "No ratings yet"}
              </span>
              <span>{summary.positive} positive · {summary.negative} negative</span>
            </div>
            <label className="block">
              <span className="sr-only">From date</span>
              <input
                type="date"
                value={filters.from}
                onChange={(event) => setFilters((f) => ({ ...f, from: event.target.value }))}
                className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <div className="flex gap-1.5">
              <label className="block">
                <span className="sr-only">To date</span>
                <input
                  type="date"
                  value={filters.to}
                  onChange={(event) => setFilters((f) => ({ ...f, to: event.target.value }))}
                  className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              <button
                type="button"
                onClick={() => setApplied(filters)}
                className="inline-flex min-h-[38px] items-center rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Apply
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilters({ from: "", to: "" });
                  setApplied({ from: "", to: "" });
                }}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-white/10 px-2.5 text-[11px] font-semibold text-silver-300"
              >
                Reset
              </button>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: "QR scans", value: stats?.scans ?? 0, icon: QrCode },
              { label: "Button clicks", value: stats?.clicks ?? 0, icon: BarChart3 },
              { label: "Positive (3–5★)", value: summary.positive, icon: Check },
              { label: "Negative (1–2★)", value: summary.negative, icon: Star },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <Icon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                    {item.label}
                  </div>
                  <p className="mt-1.5 font-display text-2xl font-semibold text-white">{item.value}</p>
                </div>
              );
            })}
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-[1fr_1fr]">
            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Rating split
              </h2>
              <ul className="mt-3 space-y-2.5">
                {[5, 4, 3, 2, 1].map((value) => {
                  const count = Number(stats?.byRating?.[String(value)] ?? 0);
                  const pct = Math.round((count / maxRating) * 100);
                  return (
                    <li key={value} className="flex items-center gap-3">
                      <span className="flex w-10 shrink-0 items-center gap-1 text-[11.5px] font-semibold text-silver-300">
                        {value}
                        <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                      </span>
                      <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                        <span
                          className={clsx(
                            "block h-full rounded-full",
                            value >= 3 ? "bg-emerald-400/80" : "bg-red-400/70"
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </span>
                      <span className="w-7 shrink-0 text-right text-[11px] text-silver-500">{count}</span>
                    </li>
                  );
                })}
              </ul>

              {modules.review ? (
                <div className="mt-5">
                  <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    QR codes
                  </h3>
                  <ul className="mt-2 space-y-1.5">
                    {(restaurant.qrs ?? []).map((qr) => (
                      <li key={qr.id} className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-ink-950/40 px-2.5 py-1.5">
                        <span className="truncate text-[11.5px] text-silver-300">{qr.label}</span>
                        <span className="shrink-0 text-[10.5px] text-silver-500">
                          {qr.stats?.scans ?? 0} scans · {qr.stats?.clicks ?? 0} clicks
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>

            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Recent activity
              </h2>
              {events.length === 0 ? (
                <p className="mt-3 text-[12px] text-silver-500">
                  No activity yet. Share your QR or review link to get started.
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {events.map((event, index) => (
                    <li
                      key={`${event.ts}-${index}`}
                      className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-950/40 px-2.5 py-1.5"
                    >
                      <span
                        className={clsx(
                          "h-1.5 w-1.5 shrink-0 rounded-full",
                          event.type === "push"
                            ? "bg-emerald-400"
                            : event.type === "private"
                              ? "bg-red-400"
                              : event.type === "select"
                                ? "bg-amber-400"
                                : "bg-silver-500"
                        )}
                        aria-hidden="true"
                      />
                      <span className="min-w-0 flex-1 truncate text-[11.5px] text-silver-300">
                        {EVENT_LABEL[event.type] ?? event.type}
                        {event.rating ? ` · ${event.rating}★` : ""}
                      </span>
                      <span className="shrink-0 text-[10px] text-silver-600">{timeAgo(event.ts)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="panel mt-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Tracked entries
              </h2>
              <span className="text-[10.5px] text-silver-600">{entries.length} rows</span>
            </div>
            <div className="mt-3">
              <EntriesTable entries={entries} businesses={[restaurant]} showBusiness={false} />
            </div>
          </section>

          {feedback.length > 0 ? (
            <section className="panel mt-5 p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Private feedback
              </h2>
              <ul className="mt-3 space-y-2">
                {feedback.map((item) => (
                  <li key={item.id} className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-amber-300">{item.rating}★</span>
                      <span className="text-[10px] text-silver-600">{timeAgo(item.ts)}</span>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-relaxed text-silver-300">{item.message}</p>
                    <p className="mt-1 text-[9.5px] text-silver-600">
                      {item.ip || "IP hidden"} · {item.deviceId ? item.deviceId.slice(0, 10) : "device n/a"}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : tab === "texts" ? (
        <div className="mt-4">
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() =>
                load(credential, applied)
                  .then(setRestaurant)
                  .catch((err) => setError(err instanceof Error ? err.message : "Refresh failed."))
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
            </button>
          </div>
          <ReviewTextsEditor scope="owner" credential={credential} />
        </div>
      ) : tab === "menu" ? (
        <div className="mt-4">
          <MenuManager credential={credential} />
        </div>
      ) : (
        <div className="mt-4">
          <QueueConsole credential={credential} />
        </div>
      )}
    </ProductShell>
  );
}
