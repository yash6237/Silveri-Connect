import { useCallback, useEffect, useMemo, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import clsx from "clsx";
import {
  BarChart3,
  Building2,
  Check,
  ChevronDown,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  KeyRound,
  ListOrdered,
  Loader2,
  LogOut,
  Mail,
  MessageSquare,
  Plus,
  PlusCircle,
  QrCode,
  RefreshCw,
  Settings,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UserPlus,
  UserRound,
  Users,
  UtensilsCrossed,
} from "lucide-react";
import {
  addQr,
  approveAdminApproval,
  createAdminAccount,
  deleteAdminAccount,
  getAdminSession,
  listAdminAccounts,
  listAdminApprovals,
  rejectAdminApproval,
  setAdminAccountStatus,
  unifiedLogin,
  copyText,
  createRestaurant,
  deleteRestaurant,
  dismissRenewalRequest,
  getAdminOverview,
  getAdminSummary,
  listActivity,
  listAdminScans,
  getBusinessPayments,
  getPlatformSettings,
  listPlans,
  listRenewalRequests,
  listLeads,
  listSignups,
  listRestaurants,
  menuLink,
  ownerLink,
  queueLink,
  refreshPool,
  reviewQrLink,
  savePlans,
  savePlatformSettings,
  shortLink,
  updateRestaurant,
  type AdminOverview,
  type Payment,
  type PlanOption,
  type PlatformSettings,
  type RenewalRequest,
  type Restaurant,
} from "../../lib/app-api";
import { slugify } from "../../lib/review";
import {
  findLinkedGroups,
  groupLabelsByBusiness,
  normalizeContactPhone,
  normalizeOwnerEmail,
} from "../../lib/business-groups";
import { ProductShell } from "./ProductShell";
import { ConsoleShell, type ConsoleNavGroup } from "./ConsoleShell";
import { BusinessLogo } from "./BusinessLogo";
import { DashboardBoxes } from "./admin/DashboardBoxes";
import { LiveSubscriptions } from "./admin/LiveSubscriptions";
import { LinkedBusinessEditor } from "./admin/LinkedBusinessEditor";
import { RenewalMailModal } from "./admin/RenewalMailModal";
import { ReviewTextsModal } from "./admin/ReviewTextsModal";
import { StoreDetailsForm } from "./admin/StoreDetailsForm";
import { UsersPanel } from "./admin/UsersPanel";
import { SignupsPanel } from "./admin/SignupsPanel";
import { ReviewsPanel } from "./admin/ReviewsPanel";
import { ModuleActivityPanel } from "./admin/ModuleActivityPanel";
import { ClientProfilePanel } from "./admin/ClientProfilePanel";
import { LinkShareActions } from "./LinkShareActions";
import { LeadsPanel } from "./admin/LeadsPanel";
import { AccessCodesPanel } from "./admin/AccessCodesPanel";
import { downloadCsv } from "../../lib/csv";
import { ActivityFeed, RecentScans, ScanSummaryCards } from "./admin/AdminReports";
import { RatingDonut } from "./admin/RatingDonut";
import { StatCard } from "../ui/StatCard";
import { DataTable } from "../ui/DataTable";
import { QuickRangePicker } from "../ui/QuickRangePicker";
import { getAdminQueue, type AdminQueueRow } from "../../lib/app-api";
import { ConfirmProvider, useConfirm } from "../ui/ConfirmDialog";
import { ToastProvider, useToast } from "../ui/Toast";
import type {
  AdminAccount,
  AdminApproval,
  AdminSession,
  AdminSummary,
  ScanEvent,
} from "../../lib/app-api";

const TOKEN_KEY = "silveri_admin_token";

function safeApprovalBody(body: Record<string, unknown> | undefined): string {
  return JSON.stringify(
    body || {},
    (key, value) => (/password/i.test(key) ? "[hidden]" : value),
    2
  );
}

type AdminView =
  | "dashboard"
  | "business-all"
  | "business-add"
  | "access-codes"
  | "business-queue"
  | "business-queue-activity"
  | "business-review"
  | "business-review-activity"
  | "business-menu"
  | "business-menu-activity"
  | "users-all"
  | "signups"
  | "leads"
  | "reviews"
  | "reviews-categories"
  | "plans"
  | "plans-editable"
  | "client-profile"
  | "team"
  | "approvals"
  | "my-profile"
  | "settings";

type ModuleScope = "review" | "menu" | "queue";

/** One grid definition for both the header and every row so columns line up.
 *  The Actions column needs a fixed width: an `auto` track would size to the
 *  header word on one row and to the action buttons on another. */
const BUSINESS_ROW_GRID =
  "lg:grid-cols-[minmax(0,2fr)_minmax(0,1.1fr)_minmax(0,1fr)_minmax(0,0.9fr)_208px]";
/** Module tabs show only the client + actions; owner/plan/expiry are billing data. */
const BUSINESS_ROW_GRID_SCOPED = "lg:grid-cols-[minmax(0,1fr)_208px]";

/** Page title + one-line description for every sidebar item. */
const VIEW_META: Record<AdminView, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Dashboard",
    subtitle: "All businesses, products, QR codes, review texts and tracked actions.",
  },
  "business-all": {
    title: "All Business",
    subtitle: "Every client, plan, expiry and action in one table.",
  },
  "business-add": {
    title: "Add Business",
    subtitle: "Create a client, choose modules and start their plan.",
  },
  "access-codes": {
    title: "Access Codes",
    subtitle: "Create, rotate and revoke 4-digit staff/kiosk codes — owner email login is separate.",
  },
  "business-queue": {
    title: "Waiting Queue Businesses",
    subtitle: "Clients using the walk-in waiting queue.",
  },
  "business-queue-activity": {
    title: "Queue activity",
    subtitle: "Queue joins, token calls and resets across every business.",
  },
  "business-review": {
    title: "QR Review Businesses",
    subtitle: "Clients collecting Google reviews through QR.",
  },
  "business-review-activity": {
    title: "Review activity",
    subtitle: "Review pool, text and category changes across every business.",
  },
  "business-menu": {
    title: "Digital Menu Businesses",
    subtitle: "Clients running a digital menu.",
  },
  "business-menu-activity": {
    title: "Menu activity",
    subtitle: "Menu publishes and image uploads across every business.",
  },
  "users-all": {
    title: "All Users",
    subtitle: "End customers across every business.",
  },
  signups: {
    title: "Signups",
    subtitle: "New business requests waiting for admin approval.",
  },
  leads: {
    title: "Leads",
    subtitle: "Website enquiries and the products each visitor asked for.",
  },
  reviews: {
    title: "Reviews",
    subtitle: "Ratings, review text and Google posting across businesses.",
  },
  "reviews-categories": {
    title: "Review categories",
    subtitle: "Chips guests can pick on the public review page, per business type.",
  },
  plans: {
    title: "Plans & Subscriptions",
    subtitle: "Plan catalogue, active subscriptions and renewals.",
  },
  "plans-editable": {
    title: "Editable plan",
    subtitle: "Change live plan, amount, dates or status, including linked businesses.",
  },
  "client-profile": {
    title: "Client Profile",
    subtitle: "Full profile of one client: contact, plan, QRs and modules.",
  },
  team: {
    title: "Admin Team",
    subtitle: "Hire admins and control their access. Super admin only.",
  },
  approvals: {
    title: "Approvals",
    subtitle: "Actions requested by admins, waiting for super-admin review.",
  },
  "my-profile": {
    title: "My Profile",
    subtitle: "Your admin account.",
  },
  settings: {
    title: "Settings",
    subtitle: "Console preferences, privacy and data retention.",
  },
};

type Filters = { restaurantId: string; from: string; to: string };

const EMPTY_FILTERS: Filters = { restaurantId: "", from: "", to: "" };

const LEGACY_PLAN_LABEL: Record<string, string> = {
  "1m": "1 month",
  "2m": "2 months",
  "3m": "3 months",
  "12m": "1 year",
};

/** Preset services per business type, offered as one-tap chips in the forms. */
const SERVICE_PRESETS: Record<"restaurant" | "salon" | "shop", string[]> = {
  restaurant: ["Dine-in", "Takeaway", "Delivery", "Table booking", "Catering", "Bar"],
  salon: ["Haircut", "Colouring", "Facial", "Waxing", "Bridal", "Spa", "Nails"],
  shop: ["Retail", "Wholesale", "Repairs", "Home delivery", "Custom orders", "Rental"],
};

type BusinessSort = "newest" | "name" | "plan-end" | "amount";

type ScopeStat = { label: string; value: number; icon: typeof Store; tone?: string };

type EditForm = {
  ownerName: string;
  phone: string;
  category: string;
  services: string;
  plan: string;
  amount: string;
  startDate: string;
  endDate: string;
  status: "active" | "disabled";
};

