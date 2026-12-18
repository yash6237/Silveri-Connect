import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Building2,
  Check,
  Copy,
  ExternalLink,
  History,
  Loader2,
  LogOut,
  MessageSquare,
  QrCode,
  RefreshCw,
  Scissors,
  Sparkles,
  Star,
  UtensilsCrossed,
  Users,
} from "lucide-react";
import clsx from "clsx";
import {
  copyText,
  getOwnerRestaurant,
  getOwnerStores,
  menuLink,
  ownerLink,
  publicLink,
  queueLink,
  requestRenewal,
  reviewQrLink,
  switchOwnerStore,
  type OwnerStore,
  type Restaurant,
} from "../../lib/app-api";
import { ProductShell } from "./ProductShell";
import { ConsoleShell, type ConsoleNavGroup } from "./ConsoleShell";
import { ReviewTextsEditor } from "./admin/ReviewTextsEditor";
import { MenuManager } from "./owner/MenuManager";
import { CustomersPanel } from "./owner/CustomersPanel";
import { OwnerProfilePanel } from "./owner/OwnerProfilePanel";
import { QueueConsole } from "./owner/QueueConsole";
import { HistoryPanel } from "./owner/HistoryPanel";
import { HoverTabs } from "../ui/HoverTabs";
import { QuickRangePicker } from "../ui/QuickRangePicker";
import { RatingDonut } from "./admin/RatingDonut";
import { OwnerCategoriesPanel } from "./owner/OwnerCategoriesPanel";
import { OwnerReviewsPanel } from "./owner/OwnerReviewsPanel";
import { OwnerPlanPanel } from "./owner/OwnerPlanPanel";
import { ConfirmProvider } from "../ui/ConfirmDialog";
import { ToastProvider } from "../ui/Toast";
import { StatCard } from "../ui/StatCard";

const EVENT_LABEL: Record<string, string> = {
  scan: "QR scan",
  rate: "Rating",
  select: "Review picked",
  push: "Pushed to Google",
  private: "Feedback submitted",
  order: "Menu order",
};

type Tab =
  | "overview"
  | "my-plan"
  | "texts"
  | "texts-categories"
  | "review-feedback"
  | "menu"
  | "queue"
  | "rewards"
  | "customers"
  | "customers-queue"
  | "history"
  | "profile";
type ReviewSubtab = "texts" | "categories" | "feedback";

const SECTION_LABEL: Record<Tab, string> = {
  overview: "Dashboard",
  "my-plan": "My plan",
  texts: "Review texts",
  "texts-categories": "Review categories",
  "review-feedback": "User reviews",
  menu: "Digital Menu",
  queue: "Waiting Queue",
  rewards: "Digital Rewards",
  customers: "Customers",
  "customers-queue": "Waiting list",
  history: "History",
  profile: "My Profile",
};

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
    Number(byRating["1"] || 0 ) * 1 +
    Number(byRating["2"] || 0) * 2 +
    Number(byRating["3"] || 0) * 3 +
    Number(byRating["4"] || 0) * 4 +
    Number(byRating["5"] || 0) * 5;
  return { positive, negative, total, average: total ? weighted / total : 0 };
}

