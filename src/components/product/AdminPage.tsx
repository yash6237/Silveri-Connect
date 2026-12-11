import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import clsx from "clsx";
import {
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Store,
  Trash2,
  Users,
} from "lucide-react";
import {
  addQr,
  adminLogin,
  copyText,
  createRestaurant,
  deleteRestaurant,
  getAdminEntries,
  getAdminOverview,
  getBusinessPayments,
  listRestaurants,
  menuLink,
  ownerLink,
  queueLink,
  refreshPool,
  reviewQrLink,
  shortLink,
  updateRestaurant,
  type AdminOverview,
  type Payment,
  type RecentEvent,
  type Restaurant,
} from "../../lib/app-api";
import { slugify } from "../../lib/review";
import { ProductShell } from "./ProductShell";
import { ConsoleShell, type ConsoleNavGroup } from "./ConsoleShell";
import { EntriesTable } from "./admin/EntriesTable";
import { ReviewTextsEditor } from "./admin/ReviewTextsEditor";
import { StoreDetailsForm } from "./admin/StoreDetailsForm";

const TOKEN_KEY = "silveri_admin_token";

type Tab = "businesses" | "analytics";

type Filters = { restaurantId: string; from: string; to: string };

const EMPTY_FILTERS: Filters = { restaurantId: "", from: "", to: "" };

const PLAN_LABEL: Record<string, string> = {
  "1m": "1 month",
  "2m": "2 months",
  "3m": "3 months",
  "12m": "1 year",
};

type BusinessSort = "newest" | "name" | "plan-end" | "amount";

type EditForm = {
  ownerName: string;
  phone: string;
  category: string;
  plan: "" | "1m" | "2m" | "3m" | "12m";
  amount: string;
  startDate: string;
  endDate: string;
  status: "active" | "disabled";
};