function addMonths(startISO: string, months: number): string {
  if (!months) return "";
  const base = startISO ? new Date(`${startISO}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return "";
  const day = base.getUTCDate();
  const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end.toISOString().slice(0, 10);
}

/** Split a comma-separated services field into clean unique values. */
function parseServices(value: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const part of String(value || "").split(",")) {
    const label = part.replace(/\s+/g, " ").trim().slice(0, 40);
    const key = label.toLowerCase();
    if (!label || seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= 12) break;
  }
  return out;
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

function ratingsGiven(rest: Restaurant): number {
  return Object.values(rest.stats?.byRating ?? {}).reduce((sum, value) => sum + Number(value || 0), 0);
}

/** One line of the metric that matters for the current module view. */
function moduleMetric(rest: Restaurant, scope: ModuleScope): string {
  if (scope === "review") {
    return `${rest.stats?.scans ?? 0} scans · ${ratingsGiven(rest)} ratings · ${rest.qrs?.length ?? 0} QR`;
  }
  if (scope === "menu") {
    const sections = rest.menu?.sections ?? [];
    const items = sections.reduce((sum, section) => sum + (section.items?.length ?? 0), 0);
    const live = sections.reduce(
      (sum, section) => sum + (section.items?.filter((item) => item.active)?.length ?? 0),
      0
    );
    return `${sections.length} sections · ${items} items · ${live} available`;
  }
  const day = rest.queue?.day ? ` · ${rest.queue.day}` : "";
  return rest.queue?.open
    ? `Queue open · ${rest.queue?.counter ?? 0} served${day}`
    : `Queue closed · ${rest.queue?.counter ?? 0} served${day}`;
}

function downloadQr(canvasId: string, name: string) {
  const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
  if (!canvas) return;
  const link = document.createElement("a");
  link.download = `${slugify(name)}-qr.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

/* Thin adapter kept for existing call sites; the visual card lives in the
 * shared StatCard primitive so every count has loading/empty/error states. */
function Stat({
  label,
  value,
  icon,
  tone,
  loading,
  error,
}: {
  label: string;
  value: number | string;
  icon: typeof Store;
  tone?: string;
  loading?: boolean;
  error?: string;
}) {
  return (
    <StatCard
      label={label}
      value={value}
      icon={icon}
      tone={tone}
      loading={loading}
      error={error}
      empty="—"
    />
  );
}

export function AdminPage() {
  return (
    <ToastProvider>
      <ConfirmProvider>
        <AdminConsole />
      </ConfirmProvider>
    </ToastProvider>
  );
}

function AdminConsole() {
  const [token, setToken] = useState(() => {
    try {
      return localStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [view, setView] = useState<AdminView>("dashboard");
  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const [adminAccounts, setAdminAccounts] = useState<AdminAccount[]>([]);
  const [approvals, setApprovals] = useState<AdminApproval[]>([]);
  const [teamDraft, setTeamDraft] = useState({ email: "", password: "", name: "" });
  const [teamBusy, setTeamBusy] = useState(false);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [selectedId, setSelectedId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [activeQrId, setActiveQrId] = useState("");
  const [qrPurpose, setQrPurpose] = useState<"review" | "menu" | "queue">("review");
  const [copied, setCopied] = useState("");
  const [qrLabel, setQrLabel] = useState("");
  const [textsFor, setTextsFor] = useState("");
  const [mailFor, setMailFor] = useState<{ business: Restaurant; status: "soon" | "expired" } | null>(null);
  const [notice, setNotice] = useState("");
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
    services: "",
    avgServiceMin: "5",
    plan: "",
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
  const [appliedSearch, setAppliedSearch] = useState("");
  const [rowPlanBusy, setRowPlanBusy] = useState("");

  const [editing, setEditing] = useState<Restaurant | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({
    ownerName: "",
    phone: "",
    category: "",
    services: "",
    plan: "",
    amount: "",
    startDate: "",
    endDate: "",
    status: "active",
  });
  const [paymentsFor, setPaymentsFor] = useState("");
  const [payments, setPayments] = useState<Payment[]>([]);
  const [paymentsLoading, setPaymentsLoading] = useState(false);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [planDraft, setPlanDraft] = useState<PlanOption[]>([]);
  const [planSaving, setPlanSaving] = useState(false);
  const [planError, setPlanError] = useState("");
  const [platform, setPlatform] = useState<PlatformSettings | null>(null);
  const [graceDraft, setGraceDraft] = useState("3");
  const [retentionDraft, setRetentionDraft] = useState(0);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsNotice, setSettingsNotice] = useState("");
  const [newLeadCount, setNewLeadCount] = useState(0);
  const [pendingSignupCount, setPendingSignupCount] = useState(0);
  const [renewals, setRenewals] = useState<RenewalRequest[]>([]);
  const [renewalBusy, setRenewalBusy] = useState("");
  const [adminSummary, setAdminSummary] = useState<AdminSummary | null>(null);
  const [activity, setActivity] = useState<Array<Record<string, unknown>>>([]);
  const [queueRows, setQueueRows] = useState<AdminQueueRow[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [queuePage, setQueuePage] = useState(1);
  const [queuePageSize, setQueuePageSize] = useState(20);
  const [queueFrom, setQueueFrom] = useState("");
  const [queueTo, setQueueTo] = useState("");
  const [queueApplied, setQueueApplied] = useState<{ from: string; to: string }>({ from: "", to: "" });
  const [queueLoading, setQueueLoading] = useState(false);
  const [scans, setScans] = useState<ScanEvent[]>([]);
  const [dataError, setDataError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const { toast: pushToast, success: pushSuccess, error: pushError } = useToast();
  const { confirm } = useConfirm();

  const load = useCallback(
    async (authToken: string, scope: Filters = EMPTY_FILTERS) => {
      const query = {
        restaurantId: scope.restaurantId || undefined,
        from: scope.from || undefined,
        to: scope.to || undefined,
      };
      const [list, overviewData, summaryData, activityData, scanData] = await Promise.all([
        listRestaurants(authToken),
        getAdminOverview(authToken, query),
        getAdminSummary(authToken, query),
        listActivity(authToken, 40),
        listAdminScans(authToken, { ...query, limit: 200 }),
      ]);
      setRestaurants(list);
      setOverview(overviewData);
      setAdminSummary(summaryData);
      setActivity(Array.isArray(activityData.activity) ? activityData.activity : []);
      setScans(Array.isArray(scanData.scans) ? scanData.scans : []);
      setDataError("");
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
        setDataError("Could not load one or more admin reports. Refresh to try again.");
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

  const loadQueue = useCallback(
    async (authToken: string) => {
      setQueueLoading(true);
      try {
        const data = await getAdminQueue(authToken, {
          from: queueApplied.from || undefined,
          to: queueApplied.to || undefined,
          page: queuePage,
          pageSize: queuePageSize,
        });
        setQueueRows(data.rows || []);
        setQueueTotal(Number(data.total || 0));
      } finally {
        setQueueLoading(false);
      }
    },
    [queueApplied, queuePage, queuePageSize]
  );

  useEffect(() => {
    if (!token || view !== "business-queue") return;
    let alive = true;
    (async () => {
      try {
        await loadQueue(token);
      } catch (err) {
        if (alive) setDataError("Could not load the waiting queue. Refresh to try again.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [token, view, loadQueue]);

  const flash = (key: string) => {
    setCopied(key);
    window.setTimeout(() => setCopied((current) => (current === key ? "" : current)), 2000);
  };

  const toast = (message: string) => {
    setNotice(message);
    pushToast(message);
    window.setTimeout(() => setNotice(""), 3200);
  };

  const planLabelFor = useCallback(
    (plan: string): string => {
      if (!plan) return "No plan";
      return plans.find((item) => item.id === plan)?.label || LEGACY_PLAN_LABEL[plan] || plan;
    },
    [plans]
  );

  const planMonthsFor = useCallback(
    (plan: string): number => plans.find((item) => item.id === plan)?.months ?? 0,
    [plans]
  );

  const planPriceFor = useCallback(
    (plan: string): number => plans.find((item) => item.id === plan)?.price ?? 0,
    [plans]
  );

  const handleLogin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await unifiedLogin(email.trim(), password);
      if (data.role === "owner") {
        setError("This email belongs to an owner. Use /login for the owner console.");
        return;
      }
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

  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        const data = await listPlans(token);
        if (!alive) return;
        setPlans(data.plans);
        setPlanDraft(data.plans);
      } catch (err) {
        if (alive) setPlanError(err instanceof Error ? err.message : "Could not load plans.");
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        const data = await getPlatformSettings(token);
        if (!alive) return;
        setPlatform(data.settings);
        setGraceDraft(String(data.settings.graceDays));
        setRetentionDraft(data.settings.retentionDays);
      } catch {
        /* settings are optional; keep the defaults */
      }
    })();
    return () => {
      alive = false;
    };
  }, [token]);

  const reloadRenewals = useCallback(async () => {
    if (!token) return;
    try {
      const data = await listRenewalRequests(token);
      setRenewals(data.requests.filter((row) => row.status === "open"));
    } catch {
      setRenewals([]);
    }
  }, [token]);

  useEffect(() => {
    void reloadRenewals();
  }, [reloadRenewals]);

  const handleSavePlatform = async () => {
    setSettingsSaving(true);
    setSettingsNotice("");
    try {
      const data = await savePlatformSettings(token, {
        graceDays: Math.max(0, Math.min(30, Math.round(Number(graceDraft) || 0))),
        retentionDays: retentionDraft,
      });
      setPlatform(data.settings);
      setGraceDraft(String(data.settings.graceDays));
      setRetentionDraft(data.settings.retentionDays);
      setSettingsNotice("Saved. New limits apply immediately.");
    } catch (err) {
      setSettingsNotice(err instanceof Error ? err.message : "Could not save settings.");
    } finally {
      setSettingsSaving(false);
    }
  };

  const handleDismissRenewal = async (request: RenewalRequest) => {
    setRenewalBusy(request.id);
    try {
      await dismissRenewalRequest(token, request);
      await reloadRenewals();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not dismiss the request.");
    } finally {
      setRenewalBusy("");
    }
  };

  const handleRenewFromRequest = (request: RenewalRequest) => {
    const rest = restaurants.find((item) => item.id === request.businessId);
    if (!rest) {
      setError("That business is no longer in the list. Refresh and try again.");
      return;
    }
    openEdit(rest);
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
        services: parseServices(form.services),
        plan: form.plan || undefined,
        amount: form.plan
          ? form.amount
            ? Math.max(0, Number(form.amount) || 0)
            : undefined
          : undefined,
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
        services: "",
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
      setView("business-all");
      setPage(1);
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
    const ok = await confirm({
      title: "Delete this business?",
      message: `${rest.name} and its QR codes, scans, menu, queue and feedback will be permanently removed. This cannot be undone.`,
      confirmLabel: "Delete business",
    });
    if (!ok) return;
    setBusy(true);
    setError("");
    try {
      await deleteRestaurant(token, rest.id);
      pushSuccess(`${rest.name} deleted.`);
      setRestaurants((prev) => prev.filter((item) => item.id !== rest.id));
      if (selectedId === rest.id) {
        setSelectedId("");
        setActiveQrId("");
      }
      if (textsFor === rest.id) setTextsFor("");
      if (editing?.id === rest.id) setEditing(null);
      if (paymentsFor === rest.id) setPaymentsFor("");
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not delete business.";
      setError(message);
      pushError(message);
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
      services: (rest.services || []).join(", "),
      plan: sub?.plan || "",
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
        services: parseServices(editForm.services),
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
      await reloadRenewals();
      if (paymentsFor === updated.id) await loadPayments(updated.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save business.");
    } finally {
      setBusy(false);
    }
  };

  const handleToggleStatus = async (rest: Restaurant) => {
    const nextStatus = rest.status === "disabled" ? "active" : "disabled";
    if (nextStatus === "disabled") {
      const ok = await confirm({
        title: `Disable ${rest.name}?`,
        message: "The owner will not be able to log in and public QR/menu/queue pages will show this business as unavailable. Data is kept.",
        confirmLabel: "Disable business",
        danger: true,
      });
      if (!ok) return;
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

  // Per-row plan assignment: linked businesses can each be on a different plan
  // without using the bulk selector above.
  const changeRowPlan = async (rest: Restaurant, planId: string) => {
    setRowPlanBusy(rest.id);
    try {
      const updated = await updateRestaurant(token, rest.id, { plan: planId || "" });
      setRestaurants((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, ...updated, stats: item.stats } : item))
      );
      pushToast(planId ? "Plan assigned." : "Plan removed.");
    } catch (err) {
      pushError(err instanceof Error ? err.message : "Could not change the plan.");
    } finally {
      setRowPlanBusy("");
    }
  };

  const patchPlanDraft = (index: number, patch: Partial<PlanOption>) => {
    setPlanDraft((current) =>
      current.map((item, i) => (i === index ? { ...item, ...patch } : item))
    );
  };

  const addPlanDraft = () => {
    setPlanDraft((current) => [
      ...current,
      {
        id: `plan-${Date.now().toString(36)}`,
        label: "",
        months: 1,
        price: 0,
        active: true,
        order: current.length,
      },
    ]);
  };

  const removePlanDraft = (index: number) => {
    setPlanDraft((current) => current.filter((_, i) => i !== index));
  };

  const handleSavePlans = async () => {
    setPlanSaving(true);
    setPlanError("");
    try {
      const cleaned = planDraft
        .map((item, index) => ({
          id: item.id,
          label: item.label.trim(),
          months: Math.max(1, Math.min(60, Math.round(Number(item.months) || 0))),
          price: Math.max(0, Math.round(Number(item.price) || 0)),
          active: item.active,
          order: index,
        }))
        .filter((item) => item.label);
      if (cleaned.length === 0) {
        setPlanError("Keep at least one plan with a name.");
        return;
      }
      const data = await savePlans(token, cleaned);
      setPlans(data.plans);
      setPlanDraft(data.plans);
    } catch (err) {
      setPlanError(err instanceof Error ? err.message : "Could not save the plan catalogue.");
    } finally {
      setPlanSaving(false);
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

  const profileBusiness = useMemo(
    () => restaurants.find((item) => item.id === profileId) ?? restaurants[0] ?? null,
    [restaurants, profileId]
  );

  /**
   * A client can run 2–3 stores. The edit modal then needs to say *which* store
   * is being edited or disabled, so siblings of the same owner/brand are listed
   * in a chooser instead of silently editing the first one.
   */
  const editSiblings = useMemo(() => {
    if (!editing) return [];
    const email = normalizeOwnerEmail(editing.owner?.email);
    const phone = normalizeContactPhone(editing.phone);
    const brandKey = editing.brandId || "";
    return restaurants.filter((item) => {
      if (item.id === editing.id) return false;
      if (email && normalizeOwnerEmail(item.owner?.email) === email) return true;
      if (phone && normalizeContactPhone(item.phone) === phone) return true;
      return Boolean(brandKey) && item.brandId === brandKey;
    });
  }, [restaurants, editing]);

  const businessScope: ModuleScope | null =
    view === "business-review" ? "review" : view === "business-menu" ? "menu" : view === "business-queue" ? "queue" : null;
  const isBusinessList = view === "business-all" || businessScope !== null;

  const visibleBusinesses = useMemo(() => {
    const query = appliedSearch.trim().toLowerCase();
    const list = restaurants.filter((rest) => {
      if (businessScope && !rest.modules?.[businessScope]) return false;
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
  }, [restaurants, appliedSearch, statusFilter, planFilter, sortBy, businessScope]);

  const totalPages = Math.max(1, Math.ceil(visibleBusinesses.length / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const pagedBusinesses = visibleBusinesses.slice(
    (safePage - 1) * pageSize,
    safePage * pageSize
  );

  const linkedLabels = useMemo(
    () => groupLabelsByBusiness(findLinkedGroups(restaurants)),
    [restaurants]
  );

  const scopedBusinesses = useMemo(
    () => (businessScope ? restaurants.filter((rest) => rest.modules?.[businessScope]) : restaurants),
    [restaurants, businessScope]
  );

  const scopeStats = useMemo<ScopeStat[]>(() => {
    if (businessScope === "review") {
      return [
        { label: "Businesses", value: scopedBusinesses.length, icon: Store },
        {
          label: "QR scans",
          value: scopedBusinesses.reduce((sum, rest) => sum + (rest.stats?.scans ?? 0), 0),
          icon: Users,
        },
        {
          label: "Ratings given",
          value: scopedBusinesses.reduce((sum, rest) => sum + ratingsGiven(rest), 0),
          icon: Check,
          tone: "text-emerald-400",
        },
        {
          label: "QR codes",
          value: scopedBusinesses.reduce((sum, rest) => sum + (rest.qrs?.length ?? 0), 0),
          icon: QrCode,
        },
      ];
    }
    if (businessScope === "menu") {
      const sections = scopedBusinesses.reduce(
        (sum, rest) => sum + (rest.menu?.sections?.length ?? 0),
        0
      );
      const items = scopedBusinesses.reduce(
        (sum, rest) =>
          sum + (rest.menu?.sections ?? []).reduce((n, section) => n + (section.items?.length ?? 0), 0),
        0
      );
      const live = scopedBusinesses.reduce(
        (sum, rest) =>
          sum +
          (rest.menu?.sections ?? []).reduce(
            (n, section) => n + (section.items?.filter((item) => item.active)?.length ?? 0),
            0
          ),
        0
      );
      return [
        { label: "Businesses", value: scopedBusinesses.length, icon: Store },
        { label: "Menu sections", value: sections, icon: ListOrdered },
        { label: "Menu items", value: items, icon: UtensilsCrossed },
        { label: "Available now", value: live, icon: Check, tone: "text-emerald-400" },
      ];
    }
    if (businessScope === "queue") {
      return [
        { label: "Businesses", value: scopedBusinesses.length, icon: Store },
        {
          label: "Open right now",
          value: scopedBusinesses.filter((rest) => rest.queue?.open).length,
          icon: ListOrdered,
          tone: "text-emerald-400",
        },
        {
          label: "Served today",
          value: scopedBusinesses.reduce((sum, rest) => sum + (rest.queue?.counter ?? 0), 0),
          icon: Users,
        },
        {
          label: "Avg min / guest",
          value: scopedBusinesses.length
            ? Math.round(
                scopedBusinesses.reduce((sum, rest) => sum + (rest.avgServiceMin ?? 0), 0) /
                  scopedBusinesses.length
              )
            : 0,
          icon: BarChart3,
        },
      ];
    }
    return [];
  }, [scopedBusinesses, businessScope]);

  const planUsage = useMemo(() => {
    const ids = Array.from(
      new Set([
        ...plans.map((plan) => plan.id),
        ...restaurants
          .map((rest) => rest.subscription?.plan || "")
          .filter(Boolean),
      ])
    );
    return ids.map((plan) => {
      const list = restaurants.filter((rest) => rest.subscription?.plan === plan);
      return {
        plan,
        count: list.length,
        active: list.filter(
          (rest) => rest.subscription?.status === "active" && rest.status !== "disabled"
        ).length,
        revenue: list.reduce((sum, rest) => sum + (rest.subscription?.amount ?? 0), 0),
      };
    });
  }, [restaurants, plans]);

  const expiringSoon = useMemo(
    () =>
      restaurants
        .filter(
          (rest) =>
            rest.subscription?.status === "active" &&
            rest.status !== "disabled" &&
            (rest.subscription.daysLeft ?? 999) <= 7
        )
        .sort(
          (a, b) =>
            (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0)
        ),
    [restaurants]
  );

  const loadNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const [leadData, signupData] = await Promise.all([listLeads(token), listSignups(token)]);
      const leads = Array.isArray(leadData.leads) ? leadData.leads : [];
      const signups = Array.isArray(signupData.signups) ? signupData.signups : [];
      // The red badge means "unseen new activity", not merely "status = new".
      setNewLeadCount(
        leads.filter((lead) => (lead.status || "new") === "new" && !lead.seenAt).length
      );
      setPendingSignupCount(
        signups.filter((entry) => (entry.status || "pending") === "pending" && !entry.seenAt)
          .length
      );
    } catch {
      // Keep console usable if notification poll fails.
    }
  }, [token]);

  useEffect(() => {
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 30000);
    // A panel marks items seen and tells the sidebar to refresh immediately.
    const onSeen = () => void loadNotifications();
    window.addEventListener("silveri:seen-change", onSeen);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("silveri:seen-change", onSeen);
    };
  }, [loadNotifications, view]);

  useEffect(() => {
    if (!token) {
      setAdminSession(null);
      return;
    }
    void getAdminSession(token).then(setAdminSession).catch(() => setAdminSession(null));
  }, [token]);

  const refreshTeamData = useCallback(async () => {
    if (!token) return;
    const [accounts, requests] = await Promise.allSettled([
      listAdminAccounts(token),
      listAdminApprovals(token),
    ]);
    if (accounts.status === "fulfilled") setAdminAccounts(accounts.value);
    if (requests.status === "fulfilled") setApprovals(requests.value);
  }, [token]);

  useEffect(() => {
    if (!token) return;
    // Super admin uses Team/Approvals pages; staff admins need approval status updates.
    if (adminSession?.role === "admin" || view === "team" || view === "approvals") {
      void refreshTeamData();
    }
  }, [token, view, adminSession?.role, refreshTeamData]);

  useEffect(() => {
    if (adminSession?.role === "admin" && (view === "team" || view === "approvals" || view === "access-codes")) {
      setView("dashboard");
    }
  }, [adminSession?.role, view]);

  useEffect(() => {
    const onApproval = (event: Event) => {
      const detail = (event as CustomEvent<Error>).detail;
      pushSuccess(detail?.message || "Sent to the super admin for approval.");
    };
    window.addEventListener("silveri:approval-required", onApproval);
    return () => window.removeEventListener("silveri:approval-required", onApproval);
  }, [pushSuccess]);

  /* ----------------------------- Login screen ---------------------------- */
  if (!token) {
    return (
      <ProductShell maxWidth="max-w-md" label="Console">
        <div className="mx-auto mt-8 w-full max-w-sm">
          <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <h1 className="mt-4 text-xl font-semibold text-white">Admin console</h1>
            <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
              Your email detects your role. Super admins manage everything; admins send changes for approval.
            </p>

            <form onSubmit={handleLogin} className="mt-5 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Email
                </span>
                <input
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  placeholder="admin@company.com"
                />
              </label>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Password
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
                disabled={busy || !email || !password}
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

  const isSuperAdmin = adminSession?.role === "super_admin";
  const adminNav: ConsoleNavGroup[] = [
    {
      label: "Main",
      items: [{ id: "dashboard", label: "Dashboard", icon: BarChart3 }],
    },
    {
      label: "Business",
      items: [
        { id: "business-all", label: "All Business", icon: Store },
        { id: "business-add", label: "Add Business", icon: PlusCircle },
        ...(isSuperAdmin
          ? [{ id: "access-codes" as const, label: "Access Codes", icon: KeyRound }]
          : []),
        {
          id: "business-queue",
          label: "Waiting Queue",
          icon: ListOrdered,
          children: [
            { id: "business-queue", label: "Businesses" },
            { id: "business-queue-activity", label: "Activity log" },
          ],
        },
        {
          id: "business-review",
          label: "QR Review",
          icon: QrCode,
          children: [
            { id: "business-review", label: "Businesses" },
            { id: "business-review-activity", label: "Activity log" },
          ],
        },
        {
          id: "business-menu",
          label: "Digital Menu",
          icon: UtensilsCrossed,
          children: [
            { id: "business-menu", label: "Businesses" },
            { id: "business-menu-activity", label: "Activity log" },
          ],
        },
      ],
    },
    {
      label: "Users",
      items: [
        { id: "users-all", label: "All Users", icon: Users },
        { id: "signups", label: "Signups", icon: UserPlus, badge: pendingSignupCount },
        { id: "leads", label: "Leads", icon: Mail, badge: newLeadCount },
      ],
    },
    {
      label: "Feedback",
      items: [
        {
          id: "reviews",
          label: "Reviews",
          icon: MessageSquare,
          children: [
            { id: "reviews", label: "Reviews" },
            { id: "reviews-categories", label: "Categories" },
          ],
        },
      ],
    },
    {
      label: "Billing",
      items: [
        {
          id: "plans",
          label: "Plans & Subscriptions",
          icon: CreditCard,
          children: [
            { id: "plans", label: "Overview" },
            { id: "plans-editable", label: "Editable plan" },
          ],
        },
      ],
    },
    {
      label: "Account",
      items: [
        { id: "client-profile", label: "Client Profile", icon: Building2 },
        ...(isSuperAdmin
          ? [
              {
                id: "team" as const,
                label: "Team & Approvals",
                icon: ShieldCheck,
                children: [
                  { id: "team", label: "Admin team" },
                  { id: "approvals", label: "Approvals" },
                ],
              },
            ]
          : []),
        { id: "my-profile", label: "My Profile", icon: UserRound },
        { id: "settings", label: "Settings", icon: Settings },
      ],
    },
  ];

  /* ------------------------------ Dashboard ------------------------------ */
  return (
    <ConsoleShell
      role="admin"
      consoleLabel={isSuperAdmin ? "Super admin console" : "Admin console"}
      title={VIEW_META[view].title}
      subtitle={VIEW_META[view].subtitle}
      nav={adminNav}
      active={view}
      onNavigate={(id) => {
        setView(id as AdminView);
        setPage(1);
      }}
      actions={
        <>
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              try {
                await load(token, appliedFilters);
              } catch (err) {
                setError(err instanceof Error ? err.message : "Refresh failed.");
              } finally {
                setRefreshing(false);
              }
            }}
            aria-busy={refreshing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition-transform duration-150 hover:border-white/30 hover:text-white active:scale-90 disabled:cursor-wait disabled:opacity-70"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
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

      {adminSession?.role === "admin" ? (
        <section className="mb-4 rounded-xl border border-white/10 bg-white/[0.03] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-silver-400">Approval status</p>
              <p className="mt-1 text-[11.5px] text-silver-500">
                Your changes are sent to the super admin. Check here to see if they were approved.
              </p>
            </div>
            <button type="button" onClick={() => void refreshTeamData()} className="text-[11px] text-silver-400 hover:text-white">
              Refresh
            </button>
          </div>
          <ul className="mt-3 space-y-2">
            {approvals.slice(0, 6).map((approval) => (
              <li key={approval.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-ink-950/40 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[12px] text-white">{approval.method} {approval.path}</p>
                  <p className="text-[10.5px] text-silver-500">{new Date(approval.createdAt).toLocaleString()}</p>
                </div>
                <span className={`rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
                  approval.status === "approved" ? "bg-emerald-500/15 text-emerald-300"
                  : approval.status === "rejected" || approval.status === "failed" ? "bg-red-500/15 text-red-300"
                  : "bg-amber-500/15 text-amber-300"
                }`}>
                  {approval.status}
                </span>
              </li>
            ))}
            {!approvals.length ? (
              <li className="rounded-lg border border-dashed border-white/15 px-3 py-3 text-[11.5px] text-silver-500">
                No approval requests yet.
              </li>
            ) : null}
          </ul>
        </section>
      ) : null}

      {view === "team" ? (
        <div className="mt-5 space-y-4">
          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Hire an admin
            </h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
              Admins get the same console. Their email is detected on the login page, and every change
              they make waits for your approval.
            </p>
            <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
              <label className="block">
                <span className="text-[10px] uppercase tracking-wider text-silver-500">Name</span>
                <input
                  value={teamDraft.name}
                  onChange={(event) => setTeamDraft((d) => ({ ...d, name: event.target.value }))}
                  placeholder="Admin name"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white"
                />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-wider text-silver-500">Email</span>
                <input
                  type="email"
                  value={teamDraft.email}
                  onChange={(event) => setTeamDraft((d) => ({ ...d, email: event.target.value }))}
                  placeholder="admin@company.com"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white"
                />
              </label>
              <label className="block">
                <span className="text-[10px] uppercase tracking-wider text-silver-500">Password</span>
                <input
                  type="password"
                  value={teamDraft.password}
                  onChange={(event) => setTeamDraft((d) => ({ ...d, password: event.target.value }))}
                  placeholder="At least 8 characters"
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white"
                />
              </label>
              <button
                type="button"
                disabled={teamBusy || !teamDraft.email || teamDraft.password.length < 8}
                onClick={async () => {
                  setTeamBusy(true);
                  try {
                    const admin = await createAdminAccount(token, teamDraft);
                    pushSuccess(`${admin.email} can now sign in.`);
                    setTeamDraft({ email: "", password: "", name: "" });
                    await refreshTeamData();
                  } catch (err) {
                    pushError(err instanceof Error ? err.message : "Could not hire admin.");
                  } finally {
                    setTeamBusy(false);
                  }
                }}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {teamBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />}
                Hire admin
              </button>
            </div>
          </section>

          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Admins
              </h2>
              <button type="button" onClick={() => void refreshTeamData()} className="text-[11px] text-silver-400 hover:text-white">
                Refresh
              </button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[36rem] text-left text-[12px]">
                <thead className="text-[10px] uppercase tracking-wider text-silver-500">
                  <tr><th className="py-2">Admin</th><th>Status</th><th>Last sign in</th><th>Actions</th></tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {adminAccounts.map((admin) => (
                    <tr key={admin.id}>
                      <td className="py-2.5">
                        <p className="font-semibold text-white">{admin.name}</p>
                        <p className="text-[11px] text-silver-500">{admin.email}</p>
                      </td>
                      <td className="py-2.5 text-silver-300 capitalize">{admin.status}</td>
                      <td className="py-2.5 text-silver-500">
                        {admin.lastLoginAt ? new Date(admin.lastLoginAt).toLocaleString() : "Never"}
                      </td>
                      <td className="py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await setAdminAccountStatus(token, admin.id, admin.status === "active" ? "disabled" : "active");
                                await refreshTeamData();
                                pushSuccess(`Admin ${admin.status === "active" ? "disabled" : "enabled"}.`);
                              } catch (err) {
                                pushError(err instanceof Error ? err.message : "Could not update admin.");
                              }
                            }}
                            className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[11px] hover:bg-white/5"
                          >
                            {admin.status === "active" ? "Disable" : "Enable"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await deleteAdminAccount(token, admin.id);
                                await refreshTeamData();
                                pushSuccess("Admin removed.");
                              } catch (err) {
                                pushError(err instanceof Error ? err.message : "Could not remove admin.");
                              }
                            }}
                            className="rounded-lg border border-red-500/25 px-2.5 py-1.5 text-[11px] text-red-300 hover:bg-red-500/10"
                          >
                            Remove
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {!adminAccounts.length ? (
                    <tr><td colSpan={4} className="py-4 text-center text-silver-500">No admins hired yet.</td></tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {view === "access-codes" ? (
        <AccessCodesPanel token={token} businesses={restaurants} />
      ) : null}

      {view === "approvals" ? (
        <div className="mt-5 space-y-4">
          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Pending approvals
                </h2>
                <p className="mt-1 text-[11px] text-silver-500">
                  {adminSession?.role === "admin"
                    ? "Your requested changes and their current status."
                    : "Approve or reject changes requested by your admins."}
                </p>
              </div>
              <button type="button" onClick={() => void refreshTeamData()} className="text-[11px] text-silver-400 hover:text-white">
                Refresh
              </button>
            </div>
            <ul className="mt-3 space-y-2.5">
              {approvals.map((approval) => (
                <li key={approval.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-white">
                        {approval.method} {approval.path}
                      </p>
                      <p className="mt-0.5 text-[11px] text-silver-500">
                        {approval.requestedBy?.name || "Admin"} · {new Date(approval.createdAt).toLocaleString()} ·{" "}
                        <span className="capitalize">{approval.status}</span>
                      </p>
                    </div>
                    {approval.status === "pending" && adminSession?.role === "super_admin" ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await approveAdminApproval(token, approval.id);
                              pushSuccess("Approved and applied.");
                              await refreshTeamData();
                              await load(token, appliedFilters).catch(() => {});
                            } catch (err) {
                              pushError(err instanceof Error ? err.message : "Could not approve.");
                            }
                          }}
                          className="rounded-lg bg-emerald-500 px-3 py-1.5 text-[11px] font-bold text-ink-950"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await rejectAdminApproval(token, approval.id);
                              await refreshTeamData();
                            } catch (err) {
                              pushError(err instanceof Error ? err.message : "Could not reject.");
                            }
                          }}
                          className="rounded-lg border border-white/15 px-3 py-1.5 text-[11px]"
                        >
                          Reject
                        </button>
                      </div>
                    ) : null}
                  </div>
                  {Object.keys(approval.body || {}).length ? (
                    <pre className="mt-2 max-h-28 overflow-auto rounded-lg bg-black/30 p-2 text-[10.5px] text-silver-400">
                      {safeApprovalBody(approval.body)}
                    </pre>
                  ) : null}
                </li>
              ))}
              {!approvals.length ? (
                <li className="rounded-xl border border-dashed border-white/15 p-6 text-center text-[12px] text-silver-500">
                  No approval requests yet.
                </li>
              ) : null}
            </ul>
          </section>
        </div>
      ) : null}

      {view === "business-add" ? (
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
                  Services{" "}
                  <span className="text-silver-600">(multi-select, shown on the client profile)</span>
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {SERVICE_PRESETS[form.type].map((label) => {
                    const selected = parseServices(form.services);
                    const on = selected.includes(label);
                    return (
                      <button
                        key={label}
                        type="button"
                        aria-pressed={on}
                        onClick={() => {
                          const next = on
                            ? selected.filter((item) => item !== label)
                            : [...selected, label];
                          setForm((f) => ({ ...f, services: next.join(", ") }));
                        }}
                        className={clsx(
                          "min-h-[26px] rounded-md border px-2 text-[10px] font-semibold transition",
                          on
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                            : "border-white/10 text-silver-400 hover:border-white/25 hover:text-silver-200"
                        )}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
                <input
                  value={form.services}
                  onChange={(event) => setForm((f) => ({ ...f, services: event.target.value }))}
                  placeholder="Comma separated, e.g. Dine-in, Takeaway, Catering"
                  className="mt-1.5 min-h-[34px] w-full rounded-lg border border-white/10 bg-ink-900/70 px-2 text-[11.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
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
                        const plan = event.target.value;
                        setForm((f) => {
                          const start = f.startDate || new Date().toISOString().slice(0, 10);
                          const price = planPriceFor(plan);
                          return {
                            ...f,
                            plan,
                            amount: !f.amount && price ? String(price) : f.amount,
                            startDate: plan ? start : "",
                            endDate: plan ? addMonths(start, planMonthsFor(plan)) : "",
                          };
                        });
                      }}
                      className="mt-1 min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                    >
                      <option value="">No plan</option>
                      {plans
                        .filter((plan) => plan.active || plan.id === form.plan)
                        .map((plan) => (
                          <option key={plan.id} value={plan.id}>
                            {plan.label} · {plan.months} mo
                          </option>
                        ))}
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
                          endDate: f.plan ? addMonths(startDate, planMonthsFor(f.plan)) : "",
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

          <aside className="panel h-fit p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              What happens on create
            </h2>
            <ul className="mt-3 space-y-2">
              {[
                "Business profile with public pages for the modules you pick.",
                "Owner login with the email and password you set here.",
                "Plan dates plus the first payment entry in history.",
                "QR cards ready to download from All Business → View.",
              ].map((point) => (
                <li key={point} className="flex items-start gap-2 text-[12px] text-silver-300">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
                  {point}
                </li>
              ))}
            </ul>
            <p className="mt-4 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2.5 text-[11px] leading-relaxed text-amber-200/80">
              A new owner login can take about 10 seconds to start working while storage syncs.
            </p>
            <button
              type="button"
              onClick={() => setView("business-all")}
              className="mt-4 inline-flex min-h-[36px] w-full items-center justify-center rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11.5px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
            >
              Open all businesses
            </button>
          </aside>
        </div>
      ) : null}

      {isBusinessList ? (
        <div className="mt-5 space-y-4">
          {businessScope === "review" ? (
            <section className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    QR Review overview
                  </h2>
                  <p className="mt-0.5 text-[11px] text-silver-500">
                    Scan → rating → review → Google. Numbers below come from live QR activity.
                  </p>
                </div>
                <span className="rounded-full border border-white/15 bg-white/[0.04] px-2.5 py-1 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-silver-400">
                  Reviews
                </span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {scopeStats.map((stat) => (
                  <Stat
                    key={stat.label}
                    label={stat.label}
                    value={stat.value}
                    icon={stat.icon}
                    tone={stat.tone}
                    loading={!overview && !dataError}
                    error={dataError}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {businessScope === "queue" ? (
            <section className="panel p-4">
              <div className="mb-3">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Waiting guests (live)
                </h2>
                <p className="mt-0.5 text-[11px] text-silver-500">
                  Guest tokens across all businesses using the waiting-queue module.
                </p>
              </div>
              <DataTable<AdminQueueRow>
                rows={queueRows}
                loading={queueLoading}
                error={dataError}
                empty="No guests in the selected date range."
                rowKey={(row, index) => `${row.day}:${row.id}:${index}`}
                columns={[
                  { key: "business", header: "Business", cell: (row) => row.businessName },
                  { key: "guest", header: "Guest", cell: (row) => row.name || "—" },
                  { key: "phone", header: "Phone", cell: (row) => row.phone || "—" },
                  { key: "token", header: "Token", cell: (row) => row.token ?? "—" },
                  { key: "party", header: "Party", cell: (row) => row.partySize ?? "—" },
                  { key: "status", header: "Status", cell: (row) => row.status },
                  { key: "joined", header: "Joined", cell: (row) => row.joinedAt || "—" },
                ]}
                dateFilter={{
                  from: queueFrom,
                  to: queueTo,
                  onFromChange: setQueueFrom,
                  onToChange: setQueueTo,
                  onApply: () => {
                    setQueueApplied({ from: queueFrom, to: queueTo });
                    setQueuePage(1);
                  },
                  onReset: () => {
                    setQueueFrom("");
                    setQueueTo("");
                    setQueueApplied({ from: "", to: "" });
                    setQueuePage(1);
                  },
                }}
                pagination={{
                  page: queuePage,
                  pageSize: queuePageSize,
                  total: queueTotal,
                  onPageChange: setQueuePage,
                }}
                toolbar={
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-[11px] text-silver-400">
                      Rows
                      <select
                        value={queuePageSize}
                        onChange={(event) => {
                          setQueuePageSize(Number(event.target.value));
                          setQueuePage(1);
                        }}
                        className="ml-1 min-h-[32px] rounded-lg border border-white/15 bg-ink-950/70 px-2 text-[11px] text-white"
                        aria-label="Waiting guests rows per page"
                      >
                        {[10, 20, 50, 100].map((size) => (
                          <option key={size} value={size}>{size}</option>
                        ))}
                      </select>
                    </label>
                    <button
                    type="button"
                    onClick={async () => {
                      try {
                        const data = await getAdminQueue(token, {
                          from: queueApplied.from || undefined,
                          to: queueApplied.to || undefined,
                          page: 1,
                          pageSize: 1000,
                        });
                        downloadCsv("silveri-waiting-guests", data.rows || [], [
                          { header: "Day", value: (row) => row.day },
                          { header: "Business", value: (row) => row.businessName },
                          { header: "Business ID", value: (row) => row.businessId },
                          { header: "Guest", value: (row) => row.name },
                          { header: "Phone", value: (row) => row.phone },
                          { header: "Token", value: (row) => row.token ?? "" },
                          { header: "Party size", value: (row) => row.partySize ?? "" },
                          { header: "Status", value: (row) => row.status },
                          { header: "Joined", value: (row) => row.joinedAt },
                          { header: "Device ID", value: (row) => row.deviceId ?? "" },
                          { header: "IP", value: (row) => row.ip ?? "" },
                          { header: "User agent", value: (row) => row.userAgent ?? "" },
                        ]);
                        pushSuccess("Waiting guests exported.");
                      } catch (err) {
                        pushError(err instanceof Error ? err.message : "Export failed.");
                      }
                    }}
                    className="inline-flex min-h-[32px] items-center rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] font-semibold text-silver-200 transition hover:border-white/30 hover:text-white"
                  >
                    Export all CSV
                    </button>
                  </div>
                }
              />
            </section>
          ) : null}

          {view === "business-all" ? (
            <LinkedBusinessEditor
              token={token}
              restaurants={restaurants}
              plans={plans}
              onUpdated={(next) =>
                setRestaurants((prev) =>
                  prev.map((item) => (item.id === next.id ? next : item))
                )
              }
              onToast={pushToast}
            />
          ) : null}

          <section className="space-y-2.5">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => downloadCsv("silveri-businesses", visibleBusinesses, [{header:"Business",value:(r)=>r.name},{header:"Type",value:(r)=>r.type},{header:"Owner",value:(r)=>r.ownerName||""},{header:"Email",value:(r)=>r.owner?.email||""},{header:"Phone",value:(r)=>r.phone||""},{header:"Plan",value:(r)=>r.subscription?.planLabel||r.subscription?.plan||""},{header:"Status",value:(r)=>r.status},{header:"Plan status",value:(r)=>r.subscription?.status||""},{header:"Ends",value:(r)=>r.subscription?.endDate||""},{header:"QRs",value:(r)=> (r.qrs?.length||0)},{header:"Scans",value:(r)=> (r.stats?.scans||0)}])} disabled={visibleBusinesses.length===0} className="rounded-lg border border-white/15 px-2.5 py-1.5 text-[10.5px] hover:bg-white/5 disabled:opacity-40">Export CSV</button>
                </div>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  {businessScope === "review"
                    ? "QR review clients"
                    : businessScope === "menu"
                      ? "Digital menu clients"
                      : businessScope === "queue"
                        ? "Waiting queue clients"
                        : "All businesses"}
                </h2>
                <span className="text-[11px] text-silver-600">
                  {visibleBusinesses.length} of {scopedBusinesses.length} shown
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto_auto]">
                <div className="flex gap-1.5">
                  <label className="block min-w-0 flex-1">
                    <span className="sr-only">Search businesses</span>
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          setAppliedSearch(search);
                          setPage(1);
                        }
                      }}
                      placeholder="Search name, owner, phone, city…"
                      className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedSearch(search);
                      setPage(1);
                    }}
                    className="min-h-[38px] rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
                  >
                    Apply
                  </button>
                </div>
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
                    {plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {plan.label}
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
              </div>

              {/* Table header — hidden on phones where rows stack instead. */}
              {!businessScope ? (
                <div
                  className={clsx(
                    "hidden gap-3 rounded-lg border border-white/10 bg-white/[0.03] px-3.5 py-2 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-silver-500 lg:grid",
                    BUSINESS_ROW_GRID
                  )}
                >
                  <span>Business</span>
                  <span>Owner</span>
                  <span>Plan</span>
                  <span>Expiry</span>
                  <span className="text-right">Actions</span>
                </div>
              ) : null}
            </div>

            {visibleBusinesses.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
                <QrCode className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
                <p className="mt-2 text-[12.5px] text-silver-400">
                  {restaurants.length === 0
                    ? "No businesses yet. Add the first one."
                    : scopedBusinesses.length === 0
                      ? "No client uses this module yet. Turn it on from All Business → Edit."
                      : "No businesses match these filters."}
                </p>
              </div>
            ) : (
              <ul className="space-y-2.5">
                {pagedBusinesses.map((rest) => {
                  const isOpen = rest.id === selectedId;
                  const modules = rest.modules ?? { review: true, menu: false, queue: false };
                  // Module pages (QR Review / Digital Menu / Waiting Queue) show
                  // only their own QR, link and actions. All Business keeps the
                  // full three-way bundle.
                  const inScope = (module: ModuleScope) =>
                    !businessScope || businessScope === module;
                  const purposes = [
                    modules.review && inScope("review")
                      ? { id: "review" as const, label: "Review" }
                      : null,
                    modules.menu && inScope("menu")
                      ? { id: "menu" as const, label: "Menu" }
                      : null,
                    modules.queue && inScope("queue")
                      ? { id: "queue" as const, label: "Queue" }
                      : null,
                  ].filter(Boolean) as Array<{ id: "review" | "menu" | "queue"; label: string }>;
                  const purpose = purposes.some((item) => item.id === qrPurpose)
                    ? qrPurpose
                    : purposes[0]?.id ?? businessScope ?? "review";
                  const purposeQrs = (rest.qrs ?? []).filter(
                    (qr) => (qr.purpose ?? "review") === purpose
                  );
                  const purposeEnabled =
                    purpose === "review"
                      ? Boolean(modules.review)
                      : purpose === "menu"
                        ? Boolean(modules.menu)
                        : Boolean(modules.queue);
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
                      <div
                        className={clsx(
                          "grid gap-3 p-3.5 lg:items-center",
                          businessScope ? BUSINESS_ROW_GRID_SCOPED : BUSINESS_ROW_GRID
                        )}
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <BusinessLogo
                            logo={rest.logo}
                            name={rest.name}
                            className="h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold uppercase text-silver-200"
                          />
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
                            {businessScope ? (
                              <p className="mt-0.5 truncate text-[10.5px] font-medium text-silver-400">
                                {moduleMetric(rest, businessScope)}
                              </p>
                            ) : null}
                          </div>
                        </div>

                        {!businessScope ? (
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium text-silver-200">
                              {rest.ownerName || "Owner not added"}
                            </p>
                            <p className="truncate text-[10.5px] text-silver-500">
                              {rest.phone || rest.owner?.email || "No contact"}
                            </p>
                            {linkedLabels[rest.id]?.length ? (
                              <p className="mt-0.5 truncate text-[9.5px] font-semibold text-amber-300/80">
                                Linked: {linkedLabels[rest.id].join(", ")}
                              </p>
                            ) : null}
                          </div>
                        ) : null}

                        {!businessScope ? (
                          <div className="min-w-0">
                            <p className="truncate text-[12px] font-medium text-silver-200">
                              {rest.subscription?.plan
                                ? planLabelFor(rest.subscription.plan)
                                : "No plan"}
                            </p>
                            <p className="truncate text-[10.5px] text-silver-500">
                              {rest.subscription?.amount
                                ? `₹${rest.subscription.amount.toLocaleString("en-IN")}`
                                : "No amount"}
                            </p>
                            {view === "business-all" ? (
                              <select
                                aria-label={`Plan for ${rest.name}`}
                                value={rest.subscription?.plan || ""}
                                disabled={rowPlanBusy === rest.id}
                                onChange={(event) => void changeRowPlan(rest, event.target.value)}
                                className="mt-1 min-h-[28px] w-full max-w-[140px] rounded-md border border-white/10 bg-ink-950/70 px-1.5 text-[10px] text-silver-300 disabled:opacity-50"
                              >
                                <option value="">No plan</option>
                                {plans.map((plan) => (
                                  <option key={plan.id} value={plan.id}>
                                    {plan.label}
                                  </option>
                                ))}
                              </select>
                            ) : null}
                          </div>
                        ) : null}

                        {!businessScope ? (
                          <div className="min-w-0 space-y-1">
                            <p className="truncate text-[12px] font-medium text-silver-200">
                              {rest.subscription?.endDate || "No expiry"}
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
                        ) : null}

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
                              <div>
                                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                  {purpose === "review" ? "Review link" : purpose === "menu" ? "Menu link" : "Queue link"}
                                  {activeQr?.label ? ` · ${activeQr.label}` : ""}
                                </p>
                                <div className="mt-1 flex flex-wrap items-center gap-2">
                                  <p className="min-w-0 flex-1 break-all text-[11px] text-silver-300">
                                    {qrValue}
                                  </p>
                                  <LinkShareActions
                                    url={qrValue}
                                    title={`${rest.name} · ${
                                      purpose === "review"
                                        ? activeQr?.label || "Review"
                                        : purpose === "menu"
                                          ? "Menu"
                                          : "Queue"
                                    }`}
                                    text={
                                      purpose === "review"
                                        ? `Leave a review for ${rest.name}`
                                        : purpose === "menu"
                                          ? `View the menu for ${rest.name}`
                                          : `Join the waiting queue at ${rest.name}`
                                    }
                                    copyLabel="Copy link"
                                  />
                                </div>
                              </div>

                              {activeQr?.code ? (
                                <div>
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                    Short link · prints shorter, resolves to {activeQr.purpose ?? "review"}
                                  </p>
                                  <div className="mt-1 flex flex-wrap items-center gap-2">
                                    <p className="min-w-0 flex-1 break-all font-mono text-[11px] text-amber-200">
                                      {shortLink(activeQr.code)}
                                    </p>
                                    <LinkShareActions
                                      url={shortLink(activeQr.code as string)}
                                      title={`${rest.name} short link`}
                                      text={
                                        purpose === "menu"
                                          ? `View the menu for ${rest.name}`
                                          : purpose === "queue"
                                            ? `Join the waiting queue at ${rest.name}`
                                            : `Leave a review for ${rest.name}`
                                      }
                                      copyLabel="Copy"
                                    />
                                  </div>
                                </div>
                              ) : null}

                              <div className="flex flex-wrap gap-1.5">
                                {modules.menu && inScope("menu") ? (
                                  <a
                                    href={menuUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/10 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-amber-500/30 hover:text-amber-300"
                                  >
                                    <ExternalLink className="h-3 w-3" aria-hidden="true" /> Menu page
                                  </a>
                                ) : null}
                                {modules.queue && inScope("queue") ? (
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

                              {purposeEnabled ? (
                                <div className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-2.5">
                                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                                    QR codes ({purposeQrs.length})
                                  </p>
                                  <ul className="mt-1.5 space-y-1">
                                    {purposeQrs.map((qr) => {
                                      const isActive = qr.id === activeQr?.id;
                                      const qrUrl =
                                        purpose === "menu"
                                          ? menuUrl
                                          : purpose === "queue"
                                            ? queueUrl
                                            : reviewQrLink(storeRef, rest.id, qr.id);
                                      return (
                                        <li
                                          key={qr.id}
                                          className={clsx(
                                            "flex items-center gap-1 rounded-lg border pr-1 transition",
                                            isActive
                                              ? "border-amber-500/40 bg-amber-500/[0.08]"
                                              : "border-transparent hover:border-white/10 hover:bg-white/[0.03]"
                                          )}
                                        >
                                          <button
                                            type="button"
                                            onClick={() => setActiveQrId(qr.id)}
                                            aria-pressed={isActive}
                                            className={clsx(
                                              "flex min-w-0 flex-1 items-center justify-between gap-2 px-2 py-1.5 text-left text-[11px]",
                                              isActive ? "text-amber-200" : "text-silver-300"
                                            )}
                                          >
                                            <span className="truncate">{qr.label}</span>
                                            <span className="shrink-0 text-[10px] text-silver-500">
                                              {qr.stats?.scans ?? 0} scans · {qr.stats?.clicks ?? 0} clicks
                                            </span>
                                          </button>
                                          <LinkShareActions
                                            url={qrUrl}
                                            title={`${rest.name} · ${qr.label || purpose}`}
                                            text={
                                              purpose === "menu"
                                                ? `View the menu for ${rest.name}`
                                                : purpose === "queue"
                                                  ? `Join the waiting queue at ${rest.name}`
                                                  : `Leave a review for ${rest.name}`
                                            }
                                            copyLabel="Copy link"
                                            showLabels={false}
                                          />
                                        </li>
                                      );
                                    })}
                                  </ul>
                                  <div className="mt-2 flex gap-1.5">
                                    <input
                                      value={qrLabel}
                                      onChange={(event) => setQrLabel(event.target.value)}
                                      placeholder={
                                        purpose === "review"
                                          ? "Table 4 / Counter"
                                          : purpose === "menu"
                                            ? "Table menu QR"
                                            : "Counter queue QR"
                                      }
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
                                {modules.review && inScope("review") ? (
                                  <>
                                    <button
                                      type="button"
                                      aria-haspopup="dialog"
                                      onClick={() => setTextsFor(rest.id)}
                                      className="inline-flex min-h-[32px] items-center justify-center gap-1.5 rounded-lg border border-white/[0.12] px-2.5 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/25 hover:bg-white/[0.05]"
                                    >
                                      Edit review texts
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

                          {!businessScope ? (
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
                                    ? planLabelFor(rest.subscription.plan)
                                    : "No plan"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Amount</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.amount
                                    ? `₹${rest.subscription.amount.toLocaleString("en-IN")}`
                                    : "No amount"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Period</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.startDate || "Not set"} →{" "}
                                  {rest.subscription?.endDate || "Not set"}
                                </dd>
                              </div>
                              <div>
                                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Days left</dt>
                                <dd className="text-[12px] font-medium text-white">
                                  {rest.subscription?.daysLeft === null ||
                                  rest.subscription?.daysLeft === undefined
                                    ? "Not set"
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
                                            {planLabelFor(payment.plan)}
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
                          ) : null}

                          {!businessScope ? (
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
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(event) => {
                      setPageSize(Number(event.target.value));
                      setPage(1);
                    }}
                    className="min-h-[32px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[10.5px] text-white focus:border-white/30 focus:outline-none"
                  >
                    {[10, 25, 50].map((size) => (
                      <option key={size} value={size}>
                        {size} / page
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      ) : null}

      {view === "dashboard" ? (
        <div className="mt-5 space-y-4">
          {/* Filters */}
          <section className="panel p-4">
            <QuickRangePicker
              from={appliedFilters.from}
              to={appliedFilters.to}
              onApply={(from, to) => {
                const next = { ...filters, from, to };
                setFilters(next);
                setAppliedFilters(next);
              }}
              onReset={() => {
                setFilters(EMPTY_FILTERS);
                setAppliedFilters(EMPTY_FILTERS);
              }}
              leading={
                <label className="block">
                  <span className="sr-only">Business</span>
                  <select
                    value={filters.restaurantId}
                    onChange={(event) => {
                      const next = { ...filters, restaurantId: event.target.value };
                      setFilters(next);
                      setAppliedFilters(next);
                    }}
                    className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-3 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                  >
                    <option value="">All businesses</option>
                    {restaurants.map((rest) => (
                      <option key={rest.id} value={rest.id}>
                        {rest.name}
                      </option>
                    ))}
                  </select>
                </label>
              }
            />
          </section>

          {/* Rating strip, same look as the owner dashboard. */}
          {(() => {
            const byRating = overview?.totals?.byRating ?? {};
            const positive =
              Number(byRating["3"] || 0) + Number(byRating["4"] || 0) + Number(byRating["5"] || 0);
            const negative = Number(byRating["1"] || 0) + Number(byRating["2"] || 0);
            const total = positive + negative;
            const average = total
              ? (Number(byRating["1"] || 0) * 1 +
                  Number(byRating["2"] || 0) * 2 +
                  Number(byRating["3"] || 0) * 3 +
                  Number(byRating["4"] || 0) * 4 +
                  Number(byRating["5"] || 0) * 5) /
                total
              : 0;
            return (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-silver-500">
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-white/[0.02] px-2.5 py-1.5">
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      {total ? `${average.toFixed(2)} average` : "No ratings yet"}
                    </span>
                    <span>
                      {positive} positive · {negative} negative
                    </span>
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  {[
                    { label: "QR scans", value: overview?.totals?.scans ?? 0, icon: QrCode, tone: "text-amber-400" },
                    { label: "Button clicks", value: overview?.totals?.clicks ?? 0, icon: BarChart3, tone: "text-amber-400" },
                    { label: "Positive (3–5★)", value: positive, icon: Check, tone: "text-emerald-400" },
                    { label: "Negative (1–2★)", value: negative, icon: Star, tone: "text-red-400" },
                  ].map((item) => (
                    <Stat
                      key={item.label}
                      label={item.label}
                      value={item.value}
                      icon={item.icon}
                      tone={item.tone}
                      loading={!overview && !dataError}
                      error={dataError}
                    />
                  ))}
                </div>
              </>
            );
          })()}

          {/* Upper half: activity feed + last scan, side by side. */}
          <div className="mt-4 grid items-start gap-4 xl:grid-cols-2">
            <ActivityFeed rows={activity} loading={!adminSummary && !dataError} error={dataError} />
            <RecentScans rows={scans} />
          </div>

          {/* Lower half: rating breakdown + scan snapshot, side by side. */}
          <div className="grid items-start gap-4 xl:grid-cols-2">
            <RatingDonut byRating={overview?.totals.byRating} />
            <div className="space-y-4">
              <section className="panel p-5">
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Scan snapshot
                </h2>
                <p className="mt-1 text-[11px] text-silver-500">QR usage across every module</p>
                <div className="mt-3">
                  <ScanSummaryCards summary={adminSummary} />
                </div>
              </section>
              <DashboardBoxes
                restaurants={restaurants}
                onOpen={(business) => {
                  setProfileId(business.id);
                  setView("client-profile");
                }}
                onRenew={openEdit}
                onRemind={(business, status) => setMailFor({ business, status })}
              />
            </div>
          </div>

        </div>
      ) : null}

      {view === "plans-editable" ? (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2.5">
            <p className="text-[11.5px] leading-relaxed text-amber-100/85">
              Edit the live plan, amount, dates or status of any business. Stores linked by the same
              owner email or contact phone are grouped together, and only the stores you select are
              changed.
            </p>
          </div>
          <LiveSubscriptions
            token={token}
            restaurants={restaurants}
            plans={plans}
            onUpdated={(next) =>
              setRestaurants((prev) => prev.map((item) => (item.id === next.id ? { ...item, ...next } : item)))
            }
            onToast={toast}
          />
        </div>
      ) : null}

      {view === "plans" ? (
        <div className="mt-5 space-y-4">
          {renewals.length > 0 ? (
            <section className="panel p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                    Renewal requests
                  </h2>
                  <p className="mt-0.5 text-[11px] text-silver-500">
                    Owners locked out by an expired plan asked to renew. Saving a new plan closes the
                    request automatically.
                  </p>
                </div>
                <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                  {renewals.length} open
                </span>
              </div>
              <ul className="mt-3 space-y-2">
                {renewals.map((request) => (
                  <li
                    key={request.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[12px] font-semibold text-white">
                        {request.businessName || request.businessId}
                      </p>
                      <p className="truncate text-[10.5px] text-silver-500">
                        {[request.ownerEmail, request.ownerPhone, request.plan]
                          .filter(Boolean)
                          .join(" · ") || "No contact saved"}
                        {" · asked "}
                        {new Date(request.requestedAt).toLocaleString()}
                      </p>
                      {request.note ? (
                        <p className="mt-1 text-[11px] italic text-silver-400">“{request.note}”</p>
                      ) : null}
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleRenewFromRequest(request)}
                        className="inline-flex min-h-[32px] items-center rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
                      >
                        Renew
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDismissRenewal(request)}
                        disabled={renewalBusy === request.id}
                        className="inline-flex min-h-[32px] items-center rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-400 transition hover:border-white/30 hover:text-white disabled:opacity-50"
                      >
                        {renewalBusy === request.id ? "Dismissing…" : "Dismiss"}
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Plan catalogue
                </h2>
                <p className="mt-0.5 text-[11px] text-silver-500">
                  Names, durations and list prices available when adding or renewing a client.
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={addPlanDraft}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add plan
                </button>
                <button
                  type="button"
                  onClick={() => void handleSavePlans()}
                  disabled={planSaving}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {planSaving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Save catalogue
                </button>
              </div>
            </div>

            {planError ? (
              <p
                role="alert"
                className="mt-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300"
              >
                {planError}
              </p>
            ) : null}

            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-[12px]">
                <thead className="text-[9.5px] uppercase tracking-[0.14em] text-silver-600">
                  <tr>
                    <th className="py-1.5 pr-2 font-semibold">Name</th>
                    <th className="px-2 py-1.5 font-semibold">Months</th>
                    <th className="px-2 py-1.5 font-semibold">List price (₹)</th>
                    <th className="px-2 py-1.5 font-semibold">Active</th>
                    <th className="px-2 py-1.5 font-semibold">ID</th>
                    <th className="py-1.5 pl-2 text-right font-semibold">Remove</th>
                  </tr>
                </thead>
                <tbody className="text-silver-300">
                  {planDraft.map((plan, index) => (
                    <tr key={`${plan.id}-${index}`} className="border-t border-white/[0.06]">
                      <td className="py-1.5 pr-2">
                        <input
                          value={plan.label}
                          onChange={(event) => patchPlanDraft(index, { label: event.target.value })}
                          placeholder="Plan name"
                          maxLength={64}
                          aria-label={`Plan ${index + 1} name`}
                          className="min-h-[34px] w-full min-w-[130px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={plan.months}
                          onChange={(event) =>
                            patchPlanDraft(index, { months: Number(event.target.value) })
                          }
                          aria-label={`Plan ${index + 1} months`}
                          className="min-h-[34px] w-20 rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={plan.price}
                          onChange={(event) =>
                            patchPlanDraft(index, { price: Number(event.target.value) })
                          }
                          aria-label={`Plan ${index + 1} price`}
                          className="min-h-[34px] w-24 rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-amber-500/50 focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <button
                          type="button"
                          onClick={() => patchPlanDraft(index, { active: !plan.active })}
                          aria-pressed={plan.active}
                          className={clsx(
                            "min-h-[28px] rounded-md border px-2 text-[10px] font-semibold transition",
                            plan.active
                              ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                              : "border-white/12 text-silver-500 hover:text-silver-300"
                          )}
                        >
                          {plan.active ? "Active" : "Hidden"}
                        </button>
                      </td>
                      <td className="px-2 py-1.5 font-mono text-[10.5px] text-silver-500">
                        {plan.id}
                      </td>
                      <td className="py-1.5 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => removePlanDraft(index)}
                          aria-label={`Remove ${plan.label || "plan"}`}
                          className="inline-flex min-h-[28px] items-center justify-center rounded-md border border-white/10 px-2 text-silver-500 transition hover:border-red-500/40 hover:text-red-300"
                        >
                          <Trash2 className="h-3 w-3" aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-[10.5px] leading-relaxed text-silver-600">
              The ID stays fixed after a plan is created, so existing clients and payment records
              keep working when you rename or reprice it. Hiding a plan removes it from new
              selections without touching current subscriptions.
            </p>
          </section>

          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Plan usage
                </h2>
                <p className="mt-0.5 text-[11px] text-silver-500">
                  Counts come from every client&apos;s current plan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setView("business-add")}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Add client
              </button>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-[12px]">
                <thead className="text-[9.5px] uppercase tracking-[0.14em] text-silver-600">
                  <tr>
                    <th className="py-1.5 pr-3 font-semibold">Plan</th>
                    <th className="py-1.5 pr-3 font-semibold">Clients</th>
                    <th className="py-1.5 pr-3 font-semibold">Active</th>
                    <th className="py-1.5 font-semibold">Recorded amount</th>
                  </tr>
                </thead>
                <tbody className="text-silver-300">
                  {planUsage.map((row) => (
                    <tr key={row.plan} className="border-t border-white/[0.06]">
                      <td className="py-2 pr-3 font-medium text-white">{planLabelFor(row.plan)}</td>
                      <td className="py-2 pr-3">{row.count}</td>
                      <td className="py-2 pr-3">{row.active}</td>
                      <td className="py-2">₹{row.revenue.toLocaleString("en-IN")}</td>
                    </tr>
                  ))}
                  <tr className="border-t border-white/10">
                    <td className="py-2 pr-3 font-semibold text-white">No plan</td>
                    <td className="py-2 pr-3">
                      {restaurants.filter((rest) => !rest.subscription?.plan).length}
                    </td>
                    <td className="py-2 pr-3">—</td>
                    <td className="py-2">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 text-[11px] leading-relaxed text-silver-500">
              To change any client&apos;s plan, amount or dates, open{" "}
              <button
                type="button"
                onClick={() => setView("business-all")}
                className="font-semibold text-silver-200 underline underline-offset-2 hover:text-white"
              >
                All Business
              </button>{" "}
              → Edit. Every save records a payment entry. Plan names and list prices come from the
              catalogue above.
            </p>
          </section>

          <LiveSubscriptions
            token={token}
            restaurants={restaurants}
            plans={plans}
            onUpdated={(next) =>
              setRestaurants((prev) => prev.map((item) => (item.id === next.id ? { ...item, ...next } : item)))
            }
            onToast={toast}
          />

          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Expiring in 7 days
            </h2>
            {expiringSoon.length === 0 ? (
              <p className="mt-2 text-[12px] text-silver-500">Nothing expiring this week.</p>
            ) : (
              <ul className="mt-2 space-y-2">
                {expiringSoon.map((rest) => (
                  <li
                    key={rest.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <BusinessLogo
                        logo={rest.logo}
                        name={rest.name}
                        className="h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-silver-200"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-medium text-white">{rest.name}</p>
                        <p className="text-[10.5px] text-silver-500">
                          {rest.ownerName || rest.owner?.email || "No owner"} · ends{" "}
                          {rest.subscription?.endDate}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={clsx(
                          "inline-flex rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold",
                          planState(rest).tone
                        )}
                      >
                        {planState(rest).text}
                      </span>
                      <button
                        type="button"
                        onClick={() => openEdit(rest)}
                        className="inline-flex min-h-[30px] items-center rounded-lg border border-white/15 px-2.5 text-[10.5px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
                      >
                        Renew
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}

      {view === "client-profile" ? (
        <ClientProfilePanel
          token={token}
          restaurants={restaurants}
          profileId={profileId}
          business={profileBusiness}
          onSelect={setProfileId}
          onUpdated={(next) =>
            setRestaurants((prev) =>
              prev.map((item) =>
                item.id === next.id
                  ? { ...item, ...next, qrs: next.qrs ?? item.qrs, stats: item.stats }
                  : item
              )
            )
          }
          onOpenFull={(business) => {
            setSelectedId(business.id);
            setView("business-all");
          }}
          onEditPlan={openEdit}
        />
      ) : null}

      {view === "my-profile" ? (
        <div className="mt-5 space-y-4">
          <section className="panel p-5">
            <div className="flex items-start gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-silver-200">
                <ShieldCheck className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-display text-base font-semibold text-white">Super admin</p>
                <p className="text-[11.5px] text-silver-500">
                  Full access to every business, user, plan and setting.
                </p>
              </div>
            </div>
            <dl className="mt-4 grid gap-2.5 sm:grid-cols-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Role</dt>
                <dd className="mt-0.5 text-[12px] text-white">Admin</dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Businesses</dt>
                <dd className="mt-0.5 text-[12px] text-white">{restaurants.length}</dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Session</dt>
                <dd className="mt-0.5 text-[12px] text-white">Signed in on this device</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={handleLogout}
              className="mt-4 inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-red-500/25 px-3.5 text-[11.5px] font-semibold text-red-300/90 transition hover:border-red-500/45 hover:bg-red-500/10"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
            </button>
          </section>
        </div>
      ) : null}

      {view === "settings" ? (
        <div className="mt-5 space-y-4">
          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Permissions matrix
            </h2>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full min-w-[520px] text-left text-[11.5px]">
                <thead className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">
                  <tr>
                    <th className="py-1.5 pr-3 font-semibold">Capability</th>
                    <th className="px-2 py-1.5 font-semibold">Admin</th>
                    <th className="px-2 py-1.5 font-semibold">Owner</th>
                    <th className="px-2 py-1.5 font-semibold">Public guest</th>
                  </tr>
                </thead>
                <tbody className="text-silver-300">
                  {[
                    ["All businesses, plans, payments", "Yes", "Own only (read)", "—"],
                    ["Create / edit / disable a business", "Yes", "Profile fields only", "—"],
                    ["Scans, reviews, ratings, orders", "All businesses", "Own business", "—"],
                    ["Customer name & phone", "Yes", "Own business", "—"],
                    ["IP address, device ID, browser, sessions", "Yes", "Hidden", "—"],
                    ["Queue, menu and review settings", "All", "Own modules", "—"],
                    ["Review, menu and queue pages", "Yes", "Yes", "Read + submit"],
                    ["Users module (customer history)", "All", "Own business", "—"],
                  ].map((row) => (
                    <tr key={row[0]} className="border-t border-white/[0.08]">
                      <td className="py-1.5 pr-3 text-silver-200">{row[0]}</td>
                      <td className="px-2 py-1.5">{row[1]}</td>
                      <td className="px-2 py-1.5">{row[2]}</td>
                      <td className="px-2 py-1.5">{row[3]}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="panel p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Subscription &amp; data limits
                </h2>
                <p className="mt-0.5 text-[11px] text-silver-500">
                  Grace keeps an expired owner working for a few days; retention decides how far back
                  visit history is shown.
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSavePlatform()}
                disabled={settingsSaving}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {settingsSaving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                Save limits
              </button>
            </div>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Grace after expiry (days)
                </span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={graceDraft}
                  onChange={(event) => setGraceDraft(event.target.value)}
                  aria-label="Grace days after plan expiry"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-amber-500/50 focus:outline-none"
                />
                <span className="mt-1 block text-[10.5px] leading-relaxed text-silver-600">
                  0 locks the console the moment the plan ends. Default is 3 days, maximum 30.
                </span>
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Visit history window
                </span>
                <select
                  value={retentionDraft}
                  onChange={(event) => setRetentionDraft(Number(event.target.value))}
                  aria-label="Visit history retention"
                  className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-amber-500/50 focus:outline-none"
                >
                  <option value={0}>Default (90 days)</option>
                  <option value={7}>1 week</option>
                  <option value={30}>1 month</option>
                  <option value={365}>1 year</option>
                </select>
                <span className="mt-1 block text-[10.5px] leading-relaxed text-silver-600">
                  {platform
                    ? `Currently showing ${platform.effectiveRetentionDays} days in Users and the owner customer list.`
                    : "Users and owner customer lists only show this window."}
                </span>
              </label>
            </div>
            {settingsNotice ? (
              <p
                role="status"
                className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] text-emerald-200"
              >
                {settingsNotice}
              </p>
            ) : null}
          </section>

          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Privacy &amp; data
            </h2>
            <ul className="mt-3 space-y-2 text-[12px] text-silver-300">
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="font-semibold text-white">What is stored:</span> a random device ID
                (browser localStorage), IP address, browser/user-agent and session ID on each scan,
                rating, review and order. Customer name and phone only when the guest or the owner
                provides them.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="font-semibold text-white">Who sees it:</span> admin sees everything;
                owners see counts and customer name/phone for their own business only, with IP,
                device ID, browser and session removed server-side before the response; public pages
                never show any customer data.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="font-semibold text-white">Retention:</span> visit events are capped at
                1,200 per business and the console shows only the window set above
                {platform ? ` (${platform.effectiveRetentionDays} days right now)` : " (default 90 days)"}.
                Queue links expire daily, OTPs in minutes. Deleting a business removes its public pages;
                ask us to erase visit history at any time.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="font-semibold text-white">Where:</span> Netlify Blobs key-value
                collections (`business/`, `event/`, `order/`, `queue/`, `review_categories/`,
                `payments/`, `customer/`), with a local SQLite mirror for development. No third-party
                analytics or ad pixels receive this data.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                <span className="font-semibold text-white">Guest notice:</span> public review and menu
                pages carry a short line explaining the device ID/IP storage and a link to the Privacy
                Policy.
              </li>
            </ul>
          </section>

          <section className="panel p-5">
            <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Security
            </h2>
            <ul className="mt-3 space-y-2 text-[12px] text-silver-300">
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                Rotate the default admin password before the first real client.
                Admin sessions are bearer tokens stored in the browser.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                Owner tokens are signed with the server secret and scoped to one business. Expired
                plans and disabled businesses are blocked centrally, even with an old token.
              </li>
              <li className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
                Uploads accept only PNG/JPG/WebP data URLs, are size-capped and stored under random
                media IDs. Menu and logo URLs accept only `/api/media/...` or `https://`.
              </li>
            </ul>
          </section>
        </div>
      ) : null}

      {view === "users-all" ? <UsersPanel token={token} restaurants={restaurants} /> : null}

      {view === "signups" ? <SignupsPanel token={token} /> : null}

      {view === "leads" ? <LeadsPanel token={token} /> : null}

      {view === "reviews" || view === "reviews-categories" ? (
        <ReviewsPanel
          token={token}
          restaurants={restaurants}
          section={view === "reviews-categories" ? "categories" : "reviews"}
          onSectionChange={(next) => setView(next === "categories" ? "reviews-categories" : "reviews")}
        />
      ) : null}

      {view === "business-menu-activity" ? (
        <ModuleActivityPanel token={token} module="menu" />
      ) : null}

      {view === "business-queue-activity" ? (
        <ModuleActivityPanel token={token} module="queue" />
      ) : null}

      {view === "business-review-activity" ? (
        <ModuleActivityPanel token={token} module="review" />
      ) : null}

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

            {editSiblings.length > 0 ? (
              <div className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-amber-200">
                  This client has {editSiblings.length + 1} stores
                </p>
                <p className="mt-0.5 text-[11px] leading-relaxed text-silver-400">
                  Linked by owner email, phone or brand. Pick the store you want to edit, disable or change the plan for.
                </p>
                <select
                  value={editing.id}
                  onChange={(event) => {
                    const next = restaurants.find((item) => item.id === event.target.value);
                    if (next) openEdit(next);
                  }}
                  aria-label="Choose which store to edit"
                  className="mt-2 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-amber-500/50 focus:outline-none"
                >
                  <option value={editing.id} className="bg-ink-900">
                    {editing.name} · {editing.storeCode || editing.slug} (editing)
                  </option>
                  {editSiblings.map((store) => (
                    <option key={store.id} value={store.id} className="bg-ink-900">
                      {store.name} · {store.storeCode || store.slug}
                      {store.status === "disabled" ? " (disabled)" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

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
                Services
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {SERVICE_PRESETS[editing.type || "restaurant"].map((label) => {
                  const selected = parseServices(editForm.services);
                  const on = selected.includes(label);
                  return (
                    <button
                      key={label}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        const next = on
                          ? selected.filter((item) => item !== label)
                          : [...selected, label];
                        setEditForm((f) => ({ ...f, services: next.join(", ") }));
                      }}
                      className={clsx(
                        "min-h-[26px] rounded-md border px-2 text-[10px] font-semibold transition",
                        on
                          ? "border-amber-500/40 bg-amber-500/10 text-amber-200"
                          : "border-white/10 text-silver-400 hover:border-white/25 hover:text-silver-200"
                      )}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
              <input
                value={editForm.services}
                onChange={(event) =>
                  setEditForm((f) => ({ ...f, services: event.target.value }))
                }
                placeholder="Comma separated, e.g. Dine-in, Takeaway, Catering"
                className="mt-1.5 min-h-[36px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[11.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
              />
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
                      const plan = event.target.value;
                      setEditForm((f) => {
                        const start = f.startDate || new Date().toISOString().slice(0, 10);
                        const price = planPriceFor(plan);
                        return {
                          ...f,
                          plan,
                          amount: !f.amount && price ? String(price) : f.amount,
                          startDate: plan ? start : "",
                          endDate: plan ? addMonths(start, planMonthsFor(plan)) : "",
                        };
                      });
                    }}
                    className="mt-1 min-h-[40px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
                  >
                    <option value="">No plan</option>
                    {plans
                      .filter((plan) => plan.active || plan.id === editForm.plan)
                      .map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.label} · {plan.months} mo
                        </option>
                      ))}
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
                        endDate: f.plan ? addMonths(startDate, planMonthsFor(f.plan)) : "",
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

      {mailFor ? (
        <RenewalMailModal
          token={token}
          business={mailFor.business}
          status={mailFor.status}
          onClose={() => setMailFor(null)}
          onToast={toast}
        />
      ) : null}

      {textsFor
        ? (() => {
            const business = restaurants.find((item) => item.id === textsFor);
            return business ? (
              <ReviewTextsModal
                token={token}
                business={business}
                onClose={() => setTextsFor("")}
              />
            ) : null;
          })()
        : null}

      {notice ? (
        <div className="fixed bottom-4 left-1/2 z-[60] -translate-x-1/2 rounded-xl border border-white/15 bg-ink-900 px-3.5 py-2 text-[11.5px] text-white shadow-xl">
          {notice}
        </div>
      ) : null}
    </ConsoleShell>
  );
}