/** One copy/share row, repeated identically on every module tab. */
function TabLinkCard({
  label,
  description,
  url,
  copyKey,
  copiedKey,
  onCopy,
  openLabel,
}: {
  label: string;
  description: string;
  url: string;
  copyKey: string;
  copiedKey: string;
  onCopy: (value: string, key: string) => void;
  openLabel: string;
}) {
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold text-white">{label}</p>
        <p className="mt-0.5 text-[10.5px] text-silver-500">{description}</p>
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => void onCopy(url, copyKey)}
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300"
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {copiedKey === copyKey ? (
            <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          ) : (
            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {copiedKey === copyKey ? "Copied" : "Copy link"}
        </button>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> {openLabel}
        </a>
      </div>
    </section>
  );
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
  const [copiedKey, setCopiedKey] = useState<string>("");
  const [tab, setTab] = useState<Tab>("overview");
  // Review texts/categories are sidebar child tabs, so the active tab is the
  // single source of truth instead of a second local state.
  const reviewSubtab: ReviewSubtab = tab === "texts-categories" ? "categories" : tab === "review-feedback" ? "feedback" : "texts";
  const [filters, setFilters] = useState({ from: "", to: "" });
  const [applied, setApplied] = useState({ from: "", to: "" });
  const [renewBusy, setRenewBusy] = useState(false);
  const [renewNotice, setRenewNotice] = useState("");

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
        /* storage may be unavailable; navigation still works */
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

  const ownerDashboardLink = useMemo(() => {
    if (credential) return ownerLink(credential);
    if (typeof window !== "undefined") return window.location.href;
    return "/owner/login";
  }, [credential]);
  const loginPageLink = typeof window === "undefined" ? "/owner/login" : `${window.location.origin}/owner/login`;
  // The QR link keeps its QR id so scans are attributed to the right card; the
  // separate review link is the plain public page without QR tracking.
  const qrReviewLink = useMemo(() => {
    const ref = restaurant?.storeCode || restaurant?.slug || "";
    const qr = (restaurant?.qrs ?? []).find((item) => item.purpose !== "menu" && item.purpose !== "queue");
    return reviewQrLink(ref, restaurant?.id ?? "", qr?.id ?? "");
  }, [restaurant]);

  const handleCopy = async (value: string, key: string) => {
    const ok = await copyText(value);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 2000);
    }
  };

  const signOut = () => {
    try {
      localStorage.removeItem("silveri_owner_session");
      sessionStorage.removeItem("silveri_owner_session");
    } catch {
      /* storage may be unavailable; redirect still works */
    }
    window.location.assign("/owner/login");
  };

  const errorExpired = error.toLowerCase().includes("plan has expired");

  const askForRenewal = async () => {
    setRenewBusy(true);
    setRenewNotice("");
    try {
      await requestRenewal({ token: credential });
      setRenewNotice(
        "Renewal request sent. Our team will activate your plan shortly and the console will unlock automatically."
      );
    } catch (err) {
      setRenewNotice(err instanceof Error ? err.message : "Could not send the request.");
    } finally {
      setRenewBusy(false);
    }
  };

  if (busy) {
    return (
      <ProductShell maxWidth="max-w-md" label="Dashboard">
        <div className="mt-16 flex flex-col items-center gap-3 text-silver-400">
          <Loader2 className="h-6 w-6 animate-spin text-amber-400" aria-hidden="true" />
          <p className="text-[12.5px]">Loading your dashboard...</p>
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
          {errorExpired ? (
            <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/[0.08] p-3 text-left">
              <p className="text-[11.5px] leading-relaxed text-amber-100">
                Your plan has ended. Send a renewal request and the team will unlock the console as
                soon as the plan is activated.
              </p>
              <button
                type="button"
                onClick={() => void askForRenewal()}
                disabled={renewBusy}
                className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {renewBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Subscribe now and unlock
              </button>
              {renewNotice ? (
                <p role="status" className="mt-2 text-[11px] leading-relaxed text-emerald-200">
                  {renewNotice}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </ProductShell>
    );
  }

  const modules = restaurant.modules ?? { review: true, menu: false, queue: false };
  const features = Array.isArray((restaurant as unknown as { features?: string[] }).features)
    ? ((restaurant as unknown as { features: string[] }).features)
    : [];
  // Rewards lives in the features list; older records may also carry a module flag.
  const moduleFlags = modules as typeof modules & { rewards?: boolean };
  const featureAllowed = (key: "review" | "menu" | "queue" | "rewards") => {
    const on = key === "rewards" ? Boolean(moduleFlags.rewards) || features.includes(key) : modules[key];
    return on && (features.length === 0 || features.includes(key));
  };
  const activeTabAllowed =
    tab === "overview" ||
    tab === "my-plan" ||
    tab === "customers-queue" ||
    tab === "history" ||
    tab === "profile"
      ? true
      : tab === "texts" || tab === "texts-categories" || tab === "review-feedback" || tab === "customers"
        ? featureAllowed("review")
        : tab === "menu"
          ? featureAllowed("menu")
          : tab === "queue"
            ? featureAllowed("queue")
            : tab === "rewards"
              ? featureAllowed("rewards")
              : true;
  const events = (restaurant.recent ?? []).slice(0, 12);
  const feedback = (restaurant.feedback ?? []).slice(0, 8);

  // Sidebar mirror of the module tabs. Only modules the outlet actually has are
  // shown, so an owner never sees a link that would 404 for them.
  const ownerNav: ConsoleNavGroup[] = [
    {
      label: "Overview",
      items: [
        {
          id: "overview",
          label: "Dashboard",
          icon: BarChart3,
          children: [{ id: "my-plan", label: "My plan" }],
        },
      ],
    },
    {
      label: "My business",
      items: [
        ...(featureAllowed("review")
          ? [
              {
                id: "texts",
                label: "Custom review",
                icon: MessageSquare,
                children: [
                  { id: "texts", label: "Review texts" },
                  { id: "texts-categories", label: "Categories" },
                  { id: "review-feedback", label: "User reviews" },
                ],
              },
            ]
          : []),
        ...(featureAllowed("menu")
          ? [
              {
                id: "menu",
                label: "Digital Menu",
                icon: UtensilsCrossed,
              },
            ]
          : []),
        ...(featureAllowed("queue")
          ? [
              {
                id: "queue",
                label: "Waiting Queue",
                icon: Scissors,
              },
            ]
          : []),
        ...(featureAllowed("rewards")
          ? [
              {
                id: "rewards",
                label: "Digital Rewards",
                icon: Sparkles,
                children: [{ id: "rewards", label: "Rewards overview" }],
              },
            ]
          : []),
        ...(featureAllowed("review")
          ? [{ id: "customers", label: "Customer review", icon: Users, children: [
          { id: "customers", label: "Customer review" },
          ...(featureAllowed("queue") ? [{ id: "customers-queue", label: "Waiting list" }] : []),
        ] }]
          : featureAllowed("queue")
            ? [{ id: "customers-queue", label: "Waiting list", icon: Users }]
            : []),
        { id: "profile", label: "My Profile", icon: Building2 },
      ],
    },
    {
      label: "Insights",
      items: [{ id: "history", label: "History", icon: History }],
    },
  ];

  return (
    <ToastProvider>
      <ConfirmProvider>
    <ConsoleShell
      role="owner"
      title={SECTION_LABEL[tab]}
      subtitle={[
        restaurant.name,
        [restaurant.area, restaurant.city].filter(Boolean).join(", "),
        `/${restaurant.storeCode || restaurant.slug}`,
      ]
        .filter(Boolean)
        .join(" · ")}
      nav={ownerNav}
      active={tab}
      onNavigate={(id) => setTab(id as Tab)}
      actions={
        <button
          type="button"
          onClick={signOut}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-red-400/40 hover:text-red-300"
        >
          <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
        </button>
      }
    >
      {["silveri-demo", "demo-salon", "demo-shop"].includes(restaurant.slug) ? (
        <div className="mb-4 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-3">
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-amber-300">Demo mode (for showing clients)</p>
          <p className="mt-1 text-[12px] leading-relaxed text-silver-300">
            This is sample data — changes are not saved here. To show an owner: add or edit an item in <span className="text-white">Digital Menu</span>, press Next/Done in <span className="text-white">Waiting Queue</span>, and change a text in <span className="text-white">Reviews</span>. Each section has its own copy/open link card.
          </p>
        </div>
      ) : null}
      {stores.length > 1 ? (
      <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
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
                    {store.area || store.city ? ` - ${[store.area, store.city].filter(Boolean).join(", ")}` : ""}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
        </div>
        <div className="mt-2 hidden">
          {featureAllowed("review") ? (
            <div className="hidden">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white">QR review link</p>
                <p className="truncate text-[10px] text-silver-500">Customer review page</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => void handleCopy(qrReviewLink, "review")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy QR review link">
                  {copiedKey === "review" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copiedKey === "review" ? "Copied" : "Copy"}
                </button>
                <a href={qrReviewLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400" aria-label="Open QR review link">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
                </a>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/40 px-2.5 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-white">Dashboard link</p>
              <p className="truncate text-[10px] text-silver-500">Owner dashboard (this page)</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => void handleCopy(ownerDashboardLink, "dashboard")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy dashboard link">
                {copiedKey === "dashboard" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copiedKey === "dashboard" ? "Copied" : "Copy"}
              </button>
              <a href={ownerDashboardLink} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Open dashboard link">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
              </a>
            </div>
          </div>
          {featureAllowed("review") ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/40 px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white">Review page link</p>
                <p className="truncate text-[10px] text-silver-500">Public review page</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => void handleCopy(publicLink(restaurant.storeCode || restaurant.slug), "review-page")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy review page link">
                  {copiedKey === "review-page" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copiedKey === "review-page" ? "Copied" : "Copy"}
                </button>
                <a href={publicLink(restaurant.storeCode || restaurant.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Open review page link">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
                </a>
              </div>
            </div>
          ) : null}
          {featureAllowed("menu") ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/40 px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white">Menu link</p>
                <p className="truncate text-[10px] text-silver-500">Digital menu page</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => void handleCopy(menuLink(restaurant.storeCode || restaurant.slug), "menu")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy menu link">
                  {copiedKey === "menu" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copiedKey === "menu" ? "Copied" : "Copy"}
                </button>
                <a href={menuLink(restaurant.storeCode || restaurant.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Open menu link">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
                </a>
              </div>
            </div>
          ) : null}
          {featureAllowed("queue") ? (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/40 px-2.5 py-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-white">Queue link</p>
                <p className="truncate text-[10px] text-silver-500">Waiting queue page</p>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button type="button" onClick={() => void handleCopy(queueLink(restaurant.storeCode || restaurant.slug), "queue")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy queue link">
                  {copiedKey === "queue" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                  {copiedKey === "queue" ? "Copied" : "Copy"}
                </button>
                <a href={queueLink(restaurant.storeCode || restaurant.slug)} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Open queue link">
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
                </a>
              </div>
            </div>
          ) : null}
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.08] bg-ink-950/40 px-2.5 py-2">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-white">Login page link</p>
              <p className="truncate text-[10px] text-silver-500">Owner login page</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button type="button" onClick={() => void handleCopy(loginPageLink, "login")} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Copy login page link">
                {copiedKey === "login" ? <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
                {copiedKey === "login" ? "Copied" : "Copy"}
              </button>
              <a href={loginPageLink} className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/20 hover:text-amber-300" aria-label="Open login page link">
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
              </a>
            </div>
          </div>
        </div>
      </div>
      ) : null}

      {restaurant.subscription?.inGrace ? (
        <div className="mt-3 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] px-3.5 py-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11.5px] leading-relaxed text-amber-100">
              <span className="font-semibold">Your plan has expired.</span>{" "}
              {restaurant.subscription.endDate
                ? `It ended on ${restaurant.subscription.endDate}. `
                : ""}
              Grace access ends in {restaurant.subscription.graceDaysLeft ?? 0} day
              {(restaurant.subscription.graceDaysLeft ?? 0) === 1 ? "" : "s"} — request a renewal to
              keep the console open.
            </p>
            <button
              type="button"
              onClick={() => void askForRenewal()}
              disabled={renewBusy}
              className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {renewBusy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              Request renewal
            </button>
          </div>
          {renewNotice ? (
            <p role="status" className="mt-2 text-[11px] leading-relaxed text-emerald-200">
              {renewNotice}
            </p>
          ) : null}
        </div>
      ) : null}

      {!activeTabAllowed ? (
        <div className="mt-5 rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4">
          <p className="text-[13px] font-semibold text-amber-200">This module is not included in your current plan.</p>
          <p className="mt-1 text-[11.5px] text-amber-100/80">Ask Silveri Connect admin to enable it, or use the modules already active on your account.</p>
        </div>
      ) : tab === "overview" ? (
        <>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] text-silver-500">
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5">
                <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                {summary.total ? `${summary.average.toFixed(2)} average` : "No ratings yet"}
              </span>
              <span>{summary.positive} positive · {summary.negative} negative</span>
            </div>
            <QuickRangePicker
              from={filters.from}
              to={filters.to}
              onApply={(from, to) => {
                setFilters({ from, to });
                setApplied({ from, to });
              }}
              onReset={() => {
                setFilters({ from: "", to: "" });
                setApplied({ from: "", to: "" });
              }}
            />
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {[
              { label: "QR scans", value: stats?.scans ?? 0, icon: QrCode, tone: "text-amber-400" },
              { label: "Button clicks", value: stats?.clicks ?? 0, icon: BarChart3, tone: "text-amber-400" },
              { label: "Positive (3–5★)", value: summary.positive, icon: Check, tone: "text-emerald-400" },
              { label: "Negative (1–2★)", value: summary.negative, icon: Star, tone: "text-red-400" },
            ].map((item) => (
              <StatCard
                key={item.label}
                label={item.label}
                value={item.value}
                icon={item.icon}
                tone={item.tone}
                loading={busy && !restaurant}
                error={error}
                empty="0"
              />
            ))}
          </div>

          {/* Upper half: activity feed + latest scans, side by side. */}
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
            <section className="panel p-5">
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Activity feed
                </h2>
                <span className="ml-auto text-[10.5px] text-silver-500">Latest {events.length} actions</span>
              </div>
              {events.length === 0 ? (
                <p className="mt-3 text-[12px] text-silver-500">
                  No activity yet. Share your QR, menu, or review link to get started.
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
                        {event.category && event.category !== "All" ? ` · ${event.category}` : ""}
                      </span>
                      <span className="shrink-0 text-[10px] text-silver-600">{timeAgo(event.ts)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Latest scans
              </h2>
              <p className="mt-1 text-[11px] text-silver-500">Every QR scan on this outlet</p>
              {events.filter((event) => event.type === "scan").length === 0 ? (
                <p className="mt-3 text-[12px] text-silver-500">No scans yet.</p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {events
                    .filter((event) => event.type === "scan")
                    .slice(0, 12)
                    .map((event, index) => (
                      <li
                        key={`${event.ts}-${index}`}
                        className="flex items-center gap-2 rounded-lg border border-white/[0.06] bg-ink-950/40 px-2.5 py-1.5"
                      >
                        <QrCode className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate text-[11.5px] text-silver-300">
                          QR scan
                          {event.category && event.category !== "All" ? ` · ${event.category}` : ""}
                        </span>
                        <span className="shrink-0 text-[10px] text-silver-600">{timeAgo(event.ts)}</span>
                      </li>
                    ))}
                </ul>
              )}
              {(restaurant.qrs ?? []).length > 0 ? (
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
          </div>

          {/* Lower half: bought products + rating breakdown, side by side. */}
          <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1fr_1fr]">
            <section className="panel p-5">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                My products
              </h2>
              <p className="mt-1 text-[11px] text-silver-500">
                {restaurant.subscription?.planLabel || restaurant.subscription?.plan
                  ? `Plan: ${restaurant.subscription.planLabel || restaurant.subscription.plan}`
                  : "No active plan"}
              </p>
              {(["review", "menu", "queue", "rewards"] as const).filter((key) => featureAllowed(key)).length === 0 ? (
                <p className="mt-3 text-[12px] text-silver-500">
                  No products enabled. Ask Silveri Connect admin to enable one.
                </p>
              ) : (
                <ul className="mt-3 space-y-1.5">
                  {(["review", "menu", "queue", "rewards"] as const)
                    .filter((key) => featureAllowed(key))
                    .map((key) => (
                      <li
                        key={key}
                        className="flex items-center gap-2 rounded-lg border border-white/[0.08] bg-ink-950/40 px-2.5 py-1.5"
                      >
                        <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                        <span className="text-[11.5px] font-semibold text-white">
                          {key === "review"
                            ? "QR Review"
                            : key === "menu"
                              ? "Digital Menu"
                              : key === "queue"
                                ? "Waiting Queue"
                                : "Digital Rewards"}
                        </span>
                        <span className="ml-auto text-[10px] text-silver-500">Active</span>
                      </li>
                    ))}
                </ul>
              )}
            </section>
            <RatingDonut byRating={stats?.byRating} />
          </div>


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
                      Left privately · no public review
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      ) : tab === "customers" ? (
        <div className="space-y-4">
          <CustomersPanel credential={credential} mode="reviews" />
        </div>
      ) : tab === "customers-queue" ? (
        <div className="space-y-4">
          <CustomersPanel credential={credential} mode="queue" />
        </div>
      ) : tab === "profile" ? (
        <OwnerProfilePanel
          credential={credential}
          restaurant={restaurant}
          onSaved={(next) => setRestaurant(next)}
        />
      ) : tab === "my-plan" ? (
        <OwnerPlanPanel restaurant={restaurant} />
      ) : tab === "texts" || tab === "texts-categories" || tab === "review-feedback" ? (
        <div className="mt-4 space-y-3">
          <TabLinkCard
            label="Review page link"
            description="Public review page for this outlet"
            url={publicLink(restaurant.storeCode || restaurant.slug)}
            copyKey="review-tab"
            copiedKey={copiedKey}
            onCopy={handleCopy}
            openLabel="Open review"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <HoverTabs
              label="Review sections"
              options={[
                { id: "texts" as const, label: "Review texts" },
                { id: "categories" as const, label: "Categories" },
                { id: "feedback" as const, label: "User reviews" },
              ]}
              value={reviewSubtab}
              onChange={(option) =>
                setTab(option === "texts" ? "texts" : option === "categories" ? "texts-categories" : "review-feedback")
              }
            />
            {reviewSubtab === "texts" ? (
              <button
                type="button"
                onClick={() =>
                  load(credential, applied)
                    .then(setRestaurant)
                    .catch((err) => setError(err instanceof Error ? err.message : "Refresh failed."))
                }
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
              </button>
            ) : null}
          </div>
          {reviewSubtab === "texts" ? (
            <ReviewTextsEditor scope="owner" credential={credential} />
          ) : reviewSubtab === "categories" ? (
            <OwnerCategoriesPanel credential={credential} />
          ) : (
            <OwnerReviewsPanel credential={credential} />
          )}
          <div className="mt-4">
            <HistoryPanel key="review-scan-log" credential={credential} modules={modules} kindFilter="scan" />
          </div>
        </div>
      ) : tab === "rewards" ? (
        <div className="mt-4 space-y-3">
          <TabLinkCard
            label="Dashboard link"
            description="Your owner console for this outlet"
            url={ownerDashboardLink}
            copyKey="rewards-dashboard"
            copiedKey={copiedKey}
            onCopy={handleCopy}
            openLabel="Open dashboard"
          />
          <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              <h2 className="text-[14px] font-semibold text-white">Digital Rewards is active</h2>
            </div>
            <p className="mt-1.5 text-[11.5px] leading-relaxed text-emerald-100/80">
              Your plan includes Digital Rewards. Ask Silveri Connect admin to set up the stamp card
              and repeat-visit offers for this outlet.
            </p>
          </div>
          <ul className="grid gap-2 sm:grid-cols-3">
            {["Digital stamp cards", "Repeat-visit rewards", "Customer insights"].map((feature) => (
              <li
                key={feature}
                className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11.5px] text-silver-300"
              >
                <Check className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                {feature}
              </li>
            ))}
          </ul>
        </div>
      ) : tab === "history" ? (
        <HistoryPanel key="history" credential={credential} modules={modules} />
      ) : tab === "menu" ? (
        <div className="mt-4 space-y-4">
          <TabLinkCard
            label="Menu link"
            description="Digital menu page for this outlet"
            url={menuLink(restaurant.storeCode || restaurant.slug)}
            copyKey="menu-tab"
            copiedKey={copiedKey}
            onCopy={handleCopy}
            openLabel="Open menu"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                load(credential, applied)
                  .then(setRestaurant)
                  .catch((err) => setError(err instanceof Error ? err.message : "Refresh failed."))
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
            </button>
          </div>
          <MenuManager credential={credential} />
        </div>
      ) : (
        <div className="mt-4 space-y-4">
          <TabLinkCard
            label="Queue link"
            description="Waiting queue page for this outlet"
            url={queueLink(restaurant.storeCode || restaurant.slug)}
            copyKey="queue-tab"
            copiedKey={copiedKey}
            onCopy={handleCopy}
            openLabel="Open queue"
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() =>
                load(credential, applied)
                  .then(setRestaurant)
                  .catch((err) => setError(err instanceof Error ? err.message : "Refresh failed."))
              }
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition-transform duration-150 hover:border-white/20 hover:text-amber-300 active:scale-90"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
            </button>
          </div>
          <QueueConsole credential={credential} />
        </div>
      )}
    </ConsoleShell>
      </ConfirmProvider>
    </ToastProvider>
  );
}