function addMonths(startISO: string, plan: string): string {
  const months = plan === "1m" ? 1 : plan === "2m" ? 2 : plan === "3m" ? 3 : plan === "12m" ? 12 : 0;
  if (!months) return "";
  const base = startISO ? new Date(`${startISO}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return "";
  const day = base.getUTCDate();
  const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end.toISOString().slice(0, 10);
}

function planState(rest: Restaurant): { text: string; tone: string } {
  const sub = rest.subscription;
  if (rest.status === "disabled") return { text: "Disabled", tone: "border-red-500/30 bg-red-500/10 text-red-300" };
  if (!sub?.plan) return { text: "No plan", tone: "border-white/15 bg-white/5 text-silver-400" };
  if (sub.status === "expired") return { text: "Plan expired", tone: "border-red-500/30 bg-red-500/10 text-red-300" };
  const days = sub.daysLeft ?? 0;
  if (days <= 7) return { text: `${days} day${days === 1 ? "" : "s"} left`, tone: "border-amber-500/30 bg-amber-500/10 text-amber-300" };
  return { text: `${days} days left`, tone: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300" };
}


function downloadQr(canvasId: string, name: string) {
  const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = `${slugify(name)}-qr.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

function Stat({
  label,
  value,
  icon: Icon,
  tone,
}: {
  label: string;
  value: number | string;
  icon: typeof Store;
  tone?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        <Icon className={clsx("h-3.5 w-3.5", tone || "text-amber-400")} aria-hidden="true" />
        {label}
      </div>
      <p className="mt-1.5 font-display text-2xl font-semibold text-white">{value}</p>
    </div>
  );
}

function ratingTotals(stats: AdminOverview["totals"] | undefined) {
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
  const average = total > 0 ? weighted / total : 0;
  return { positive, negative, total, average };
}

export function AdminPage() {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  });
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("analytics");
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [activeQrId, setActiveQrId] = useState("");
  const [qrPurpose, setQrPurpose] = useState<"review" | "menu" | "queue">("review");
  const [copied, setCopied] = useState("");
  const [qrLabel, setQrLabel] = useState("");
  const [textsFor, setTextsFor] = useState("");
  const [entries, setEntries] = useState<RecentEvent[]>([]);
  const [entriesLoading, setEntriesLoading] = useState(false);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<Filters>(EMPTY_FILTERS);
  const [form, setForm] = useState({
    name: "",
    address: "",
    googleUrl: "",
    type: "restaurant" as "restaurant" | "salon" | "shop",
    review: true,
    menu: true,
    queue: false,
    brandName: "",
    storeCode: "",
    storeNumber: "",
    city: "",
    area: "",
    phone: "",
    hours: "",
    ownerName: "",
    category: "",
    avgServiceMin: "5",
    plan: "" as "" | "1m" | "2m" | "3m" | "12m",
    amount: "",
    startDate: "",
    endDate: "",
    ownerEmail: "",
    ownerPassword: "",
  });

  // Businesses table: filter / sort / paginate locally; the list endpoint
  // returns every store the admin owns anyway.
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "disabled" | "expired">("all");
  const [planFilter, setPlanFilter] = useState("all");
  const [sortBy, setSortBy] = useState<BusinessSort>("newest");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const [editing, setEditing] = useState<Restaurant | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    ownerName: "",
    phone: "",
    category: "",
    plan: "",
    amount: "",
    startDate: "",
    endDate: "",
    status: "active",
  });
  const [paymentsFor, setPaymentsFor] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);


  const load = useCallback(
    async (authToken: string, scope: Filters = EMPTY_FILTERS) => {
      const query = {
        restaurantId: scope.restaurantId || undefined,
        from: scope.from || undefined,
        to: scope.to || undefined,
      };
      const [list, summary] = await Promise.all([
        listRestaurants(authToken),
        getAdminOverview(authToken, query),
      ]);
      setRestaurants(list);
      setOverview(summary);
    },
    []
  );

  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        await load(token, appliedFilters);
      } catch (err) {
        if (!alive) return;
        setError(err instanceof Error ? err.message : "Could not load dashboard.");
        setToken("");
        try {
          localStorage.removeItem(TOKEN_KEY);
        } catch {
          /* ignore */
        }
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, appliedFilters, load]);

  useEffect(() => {
    if (!token || tab !== "analytics") return;
    let alive = true;
    (async () => {
      setEntriesLoading(true);
      try {
        const list = await getAdminEntries(token, {
          restaurantId: appliedFilters.restaurantId || undefined,
          from: appliedFilters.from || undefined,
          to: appliedFilters.to || undefined,
          limit: 300,
        });
        if (alive) setEntries(list);
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not load entries.");
      } finally {
        if (alive) setEntriesLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [token, tab, appliedFilters]);

  const flash = (key: string) => {
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? "" : current)), 2000);
  };

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await adminLogin(password);
      try {
        localStorage.setItem(TOKEN_KEY, data.token);
      } catch {
        /* ignore */
      }
      setToken(data.token);
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  };

  const handleLogout = () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* ignore */
    }
    setToken("");
    setRestaurants([]);
    setOverview(null);
    setSelectedId("");
  };

  const handleCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const created = await createRestaurant(token, {
        name: form.name.trim(),
        address: form.address.trim(),
        googleUrl: form.googleUrl.trim(),
        type: form.type,
        brandName: form.brandName.trim(),
        storeCode: form.storeCode.trim(),
        storeNumber: form.storeNumber.trim(),
        city: form.city.trim(),
        area: form.area.trim(),
        phone: form.phone.trim(),
        hours: form.hours.trim(),
        avgServiceMin: Math.max(0, Math.min(120, Number(form.avgServiceMin) || 0)),
        ownerName: form.ownerName.trim(),
        category: form.category.trim() || form.type,
        plan: form.plan || undefined,
        amount: form.plan ? Math.max(0, Number(form.amount) || 0) : undefined,
        startDate: form.plan ? form.startDate || undefined : undefined,
        endDate: form.plan ? form.endDate || undefined : undefined,
        modules: { review: form.review, menu: form.menu, queue: form.queue },
        ownerEmail: form.ownerEmail.trim(),
        ownerPassword: form.ownerPassword,
      });
      setForm({
        name: "",
        address: "",
        googleUrl: "",
        type: "restaurant",
        review: true,
        menu: true,
        queue: false,
        brandName: "",
        storeCode: "",
        storeNumber: "",
        city: "",
        area: "",
        phone: "",
        hours: "",
        ownerName: "",
        category: "",
        avgServiceMin: "5",
        plan: "",
        amount: "",
        startDate: "",
        endDate: "",
        ownerEmail: "",
        ownerPassword: "",
      });
      setSelectedId(created.id);
      setActiveQrId(created.qrs?.[0]?.id ?? "");
      setRestaurants((prev) => [created, ...prev.filter((rest) => rest.id !== created.id)]);
      setOverview((prev) =>
        prev
          ? { ...prev, restaurants: prev.restaurants + 1, qrCodes: prev.qrCodes + created.qrs.length }
          : prev
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create business.");
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (rest: Restaurant) => {
    if (
      !window.confirm(
        `Delete ${rest.name}? Its QR codes, scans, menu, queue and feedback will be permanently removed.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      await deleteRestaurant(token, rest.id);
      setRestaurants((prev) => prev.filter((item) => item.id !== rest.id));
      if (selectedId === rest.id) {
        setSelectedId("");
        setActiveQrId("");
      }
      if (textsFor === rest.id) setTextsFor("");
      if (editing?.id === rest.id) setEditing(null);
      if (paymentsFor === rest.id) setPaymentsFor("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete business.");
    } finally {
      setBusy(false);
    }
  };

  const openEdit = (rest: Restaurant) => {
    const sub = rest.subscription;
    setEditing(rest);
    setEditForm({
      ownerName: rest.ownerName || "",
      phone: rest.phone || "",
      category: rest.category || rest.type || "restaurant",
      plan: (sub?.plan || "") as EditForm["plan"],
      amount: sub?.amount ? String(sub.amount) : "",
      startDate: sub?.startDate || "",
      endDate: sub?.endDate || "",
      status: rest.status === "disabled" ? "disabled" : "active",
    });
  };

  const handleSaveEdit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setBusy(true);
    setError("");
    try {
      const updated = await updateRestaurant(token, editing.id, {
        ownerName: editForm.ownerName.trim(),
        phone: editForm.phone.trim(),
        category: editForm.category.trim(),
        plan: editForm.plan,
        amount: editForm.plan ? Math.max(0, Number(editForm.amount) || 0) : 0,
        startDate: editForm.plan ? editForm.startDate : "",
        endDate: editForm.plan ? editForm.endDate : "",
        status: editForm.status,
      });
      setRestaurants((prev) =>
        prev.map((item) =>
          item.id === updated.id
            ? { ...item, ...updated, qrs: updated.qrs ?? item.qrs, stats: item.stats }
            : item
        )
      );
      setEditing(null);
      if (paymentsFor === updated.id) await loadPayments(updated.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save business.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (rest: Restaurant) => {
    const nextStatus = rest.status === "disabled" ? "active" : "disabled";
    if (
      nextStatus === "disabled" &&
      !window.confirm(
        `Disable ${rest.name}? The owner cannot log in and public pages will show the business as unavailable. Data is kept.`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    try {
      const updated = await updateRestaurant(token, rest.id, { status: nextStatus });
      setRestaurants((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated, stats: item.stats } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change status.");
    } finally {
      setBusy(false);
    }
  };

  const loadPayments = async (businessId: string) => {
    setPaymentsLoading(true);
    try {
      const data = await getBusinessPayments(token, businessId);
      setPayments(data.payments);
    } catch {
      setPayments([]);
    } finally {
      setPaymentsLoading(false);
    }
  };

  const togglePayments = async (businessId: string) => {
    if (paymentsFor === businessId) {
      setPaymentsFor("");
      return;
    }
    setPaymentsFor(businessId);
    setPayments([]);
    await loadPayments(businessId);
  };

  const handleAddQr = async (rest: Restaurant, forPurpose: "review" | "menu" | "queue") => {
    setBusy(true);
    setError("");
    try {
      const { restaurant: updated, qr } = await addQr(token, rest.id, qrLabel.trim(), forPurpose);
      setQrLabel("");
      setSelectedId(updated.id);
      setActiveQrId(qr.id);
      setRestaurants((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add QR.");
    } finally {
      setBusy(false);
    }
  };

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyText(text);
    if (ok) flash(key);
  };

  const handleRefreshPool = async (rest: Restaurant) => {
    setBusy(true);
    setError("");
    try {
      const result = await refreshPool(token, rest.id);
      flash(`pool-${rest.id}`);
      if (result.poolSource !== "ai") {
        setError("AI was busy, so starter drafts were saved. Try again in a minute.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not refresh reviews.");
    } finally {
      setBusy(false);
    }
  };

  const selected = useMemo(
    () => restaurants.find((item) => item.id === selectedId) ?? null,
    [restaurants, selectedId]
  );

  const visibleBusinesses = useMemo(() => {
    const query = search.trim().toLowerCase();
    const list = restaurants.filter((rest) => {
      if (query) {
        const haystack = [
          rest.name,
          rest.brandName,
          rest.ownerName,
          rest.owner?.email,
          rest.phone,
          rest.storeCode,
          rest.city,
          rest.area,
          rest.category,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      const sub = rest.subscription;
      if (statusFilter === "active" && (rest.status === "disabled" || sub?.status === "expired")) {
        return false;
      }
      if (statusFilter === "disabled" && rest.status !== "disabled") return false;
      if (
        statusFilter === "expired" &&
        (sub?.status !== "expired" || rest.status === "disabled")
      ) {
        return false;
      }
      if (planFilter !== "all" && (sub?.plan || "") !== planFilter) return false;
      return true;
    });
    return list.sort((a, b) => {
      if (sortBy === "name") return a.name.localeCompare(b.name);
      if (sortBy === "amount") {
        return (b.subscription?.amount ?? 0) - (a.subscription?.amount ?? 0);
      }
      if (sortBy === "plan-end") {
        return (a.subscription?.endDate || "9999-12-31").localeCompare(
          b.subscription?.endDate || "9999-12-31"
        );
      }
      return String(b.createdAt).localeCompare(String(a.createdAt));
    });
  }, [restaurants, search, statusFilter, planFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(visibleBusinesses.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedBusinesses = visibleBusinesses.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const summary = ratingTotals(overview?.totals);

  /* ----------------------------- Login screen ---------------------------- */
  if (!token) {
    return (
      <ProductShell maxWidth="max-w-md" label="Console">
        <div className="mx-auto mt-8 w-full max-w-sm">
          <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-white">Super admin console</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
              Sign in to manage every business, product, QR code and analytics entry.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Admin password
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  autoComplete="current-password"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  placeholder="••••••••"
                />
              </label>

              {error ? (
                <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                  {error}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={busy || password.length < 1}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </form>
          </div>
        </div>
      </ProductShell>
    );
  }

  const adminNav: ConsoleNavGroup[] = [
    {
      items: [
        { id: "analytics", label: "Dashboard", icon: BarChart3 },
        { id: "businesses", label: "Businesses", icon: Store },
      ],
    },
  ];

  /* ------------------------------ Dashboard ------------------------------ */
  return (
    <ConsoleShell
      role="admin"
      title={tab === "businesses" ? "Businesses" : "Dashboard"}
      subtitle="All businesses, products, QR codes, review texts and tracked actions."
      nav={adminNav}
      active={tab}
      onNavigate={(id) => setTab(id as Tab)}
      actions={
        <>
          <button
            type="button"
            onClick={() =>
              load(token, appliedFilters).catch((err) =>
                setError(err instanceof Error ? err.message : "Refresh failed.")
              )
            }
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-red-400/40 hover:text-red-300"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
          </button>
        </>
      }
    >
      {error ? (
        <p role="alert" className="mb-4 rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-300">
          {error}
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Stat label="Businesses" value={overview?.restaurants ?? restaurants.length} icon={Store} />
        <Stat label="QR codes" value={overview?.qrCodes ?? 0} icon={QrCode} />
        <Stat label="QR scans" value={overview?.totals.scans ?? 0} icon={Users} />
        <Stat label="Button clicks" value={overview?.totals.clicks ?? 0} icon={BarChart3} />
        <Stat
          label="Feedback"
          value={overview?.feedback ?? 0}
          icon={ShieldCheck}
          tone="text-emerald-400"
        />
      </div>

      {tab === "businesses" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-[0.85fr_1fr]">
          {/* Create form */}
          <section className="panel h-fit p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
                <Plus className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h2 className="text-[13.5px] font-semibold text-white">Add a business</h2>
                <p className="text-[11px] text-silver-500">Reviews, menu, queue — pick what they need.</p>
              </div>
            </div>

            <form onSubmit={handleCreate} className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Business name
                </span>
                <input
                  required
                  value={form.name}
                  onChange={(event) => setForm((f) => ({ ...f, name: event.target.value }))}
                  placeholder="Café Silveri"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Brand <span className="text-silver-600">(chain)</span>
                  </span>
                  <input
                    value={form.brandName}
                    onChange={(event) => setForm((f) => ({ ...f, brandName: event.target.value }))}
                    placeholder="Chai Point"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Store code
                  </span>
                  <input
                    value={form.storeCode}
                    onChange={(event) => setForm((f) => ({ ...f, storeCode: event.target.value }))}
                    placeholder="mcd-koramangala-412"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 font-mono text-[11.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Store no.
                  </span>
                  <input
                    value={form.storeNumber}
                    onChange={(event) => setForm((f) => ({ ...f, storeNumber: event.target.value }))}
                    placeholder="412"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Avg min / guest
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={form.avgServiceMin}
                    onChange={(event) => setForm((f) => ({ ...f, avgServiceMin: event.target.value }))}
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Owner name
                  </span>
                  <input
                    value={form.ownerName}
                    onChange={(event) => setForm((f) => ({ ...f, ownerName: event.target.value }))}
                    placeholder="Rahul Sharma"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Owner phone
                  </span>
                  <input
                    value={form.phone}
                    onChange={(event) => setForm((f) => ({ ...f, phone: event.target.value }))}
                    placeholder="+91 98765 43210"
                    inputMode="tel"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Category
                  </span>
                  <input
                    value={form.category}
                    onChange={(event) => setForm((f) => ({ ...f, category: event.target.value }))}
                    placeholder="Cafe, salon, retail…"
                    list="business-categories"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                  <datalist id="business-categories">
                    <option value="Restaurant" />
                    <option value="Cafe" />
                    <option value="Salon" />
                    <option value="Spa" />
                    <option value="Clinic" />
                    <option value="Retail" />
                  </datalist>
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Location <span className="text-silver-600">(area / city)</span>
                  </span>
                  <input
                    value={[form.area, form.city].filter(Boolean).join(", ")}
                    onChange={(event) => {
                      const [area, ...rest] = event.target.value.split(",");
                      setForm((f) => ({
                        ...f,
                        area: area?.trim() ?? "",
                        city: rest.join(",").trim(),
                      }));
                    }}
                    placeholder="Koramangala, Bengaluru"
                    className="mt-1.5 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Subscription <span className="text-silver-600">(optional now, editable later)</span>
                </p>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  <label className="block">
                    <span className="text-[10px] text-silver-500">Plan</span>
                    <select
                      value={form.plan}
                      onChange={(event) => {
                        const plan = event.target.value as typeof form.plan;
                        setForm((f) => ({
                          ...f,
                          plan,
                          startDate: plan ? f.startDate || new Date().toISOString().slice(0, 10) : "",
                          endDate: plan
                            ? addMonths(f.startDate || new Date().toISOString().slice(0, 10), plan)
                            : "",
                        }));
                      }}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                    >
                      <option value="">No plan</option>
                      <option value="1m">1 month</option>
                      <option value="2m">2 months</option>
                      <option value="3m">3 months</option>
                      <option value="12m">1 year</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-silver-500">Amount (₹)</span>
                    <input
                      type="number"
                      min={0}
                      value={form.amount}
                      onChange={(event) => setForm((f) => ({ ...f, amount: event.target.value }))}
                      placeholder="4999"
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-silver-500">Start</span>
                    <input
                      type="date"
                      value={form.startDate}
                      onChange={(event) => {
                        const startDate = event.target.value;
                        setForm((f) => ({
                          ...f,
                          startDate,
                          endDate: f.plan ? addMonths(startDate, f.plan) : "",
                        }));
                      }}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] text-silver-500">End (auto)</span>
                    <input
                      type="date"
                      value={form.endDate}
                      onChange={(event) => setForm((f) => ({ ...f, endDate: event.target.value }))}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Type
                  </span>
                  <select
                    value={form.type}
                    onChange={(event) =>
                      setForm((f) => ({ ...f, type: event.target.value as typeof f.type }))
                    }
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-sm text-white focus:border-amber-500/50 focus:outline-none"
                  >
                    <option value="restaurant">Restaurant / café</option>
                    <option value="salon">Salon / clinic</option>
                    <option value="shop">Shop / other</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Address <span className="text-silver-600">(optional)</span>
                  </span>
                  <input
                    value={form.address}
                    onChange={(event) => setForm((f) => ({ ...f, address: event.target.value }))}
                    placeholder="FC Road, Pune"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-ink-950/40 p-2.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Products
                </p>
                <div className="mt-1.5 grid gap-1.5">
                  {(
                    [
                      { key: "review", label: "QR reviews", hint: "Google review flow" },
                      { key: "menu", label: "Digital menu", hint: "Items + photos" },
                      { key: "queue", label: "Waiting queue", hint: "Tokens + live status" },
                    ] as const
                  ).map((item) => (
                    <label key={item.key} className="flex cursor-pointer items-center gap-2 text-[11.5px] text-silver-300">
                      <input
                        type="checkbox"
                        checked={form[item.key]}
                        onChange={(event) =>
                          setForm((f) => ({ ...f, [item.key]: event.target.checked }))
                        }
                        className="h-3.5 w-3.5 accent-amber-500"
                      />
                      <span className="font-medium text-silver-200">{item.label}</span>
                      <span className="text-silver-600">· {item.hint}</span>
                    </label>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Google review link{" "}
                  <span className="text-silver-600">{form.review ? "" : "(review off)"}</span>
                </span>
                <input
                  value={form.googleUrl}
                  onChange={(event) => setForm((f) => ({ ...f, googleUrl: event.target.value }))}
                  placeholder="https://g.page/r/…/review"
                  inputMode="url"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Owner email <span className="text-silver-600">(optional)</span>
                  </span>
                  <input
                    type="email"
                    value={form.ownerEmail}
                    onChange={(event) => setForm((f) => ({ ...f, ownerEmail: event.target.value }))}
                    placeholder="owner@shop.com"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Owner password
                  </span>
                  <input
                    type="password"
                    value={form.ownerPassword}
                    onChange={(event) => setForm((f) => ({ ...f, ownerPassword: event.target.value }))}
                    placeholder="min 6 characters"
                    autoComplete="new-password"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={busy || !form.name.trim() || (form.review && !form.googleUrl.trim())}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                Create business
              </button>
            </form>
          </section>

          {/* Business list */}
          <section className="space-y-2.5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Businesses
                </h2>
                <span className="text-[11px] text-silver-600">
                  {visibleBusinesses.length} of {restaurants.length} shown
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
                <label className="block">
                  <span className="sr-only">Search businesses</span>
                  <input
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      setPage(1);
                    }}
                    placeholder="Search name, owner, phone, city…"
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="sr-only">Filter by status</span>
                  <select
                    value={statusFilter}
                    onChange={(event) => {
                      setStatusFilter(event.target.value as typeof statusFilter);
                      setPage(1);
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="all">All statuses</option>
                    <option value="active">Active</option>
                    <option value="expired">Plan expired</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </label>
                <label className="block">
                  <span className="sr-only">Filter by plan</span>
                  <select
                    value={planFilter}
                    onChange={(event) => {
                      setPlanFilter(event.target.value);
                      setPage(1);
                    }}
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="all">All plans</option>
                    {Object.entries(PLAN_LABEL).map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                    <option value="">No plan</option>
                  </select>
                </label>
                <label className="block">
                  <span className="sr-only">Sort businesses</span>
                  <select
                    value={sortBy}
                    onChange={(event) => setSortBy(event.target.value as BusinessSort)}
                    className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="newest">Newest first</option>
                    <option value="name">Name A–Z</option>
                    <option value="plan-end">Expiry soonest</option>
                    <option value="amount">Amount high → low</option>
                  </select>
                </label>
                <select
                  aria-label="Rows per page"
                  value={pageSize}
                  onChange={(event) => {
                    setPageSize(Number(event.target.value));
                    setPage(1);
                  }}
                  className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none lg:w-auto"
                >
                  {[10, 25, 50].map((size) => (
                    <option key={size} value={size}>
                      {size} / page
                    </option>
                  ))}
                </select>
              </div>

              {/* Table header — hidden on phones where rows stack instead. */}
              <div className="hidden grid-cols-[2fr_1.1fr_1fr_0.9fr_auto] gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-silver-500 lg:grid">
                <span>Business</span>
                <span>Owner</span>
                <span>Plan</span>
                <span>Expiry</span>
                <span className="text-right">Actions</span>
              </div>
            </div>

            {visibleBusinesses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
                <QrCode className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
                <p className="mt-2 text-[12.5px] text-silver-400">
                  {restaurants.length === 0
                    ? "No businesses yet. Add the first one on the left."
                    : "No businesses match these filters."}
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {pagedBusinesses.map((rest) => {
                  const isOpen = rest.id === selectedId;
                  const modules = rest.modules ?? { review: true, menu: false, queue: false };
                  const reviewBase = reviewQrLink(rest.storeCode || rest.slug, rest.id, "");
                  const purposes = [
                    modules.review ? { id: "review" as const, label: "Review" } : null,
                    modules.menu ? { id: "menu" as const, label: "Menu" } : null,
                    modules.queue ? { id: "queue" as const, label: "Queue" } : null,
                  ].filter(Boolean) as Array<{ id: "review" | "menu" | "queue"; label: string }>;
                  const purpose = purposes.some((item) => item.id === qrPurpose)
                    ? qrPurpose
                    : purposes[0]?.id ?? "review";
                  const purposeQrs = (rest.qrs ?? []).filter(
                    (qr) => (qr.purpose ?? "review") === purpose
                  );
                  const activeQr =
                    purposeQrs.find((qr) => qr.id === activeQrId) ?? purposeQrs[0] ?? null;
                  const storeRef = rest.storeCode || rest.slug;
                  const activeUrl = reviewQrLink(storeRef, rest.id, activeQr?.id ?? "");
                  const menuUrl = menuLink(storeRef);
                  const queueUrl = queueLink(storeRef);
                  const own = rest.ownerToken ? ownerLink(rest.ownerToken) : "";
                  const qrValue =
                    purpose === "menu" ? menuUrl : purpose === "queue" ? queueUrl : activeUrl;
                  return (
                    <li key={rest.id} className="rounded-2xl border border-white/10 bg-ink-900/60">
                      <div className="grid gap-3 p-3.5 lg:grid-cols-[2fr_1.1fr_1fr_0.9fr_auto] lg:items-center">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold uppercase text-silver-200">
                            {rest.name.slice(0, 2)}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-semibold text-white">
                              {rest.name}
                            </p>
                            <p className="truncate text-[11px] text-silver-500">
                              {rest.brandName && rest.brandName !== rest.name
                                ? `${rest.brandName} · `
                                : ""}
                              {rest.category || rest.type || "restaurant"}
                              {rest.area || rest.city
                                ? ` · ${[rest.area, rest.city].filter(Boolean).join(", ")}`
                                : ""}
                            </p>
                            <p className="truncate text-[10.5px] text-silver-600">
                              /{rest.storeCode || rest.slug} ·{" "}
                              {[
                                modules.review ? "reviews" : "",
                                modules.menu ? "menu" : "",
                                modules.queue ? "queue" : "",
                              ]
                                .filter(Boolean)
                                .join(" · ")}{" "}
                              · {rest.stats?.scans ?? 0} scans
                            </p>
                          </div>
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-silver-200">
                            {rest.ownerName || "—"}
                          </p>
                          <p className="truncate text-[10.5px] text-silver-500">
                            {rest.phone || rest.owner?.email || "No contact"}
                          </p>
                        </div>

                        <div className="min-w-0">
                          <p className="truncate text-[12px] font-medium text-silver-200">
                            {rest.subscription?.plan
                              ? PLAN_LABEL[rest.subscription.plan] || rest.subscription.planLabel
                              : "No plan"}
                          </p>
                          <p className="truncate text-[10.5px] text-silver-500">
                            {rest.subscription?.amount
                              ? `₹${rest.subscription.amount.toLocaleString("en-IN")}`
                              : "—"}
                          </p>
                        </div>

                        <div className="min-w-0 space-y-1">
                          <p className="truncate text-[12px] font-medium text-silver-200">
                            {rest.subscription?.endDate || "—"}
                          </p>
                          <span
                            className={clsx(
                              "inline-flex items-center rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold",
                              planState(rest).tone
                            )}
                          >
                            {planState(rest).text}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                          <button
                            type="button"
                            onClick={() => {
                              if (isOpen) {
                                setSelectedId("");
                                setActiveQrId("");
                                setTextsFor("");
                              } else {
                                setSelectedId(rest.id);
                                setActiveQrId(rest.qrs?.[0]?.id ?? "");
                              }
                            }}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
                          >
                            <ChevronDown
                              className={clsx("h-3.5 w-3.5 transition", isOpen && "rotate-180")}
                              aria-hidden="true"
                            />
                            {isOpen ? "Hide" : "View"}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(rest)}
                            className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleToggleStatus(rest)}
                            className={clsx(
                              "inline-flex min-h-[32px] items-center rounded-lg border px-2 text-[10.5px] font-semibold transition disabled:opacity-50",
                              rest.status === "disabled"
                                ? "border-emerald-500/25 text-emerald-300 hover:border-emerald-500/50"
                                : "border-white/10 text-silver-300 hover:border-white/30 hover:text-white"
                            )}
                          >
                            {rest.status === "disabled" ? "Enable" : "Disable"}
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(rest)}
                            aria-label={`Delete ${rest.name}`}
                            className="inline-flex min-h-[32px] items-center rounded-lg border border-red-500/25 px-2 text-[10.5px] font-semibold text-red-300/90 transition hover:border-red-500/45 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {isOpen ? (
                        <div className="border-t border-white/[0.08] p-3.5">
                          <div className="grid gap-4 sm:grid-cols-[auto_1fr]">
                            <div className="flex flex-col items-center gap-2">
                              {purposes.length > 1 ? (
                                <div className="flex rounded-lg border border-white/10 bg-ink-950/60 p-0.5">
                                  {purposes.map((item) => (
                                    <button
                                      key={item.id}
                                      type="button"
                                      onClick={() => setQrPurpose(item.id)}
                                      aria-pressed={purpose === item.id}
                                      className={clsx(
                                        "inline-flex min-h-[26px] items-center rounded-md px-2 text-[9.5px] font-semibold transition",
                                        purpose === item.id
                                          ? "bg-amber-500 text-ink-950"
                                          : "text-silver-400 hover:text-silver-200"
                                      )}
                                    >
                                      {item.label}
                                    </button>
                                  ))}
                                </div>
                              ) : null}
                              <div className="rounded-xl border border-white/10 bg-white p-2">
                                <QRCodeCanvas
                                  id={`admin-main-qr-${rest.id}`}
                                  value={qrValue}
                                  size={1024}
                                  level="M"
                                  marginSize={2}
                                  bgColor="#ffffff"
                                  fgColor="#080604"
                                  className="block"
                                  style={{ width: 118, height: 118 }}
                                />
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadQr(
                                    `admin-main-qr-${rest.id}`,
                                    `${rest.name} ${purpose}`
                                  )
                                }
                                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-amber-500 px-2.5 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400"
                              >
                                <Download className="h-3 w-3" aria-hidden="true" /> Download{" "}
                                {purpose} QR
                              </button>
                            </div>

                            <div className="min-w-0 space-y-2.5">
                              {modules.review ? (
                                <div>
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                    Review link · {activeQr?.label ?? "Main counter"}
                                  </p>
                                  <div className="mt-1 flex items-center gap-2">
                                    <p className="min-w-0 flex-1 break-all text-[11px] text-silver-300">
                                      {activeUrl}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() => handleCopy(activeUrl, `qr-${rest.id}`)}
                                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                                    >
                                      {copied === `qr-${rest.id}` ? <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                                      Copy
                                    </button>
                                  </div>
                                  <p className="mt-1 break-all text-[10px] text-silver-600">
                                    Base page: {reviewBase}
                                  </p>
                                </div>
                              ) : null}

                              {activeQr?.code ? (
                                <div>
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                    Short link · prints shorter, resolves to {activeQr.purpose ?? "review"}
                                  </p>
                                  <div className="mt-1 flex items-center gap-2">
                                    <p className="min-w-0 flex-1 break-all font-mono text-[11px] text-amber-200">
                                      {shortLink(activeQr.code)}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopy(shortLink(activeQr.code as string), `short-${rest.id}`)
                                      }
                                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-amber-500/30 bg-amber-500/10 px-2 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15"
                                    >
                                      {copied === `short-${rest.id}` ? (
                                        <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                                      ) : (
                                        <Copy className="h-3 w-3" aria-hidden="true" />
                                      )}
                                      Copy
                                    </button>
                                  </div>
                                </div>
                              ) : null}

                              <div className="flex flex-wrap gap-1.5">
                                {modules.menu ? (
                                  <a
                                    href={menuUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" /> Menu page
                                  </a>
                                ) : null}
                                {modules.queue ? (
                                  <a
                                    href={queueUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" /> Queue page
                                  </a>
                                ) : null}
                                {own ? (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(own, `own-${rest.id}`)}
                                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                                  >
                                    {copied === `own-${rest.id}` ? <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" /> : <Copy className="h-3 w-3" aria-hidden="true" />}
                                    Owner link
                                  </button>
                                ) : null}
                                {rest.owner?.email ? (
                                  <span className="inline-flex min-h-[30px] items-center rounded-md border border-white/[0.08] px-2 text-[10px] text-silver-500">
                                    {rest.owner.email}
                                  </span>
                                ) : null}
                              </div>

                              {modules.review ? (
                                <div className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                    QR codes ({rest.qrs?.length ?? 0})
                                  </p>
                                  <ul className="mt-1.5 space-y-1">
                                    {(rest.qrs ?? []).map((qr) => {
                                      const isActive = qr.id === activeQr?.id;
                                      return (
                                        <li key={qr.id}>
                                          <button
                                            type="button"
                                            onClick={() => setActiveQrId(qr.id)}
                                            aria-pressed={isActive}
                                            className={clsx(
                                              "flex w-full items-center justify-between gap-2 rounded-lg border px-2 py-1.5 text-left text-[11px] transition",
                                              isActive
                                                ? "border-amber-500/40 bg-amber-500/[0.08] text-amber-200"
                                                : "border-transparent text-silver-300 hover:border-white/10 hover:bg-white/[0.03]"
                                            )}
                                          >
                                            <span className="truncate">{qr.label}</span>
                                            <span className="shrink-0 text-[10px] text-silver-500">
                                              {qr.stats?.scans ?? 0} scans · {qr.stats?.clicks ?? 0} clicks
                                            </span>
                                          </button>
                                        </li>
                                      );
                                    })}
                                  </ul>
                                  <div className="mt-2 flex gap-1.5">
                                    <input
                                      value={qrLabel}
                                      onChange={(event) => setQrLabel(event.target.value)}
                                      placeholder="Table 4 / Counter"
                                      className="min-h-[34px] min-w-0 flex-1 rounded-lg border border-white/10 bg-ink-900/80 px-2.5 text-[11px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                                    />
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => handleAddQr(rest, purpose)}
                                      className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15 disabled:opacity-50"
                                    >
                                      <Plus className="h-3 w-3" aria-hidden="true" /> Add
                                    </button>
                                  </div>
                                </div>
                              ) : null}

                              <div className="flex flex-wrap gap-1.5">
                                {modules.review ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setTextsFor((current) => (current === rest.id ? "" : rest.id))}
                                      className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 hover:bg-white/[0.05]"
                                    >
                                      {textsFor === rest.id ? "Hide texts" : "Edit review texts"}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleRefreshPool(rest)}
                                      className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 hover:bg-white/[0.05] disabled:opacity-50"
                                    >
                                      <RefreshCw className="h-3 w-3" aria-hidden="true" />
                                      {copied === `pool-${rest.id}` ? "Refreshed" : "Refresh AI"}
                                    </button>
                                  </>
                                ) : null}
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleDelete(rest)}
                                  className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-red-500/25 px-2.5 text-[10.5px] font-semibold text-red-300/90 transition hover:border-red-500/45 hover:bg-red-500/10 disabled:opacity-50"
                                >
                                  <Trash2 className="h-3 w-3" aria-hidden="true" /> Delete
                                </button>
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 rounded-xl border border-white/10 bg-ink-950/40 p-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                Subscription
                              </h3>
                              <button
                                type="button"
                                onClick={() => openEdit(rest)}
                                className="inline-flex min-h-[30px] items-center rounded-lg border border-white/15 px-2.5 text-[10.5px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
                              >
                                Edit plan
                              </button>
                            </div>
                            <dl className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Plan</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.plan
                                    ? PLAN_LABEL[rest.subscription.plan] || rest.subscription.planLabel
                                    : "No plan"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Amount</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.amount
                                    ? `₹${rest.subscription.amount.toLocaleString("en-IN")}`
                                    : "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Period</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.startDate || "—"} → {rest.subscription?.endDate || "—"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Days left</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.daysLeft === null ||
                                  rest.subscription?.daysLeft === undefined
                                    ? "—"
                                    : rest.subscription.daysLeft}
                                </dd>
                              </div>
                            </dl>
                            <button
                              type="button"
                              onClick={() => void togglePayments(rest.id)}
                              className="mt-2 text-[10.5px] font-semibold text-silver-400 underline-offset-2 transition hover:text-white hover:underline"
                            >
                              {paymentsFor === rest.id ? "Hide payment history" : "Payment history"}
                            </button>
                            {paymentsFor === rest.id ? (
                              paymentsLoading ? (
                                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-silver-500">
                                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Loading…
                                </p>
                              ) : payments.length === 0 ? (
                                <p className="mt-2 text-[11px] text-silver-500">No payments recorded yet.</p>
                              ) : (
                                <div className="mt-2 overflow-x-auto">
                                  <table className="w-full text-left text-[11px]">
                                    <thead className="text-[9px] uppercase tracking-[0.12em] text-silver-600">
                                      <tr>
                                        <th className="py-1 pr-3 font-semibold">Date</th>
                                        <th className="py-1 pr-3 font-semibold">Plan</th>
                                        <th className="py-1 pr-3 font-semibold">Amount</th>
                                        <th className="py-1 font-semibold">Note</th>
                                      </tr>
                                    </thead>
                                    <tbody className="text-silver-300">
                                      {payments.map((payment) => (
                                        <tr key={payment.id} className="border-t border-white/[0.06]">
                                          <td className="py-1.5 pr-3 whitespace-nowrap">
                                            {payment.paidAt.slice(0, 10)}
                                          </td>
                                          <td className="py-1.5 pr-3">
                                            {PLAN_LABEL[payment.plan] || payment.plan || "—"}
                                          </td>
                                          <td className="py-1.5 pr-3">
                                            ₹{payment.amount.toLocaleString("en-IN")}
                                          </td>
                                          <td className="py-1.5 text-silver-500">{payment.note || "—"}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              )
                            ) : null}
                          </div>

                          <div className="mt-3">
                            <StoreDetailsForm
                              token={token}
                              restaurant={rest}
                              onSaved={(next) =>
                                setRestaurants((prev) =>
                                  prev.map((item) =>
                                    item.id === next.id
                                      ? { ...item, ...next, qrs: item.qrs, owner: item.owner, stats: item.stats }
                                      : item
                                  )
                                )
                              }
                            />
                          </div>

                          {textsFor === rest.id ? (
                            <div className="mt-3">
                              <ReviewTextsEditor scope="admin" credential={token} businessId={rest.id} />
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}

            {visibleBusinesses.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-silver-600">
                  Page {safePage} of {totalPages} · {(safePage - 1) * pageSize + 1}–
                  {Math.min(safePage * pageSize, visibleBusinesses.length)} of{" "}
                  {visibleBusinesses.length}
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage(safePage - 1)}
                    className="inline-flex min-h-[32px] items-center rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage(safePage + 1)}
                    className="inline-flex min-h-[32px] items-center rounded-lg border border-white/10 px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {/* Filters */}
          <section className="panel p-4">
            <div className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto] sm:items-end">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Business
                </span>
                <select
                  value={filters.restaurantId}
                  onChange={(event) => setFilters((f) => ({ ...f, restaurantId: event.target.value }))}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                >
                  <option value="">All businesses</option>
                  {restaurants.map((rest) => (
                    <option key={rest.id} value={rest.id}>
                      {rest.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  From
                </span>
                <input
                  type="date"
                  value={filters.from}
                  onChange={(event) => setFilters((f) => ({ ...f, from: event.target.value }))}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  To
                </span>
                <input
                  type="date"
                  value={filters.to}
                  onChange={(event) => setFilters((f) => ({ ...f, to: event.target.value }))}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setAppliedFilters(filters)}
                  className="inline-flex min-h-[40px] items-center rounded-xl bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Apply
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilters(EMPTY_FILTERS);
                    setAppliedFilters(EMPTY_FILTERS);
                  }}
                  className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 px-3 text-[11.5px] font-semibold text-silver-300 transition hover:border-white/20"
                >
                  Reset
                </button>
              </div>
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <Stat label="Positive (3–5★)" value={summary.positive} icon={Check} tone="text-emerald-400" />
            <Stat label="Negative (1–2★)" value={summary.negative} icon={ShieldCheck} tone="text-red-400" />
            <Stat label="Average rating" value={summary.total ? summary.average.toFixed(2) : "—"} icon={BarChart3} />
            <Stat label="Button clicks" value={overview?.totals.clicks ?? 0} icon={ExternalLink} />
          </div>

          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Rating breakdown
            </h2>
            <ul className="mt-3 space-y-2.5">
              {[5, 4, 3, 2, 1].map((value) => {
                const count = Number(overview?.totals.byRating?.[String(value)] ?? 0);
                const max = Math.max(1, ...Object.values(overview?.totals.byRating ?? {}).map(Number));
                const pct = Math.round((count / max) * 100);
                return (
                  <li key={value} className="flex items-center gap-3">
                    <span className="w-8 shrink-0 text-[11.5px] font-semibold text-silver-300">{value}★</span>
                    <span className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <span
                        className={clsx(
                          "block h-full rounded-full",
                          value >= 3 ? "bg-emerald-400/80" : "bg-red-400/70"
                        )}
                        style={{ width: `${pct}%` }}
                      />
                    </span>
                    <span className="w-8 shrink-0 text-right text-[11px] text-silver-500">{count}</span>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Entries
              </h2>
              <span className="text-[10.5px] text-silver-600">
                {entriesLoading ? "Loading…" : `${entries.length} rows`}
              </span>
            </div>
            <div className="mt-3">
              {entriesLoading ? (
                <div className="flex items-center gap-2 py-4 text-[12px] text-silver-400">
                  <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
                  Loading tracked actions…
                </div>
              ) : (
                <EntriesTable entries={entries} businesses={restaurants} />
              )}
            </div>
          </section>
        </div>
      )}

      {selected ? (
        <p className="mt-4 text-center text-[11px] text-silver-600">
          Tip: print the PNG and place it at the counter. Every scan, rating, picked text and button
          click is tracked with IP and device.
        </p>
      ) : null}

      {editing ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={`Edit ${editing.name}`}
        >
          <form
            onSubmit={(event) => void handleSaveEdit(event)}
            className="my-8 w-full max-w-lg rounded-2xl border border-white/15 bg-[#0d0d0d] p-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">Edit business</h2>
                <p className="mt-0.5 text-[11.5px] text-silver-500">
                  {editing.name} · /{editing.storeCode || editing.slug}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg border border-white/10 px-2 py-1 text-[11px] font-semibold text-silver-400 transition hover:text-white"
              >
                Close
              </button>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Owner name
                </span>
                <input
                  value={editForm.ownerName}
                  onChange={(event) =>
                    setEditForm((f) => ({ ...f, ownerName: event.target.value }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Owner phone
                </span>
                <input
                  value={editForm.phone}
                  onChange={(event) => setEditForm((f) => ({ ...f, phone: event.target.value }))}
                  inputMode="tel"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Category
                </span>
                <input
                  value={editForm.category}
                  onChange={(event) => setEditForm((f) => ({ ...f, category: event.target.value }))}
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Status
                </span>
                <select
                  value={editForm.status}
                  onChange={(event) =>
                    setEditForm((f) => ({
                      ...f,
                      status: event.target.value as EditForm["status"],
                    }))
                  }
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                >
                  <option value="active">Active</option>
                  <option value="disabled">Disabled</option>
                </select>
              </label>
            </div>

            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Subscription
              </p>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <label className="block">
                  <span className="text-[10px] text-silver-500">Plan</span>
                  <select
                    value={editForm.plan}
                    onChange={(event) => {
                      const plan = event.target.value as EditForm["plan"];
                      setEditForm((f) => ({
                        ...f,
                        plan,
                        startDate: plan ? f.startDate || new Date().toISOString().slice(0, 10) : "",
                        endDate: plan
                          ? addMonths(f.startDate || new Date().toISOString().slice(0, 10), plan)
                          : "",
                      }));
                    }}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="">No plan</option>
                    <option value="1m">1 month</option>
                    <option value="2m">2 months</option>
                    <option value="3m">3 months</option>
                    <option value="12m">1 year</option>
                  </select>
                </label>
                <label className="block">
                  <span className="text-[10px] text-silver-500">Amount (₹)</span>
                  <input
                    type="number"
                    min={0}
                    value={editForm.amount}
                    onChange={(event) => setEditForm((f) => ({ ...f, amount: event.target.value }))}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-silver-500">Start date</span>
                  <input
                    type="date"
                    value={editForm.startDate}
                    onChange={(event) => {
                      const startDate = event.target.value;
                      setEditForm((f) => ({
                        ...f,
                        startDate,
                        endDate: f.plan ? addMonths(startDate, f.plan) : "",
                      }));
                    }}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[11.5px] text-white focus:border-white/30 focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[10px] text-silver-500">End date</span>
                  <input
                    type="date"
                    value={editForm.endDate}
                    onChange={(event) => setEditForm((f) => ({ ...f, endDate: event.target.value }))}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[11.5px] text-white focus:border-white/30 focus:outline-none"
                  />
                </label>
              </div>
              <p className="mt-2 text-[10.5px] text-silver-600">
                Saving a plan records a payment entry for this client. Expired plans block owner
                login with “Your plan has expired, please renew.”
              </p>
            </div>

            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="inline-flex min-h-[38px] items-center rounded-lg border border-white/10 px-3 text-[11.5px] font-semibold text-silver-300 transition hover:border-white/30"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-white px-4 text-[11.5px] font-bold text-black transition hover:bg-neutral-200 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                Save changes
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </ConsoleShell>
  );
}
