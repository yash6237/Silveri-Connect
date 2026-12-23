import { useCallback, useEffect, useMemo, useState } from "react";

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  Loader2,
  Monitor,
  Pencil,
  Plus,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  createAdminUser,
  deleteAdminUser,
  getAdminUser,
  listAdminUsers,
  updateAdminUser,
  type Restaurant,
  type VisitorList,
  type VisitorParams,
  type VisitorUser,
} from "../../../lib/app-api";
import { downloadCsv } from "../../../lib/csv";
import { useConfirm } from "../../ui/ConfirmDialog";
import { QuickRangePicker } from "../../ui/QuickRangePicker";
import { BusinessLogo } from "../BusinessLogo";

const EVENT_LABEL: Record<string, string> = {
  scan: "QR scan",
  rate: "Rating",
  select: "Text picked",
  push: "Posted to Google",
  private: "Private feedback",
  order: "Menu order",
  menu_view: "Menu opened",
  ease: "Ease answer",
};

const PAGE_SIZES = [10, 25, 50];

function formatWhen(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" });
}

function shortDevice(value: string): string {
  if (!value) return "—";
  return value.length > 12 ? `${value.slice(0, 10)}…` : value;
}

function displayName(user: VisitorUser): string {
  if (user.name) return user.name;
  return user.known ? "Saved customer" : "Anonymous visitor";
}

const FEATURE_LABELS = {
  review: "Review",
  menu: "Menu",
  queue: "Queue",
  rewards: "Rewards",
} as const;

function planFor(business: Restaurant | undefined): string {
  if (!business) return "—";
  return business.subscription?.planLabel || business.subscription?.plan || "No plan";
}

function featuresFor(business: Restaurant | undefined): string {
  if (!business) return "—";
  // Rewards can live on a feature list or on a module flag on older records.
  const flags = (business.modules ?? {}) as {
    review?: boolean;
    menu?: boolean;
    queue?: boolean;
    rewards?: boolean;
  };
  const listed = [...(business.features ?? []), ...(business.enabledProducts ?? [])].map((item) =>
    item.toLowerCase()
  );
  const labels = (Object.keys(FEATURE_LABELS) as Array<keyof typeof FEATURE_LABELS>)
    .filter((key) => Boolean(flags[key]) || listed.includes(key))
    .map((key) => FEATURE_LABELS[key]);
  return labels.length ? labels.join(", ") : "—";
}

type Draft = {
  search: string;
  businessId: string;
  source: VisitorParams["source"];
  reviewed: VisitorParams["reviewed"];
  posted: VisitorParams["posted"];
  sort: VisitorParams["sort"];
  pageSize: number;
  from: string;
  to: string;
};

const EMPTY_DRAFT: Draft = {
  search: "",
  businessId: "",
  source: "all",
  reviewed: "all",
  posted: "all",
  sort: "newest",
  pageSize: 25,
  from: "",
  to: "",
};

export function UsersPanel({
  token,
  restaurants,
}: {
  token: string;
  restaurants: Restaurant[];
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<VisitorList | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [detail, setDetail] = useState<VisitorUser | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", phone: "", email: "", note: "" });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const { confirm } = useConfirm();

  const params = useMemo<VisitorParams>(
    () => ({
      search: appliedSearch,
      businessId: draft.businessId || undefined,
      source: draft.source,
      reviewed: draft.reviewed,
      posted: draft.posted,
      sort: draft.sort,
      page,
      pageSize: draft.pageSize,
      from: draft.from || undefined,
      to: draft.to || undefined,
    }),
    [appliedSearch, draft, page]
  );

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError("");
    try {
      const result = await listAdminUsers(token, params);
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load users.");
    } finally {
      setLoading(false);
    }
  }, [token, params]);

  useEffect(() => {
    void load();
  }, [load]);

  const applySearch = () => {
    setAppliedSearch(draft.search.trim());
    setPage(1);
  };

  const openDetail = useCallback(
    async (user: VisitorUser) => {
      setDetail(user);
      setEditing(false);
      setNotice("");
      setDetailLoading(true);
      try {
        const result = await getAdminUser(token, user.id, user.businessId);
        setDetail(result.user);
        setEditForm({
          name: result.user.name,
          phone: result.user.phone,
          email: result.user.email,
          note: result.user.note || "",
        });
      } catch (err) {
        setNotice(err instanceof Error ? err.message : "Could not load this customer.");
      } finally {
        setDetailLoading(false);
      }
    },
    [token]
  );

  async function removeManual(user: VisitorUser) {
    if (!user.manual) return;
    const ok = await confirm({ title: "Delete this customer?", message: `${displayName(user)} will be removed from the manual customer list. Tracked QR/queue activity is not deleted.`, confirmLabel: "Delete customer", danger: true });
    if (!ok) return;
    try {
      await deleteAdminUser(token, user.manualId || user.id, user.businessId);
      setDetail(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Delete failed.");
    }
  }

  async function saveManual(event: React.FormEvent) {
    event.preventDefault();
    if (!detail?.manual) return;
    setSaving(true);
    setError("");
    try {
      const updated = await updateAdminUser(token, detail.manualId || detail.id, {
        businessId: detail.businessId,
        ...editForm,
      });
      setDetail({ ...detail, ...updated });
      setEditing(false);
      setNotice("Saved.");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed.");
    } finally {
      setSaving(false);
    }
  }

  const summary = data?.summary;
  const users = data?.users ?? [];
  const businessOptions = useMemo(
    () => restaurants.slice().sort((a, b) => a.name.localeCompare(b.name)),
    [restaurants]
  );
  const restaurantsById = useMemo(
    () => new Map(restaurants.map((restaurant) => [restaurant.id, restaurant])),
    [restaurants]
  );
  const detailBusiness = detail ? restaurantsById.get(detail.businessId) : undefined;

  return (
    <div className="mt-5 space-y-4">
      <section className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Visitors", value: summary?.visitors ?? 0, icon: Users },
          { label: "Named / phone", value: summary?.known ?? 0, icon: UserPlus },
          { label: "Scanned QR", value: summary?.scanned ?? 0, icon: QrCode },
          { label: "Review given", value: summary?.reviewed ?? 0, icon: Star },
          { label: "Posted on Google", value: summary?.posted ?? 0, icon: Send },
          { label: "From QR", value: summary?.qr ?? 0, icon: QrCode },
          { label: "Direct link", value: summary?.direct ?? 0, icon: Monitor },
        ].map((card) => (
          <div key={card.label} className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              <card.icon className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
              {card.label}
            </div>
            <p className="mt-1.5 font-display text-2xl font-semibold text-white">{card.value}</p>
          </div>
        ))}
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-[200px] flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
              aria-hidden="true"
            />
            <input
              value={draft.search}
              onChange={(event) => {
                setDraft((current) => ({ ...current, search: event.target.value }));
              }}
              onKeyDown={(event) => {
                if (event.key === "Enter") applySearch();
              }}
              placeholder="Search name, phone, device, IP or business"
              className="min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={applySearch}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" /> Apply
          </button>
          <select
            value={draft.businessId}
            onChange={(event) => {
              setDraft((current) => ({ ...current, businessId: event.target.value }));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="">All businesses</option>
            {businessOptions.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name}
              </option>
            ))}
          </select>
          <select
            value={draft.source}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                source: event.target.value as Draft["source"],
              }));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Any source</option>
            <option value="qr">QR scan</option>
            <option value="direct">Direct link</option>
          </select>
          <select
            value={draft.reviewed}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                reviewed: event.target.value as Draft["reviewed"],
              }));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Review: any</option>
            <option value="yes">Review given</option>
            <option value="no">No review yet</option>
          </select>
          <select
            value={draft.posted}
            onChange={(event) => {
              setDraft((current) => ({
                ...current,
                posted: event.target.value as Draft["posted"],
              }));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="all">Google: any</option>
            <option value="yes">Posted</option>
            <option value="no">Not posted</option>
          </select>
          <select
            value={draft.sort}
            onChange={(event) =>
              setDraft((current) => ({ ...current, sort: event.target.value as Draft["sort"] }))
            }
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name A–Z</option>
            <option value="scans">Most scans</option>
            <option value="rating">Highest rating</option>
          </select>
          <select
            value={draft.pageSize}
            onChange={(event) => {
              setDraft((current) => ({ ...current, pageSize: Number(event.target.value) }));
              setPage(1);
            }}
            className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            {PAGE_SIZES.map((size) => (
              <option key={size} value={size}>
                {size} / page
              </option>
            ))}
          </select>
          <QuickRangePicker
            from={draft.from}
            to={draft.to}
            onApply={(from, to) => {
              setDraft((current) => ({ ...current, from, to }));
              setPage(1);
            }}
            onReset={() => {
              setDraft((current) => ({ ...current, from: "", to: "" }));
              setPage(1);
            }}
          />
          <button
            type="button"
            onClick={() =>
              downloadCsv("silveri-users", users, [
                { header: "Name", value: (row) => row.name || "" },
                { header: "Phone", value: (row) => row.phone || "" },
                { header: "Email", value: (row) => row.email || "" },
                { header: "Business", value: (row) => row.businessName },
                { header: "Plan", value: (row) => planFor(restaurantsById.get(row.businessId)) },
                { header: "Features", value: (row) => featuresFor(restaurantsById.get(row.businessId)) },
                { header: "Scans", value: (row) => row.scans },
                { header: "Reviews", value: (row) => row.reviews },
                { header: "Posted", value: (row) => row.posted },
                { header: "Last seen", value: (row) => row.lastSeen },
              ])
            }
            disabled={users.length === 0}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition hover:border-white/30 hover:text-white disabled:opacity-40"
          >
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.03] px-3 text-[11px] font-semibold text-neutral-300 transition-transform duration-150 hover:border-white/30 hover:text-white active:scale-90"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </button>
        </div>
        <p className="mt-2 text-[10.5px] text-silver-600">
          {data
            ? `${data.total} customer${data.total === 1 ? "" : "s"} in this view · device/IP kept for ${data.retentionDays} days`
            : "Loading customer activity…"}
        </p>
        {error ? <p className="mt-2 text-[11.5px] text-red-300">{error}</p> : null}
      </section>

      <section className="panel overflow-hidden p-4">
        {loading && !data ? (
          <div className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
            <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
            Loading customers…
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-6 text-center">
            <Users className="mx-auto h-6 w-6 text-silver-600" aria-hidden="true" />
            <p className="mt-2 text-[12.5px] text-silver-400">
              No customer activity matches this view yet.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="-mx-1 hidden overflow-x-auto lg:block">
              <table className="w-full min-w-[1240px] border-separate border-spacing-y-1 px-1 text-left">
                <thead>
                  <tr className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    <th className="px-2 py-1">Customer</th>
                    <th className="px-2 py-1">Business</th>
                    <th className="px-2 py-1">Plan</th>
                    <th className="px-2 py-1">Features</th>
                    <th className="px-2 py-1">Device / IP</th>
                    <th className="px-2 py-1">First / last seen</th>
                    <th className="px-2 py-1">Scans</th>
                    <th className="px-2 py-1">Review</th>
                    <th className="px-2 py-1">Google</th>
                    <th className="px-2 py-1 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((user) => (
                    <tr key={user.id} className="rounded-lg bg-ink-950/50 text-[11px] text-silver-300">
                      <td className="max-w-[220px] rounded-l-lg px-2 py-2">
                        <span className="block truncate text-[12px] font-semibold text-white">
                          {displayName(user)}
                        </span>
                        <span className="block truncate text-[10px] text-silver-500">
                          {user.phone || user.email || "No contact saved"}
                        </span>
                      </td>
                      <td className="max-w-[180px] px-2 py-2">
                        <span className="flex items-center gap-1.5">
                          <BusinessLogo
                            logo={restaurantsById.get(user.businessId)?.logo}
                            name={user.businessName}
                            className="h-5 w-5 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[8px] font-bold uppercase text-silver-300"
                          />
                          <span className="min-w-0">
                            <span className="block truncate text-silver-200">{user.businessName}</span>
                            <span className="block truncate text-[10px] text-silver-500">
                              {user.location || "—"}
                            </span>
                          </span>
                        </span>
                      </td>
                      <td className="px-2 py-2 text-silver-200">
                        {planFor(restaurantsById.get(user.businessId))}
                      </td>
                      <td className="px-2 py-2 text-silver-300">
                        {featuresFor(restaurantsById.get(user.businessId))}
                      </td>
                      <td className="px-2 py-2 font-mono text-[10px] text-silver-400">
                        <span className="block">{shortDevice(user.deviceId)}</span>
                        <span className="block">{user.ip || "—"}</span>
                      </td>
                      <td className="whitespace-nowrap px-2 py-2 text-[10.5px] text-silver-400">
                        <span className="block">{formatDate(user.firstSeen)}</span>
                        <span className="block">{formatWhen(user.lastSeen)}</span>
                      </td>
                      <td className="px-2 py-2">
                        <span className="text-white">{user.scans}</span>
                        <span className="block text-[10px] text-silver-500">
                          QR {user.sources.qr} · direct {user.sources.direct}
                        </span>
                      </td>
                      <td className="px-2 py-2">
                        {user.reviews > 0 ? (
                          <span className="text-emerald-300">
                            Yes{user.rating ? ` · ${user.rating}★` : ""}
                          </span>
                        ) : (
                          <span className="text-silver-500">No</span>
                        )}
                      </td>
                      <td className="px-2 py-2">
                        {user.posted > 0 ? (
                          <span className="text-emerald-300">Posted</span>
                        ) : (
                          <span className="text-silver-500">Not posted</span>
                        )}
                      </td>
                      <td className="whitespace-nowrap rounded-r-lg px-2 py-2 text-right">
                        <button
                          type="button"
                          onClick={() => void openDetail(user)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
                        >
                          <Eye className="h-3 w-3" aria-hidden="true" /> View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <ul className="space-y-2 lg:hidden">
              {users.map((user) => (
                <li key={user.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-white">
                        {displayName(user)}
                      </p>
                      <p className="truncate text-[10.5px] text-silver-500">
                        {user.phone || user.email || "No contact saved"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void openDetail(user)}
                      className="inline-flex min-h-[32px] shrink-0 items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300"
                    >
                      <Eye className="h-3 w-3" aria-hidden="true" /> View
                    </button>
                  </div>
                  <dl className="mt-2 grid grid-cols-2 gap-1.5 text-[10.5px]">
                    <div>
                      <dt className="text-silver-600">Business</dt>
                      <dd className="flex items-center gap-1.5 text-silver-300">
                        <BusinessLogo
                          logo={restaurantsById.get(user.businessId)?.logo}
                          name={user.businessName}
                          className="h-4 w-4 shrink-0 rounded border border-white/10 bg-white/[0.04] text-[7px] font-bold uppercase text-silver-300"
                        />
                        <span className="truncate">{user.businessName}</span>
                      </dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Plan</dt>
                      <dd className="text-silver-300">{planFor(restaurantsById.get(user.businessId))}</dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Bought features</dt>
                      <dd className="text-silver-300">
                        {featuresFor(restaurantsById.get(user.businessId))}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Last seen</dt>
                      <dd className="text-silver-300">{formatWhen(user.lastSeen)}</dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Scans / reviews</dt>
                      <dd className="text-silver-300">
                        {user.scans} / {user.reviews}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-silver-600">Posted</dt>
                      <dd className={user.posted > 0 ? "text-emerald-300" : "text-silver-400"}>
                        {user.posted > 0 ? "Yes" : "No"}
                      </dd>
                    </div>
                  </dl>
                </li>
              ))}
            </ul>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
              <span className="text-[10.5px] text-silver-500">
                Page {data?.page ?? 1} of {data?.pages ?? 1}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={(data?.page ?? 1) <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"
                >
                  <ChevronLeft className="h-3 w-3" aria-hidden="true" /> Prev
                </button>
                <button
                  type="button"
                  disabled={(data?.page ?? 1) >= (data?.pages ?? 1)}
                  onClick={() => setPage((current) => current + 1)}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-white/12 px-2 text-[10.5px] font-semibold text-silver-300 disabled:opacity-40"
                >
                  Next <ChevronRight className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {detail ? (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={`Customer ${displayName(detail)}`}
        >
          <div className="my-8 w-full max-w-3xl rounded-2xl border border-white/15 bg-[#0d0d0d] p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-start gap-2">
                <BusinessLogo
                  logo={detailBusiness?.logo}
                  name={detail.businessName}
                  className="mt-0.5 h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-silver-300"
                />
                <div className="min-w-0">
                  <h2 className="font-display text-lg font-semibold text-white">{displayName(detail)}</h2>
                  <p className="mt-0.5 text-[11.5px] text-silver-500">
                    {detail.businessName}
                    {detail.location ? ` · ${detail.location}` : ""}
                    {detail.manual ? " · manually added" : ""}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDetail(null);
                  setEditing(false);
                }}
                className="rounded-lg border border-white/10 p-1.5 text-silver-400 transition hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {detailLoading ? (
              <div className="mt-4 flex items-center gap-2 text-[12px] text-silver-400">
                <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" />
                Loading full history…
              </div>
            ) : null}

            {notice ? <p className="mt-3 text-[11.5px] text-emerald-300">{notice}</p> : null}
            {error ? <p className="mt-3 text-[11.5px] text-red-300">{error}</p> : null}

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Contact
                </p>
                <dl className="mt-2 space-y-1 text-[11.5px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Phone</dt>
                    <dd className="text-silver-200">{detail.phone || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Email</dt>
                    <dd className="truncate text-silver-200">{detail.email || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">First seen</dt>
                    <dd className="text-silver-200">{formatWhen(detail.firstSeen)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Last seen</dt>
                    <dd className="text-silver-200">{formatWhen(detail.lastSeen)}</dd>
                  </div>
                  {detail.note ? (
                    <div className="pt-1 text-[11px] text-silver-400">{detail.note}</div>
                  ) : null}
                </dl>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Tracking
                </p>
                <dl className="mt-2 space-y-1 text-[11.5px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Device ID</dt>
                    <dd className="truncate font-mono text-[10px] text-silver-300">
                      {detail.deviceId || "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">IP</dt>
                    <dd className="font-mono text-[10px] text-silver-300">{detail.ip || "—"}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Browser</dt>
                    <dd className="text-silver-200">
                      {[detail.browser, detail.platform].filter(Boolean).join(" · ") || "—"}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Sessions</dt>
                    <dd className="text-silver-200">{detail.sessions}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Plan &amp; features
                </p>
                <dl className="mt-2 space-y-1 text-[11.5px]">
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Plan</dt>
                    <dd className="text-right text-silver-200">{planFor(detailBusiness)}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-silver-500">Bought features</dt>
                    <dd className="text-right text-silver-200">{featuresFor(detailBusiness)}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {[
                { label: "Scans", value: detail.scans },
                { label: "Reviews", value: detail.reviews },
                { label: "Posted", value: detail.posted },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-white/10 bg-ink-950/60 p-2.5">
                  <p className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                    {item.label}
                  </p>
                  <p className="mt-1 text-lg font-semibold text-white">{item.value}</p>
                </div>
              ))}
            </div>

            {detail.manual && editing ? (
              <form onSubmit={(event) => void saveManual(event)} className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Edit manual customer
                </p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <input
                    value={editForm.name}
                    onChange={(event) => setEditForm((form) => ({ ...form, name: event.target.value }))}
                    placeholder="Name"
                    className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  />
                  <input
                    value={editForm.phone}
                    onChange={(event) => setEditForm((form) => ({ ...form, phone: event.target.value }))}
                    placeholder="Phone"
                    inputMode="tel"
                    className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  />
                  <input
                    value={editForm.email}
                    onChange={(event) => setEditForm((form) => ({ ...form, email: event.target.value }))}
                    placeholder="Email"
                    className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  />
                  <input
                    value={editForm.note}
                    onChange={(event) => setEditForm((form) => ({ ...form, note: event.target.value }))}
                    placeholder="Note (walk-in, regular…)"
                    className="min-h-[38px] rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
                  />
                </div>
                <div className="mt-2 flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 disabled:opacity-50"
                  >
                    {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                    Save
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="inline-flex min-h-[34px] items-center rounded-lg border border-white/12 px-3 text-[11px] font-semibold text-silver-300"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            ) : null}

            <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Visit history
              </p>
              {detail.timeline && detail.timeline.length > 0 ? (
                <div className="mt-2 max-h-64 overflow-y-auto">
                  <table className="w-full border-separate border-spacing-y-0.5 text-left text-[11px]">
                    <thead>
                      <tr className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">
                        <th className="px-2 py-1">When</th>
                        <th className="px-2 py-1">Action</th>
                        <th className="px-2 py-1">Rating</th>
                        <th className="px-2 py-1">Text</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.timeline.map((item, index) => (
                        <tr key={`${item.ts}-${index}`} className="bg-ink-950/50 text-silver-300">
                          <td className="whitespace-nowrap rounded-l-md px-2 py-1 text-silver-400">
                            {formatWhen(item.ts)}
                          </td>
                          <td className="px-2 py-1">{EVENT_LABEL[item.type] ?? item.type}</td>
                          <td className="px-2 py-1">{item.rating ? `${item.rating}★` : "—"}</td>
                          <td className="max-w-[240px] truncate rounded-r-md px-2 py-1 text-silver-400">
                            {item.review || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="mt-2 text-[11.5px] text-silver-500">
                  No tracked visits in the retention window.
                </p>
              )}
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[10.5px] text-silver-600">
                Device and IP are stored for {detail ? data?.retentionDays ?? 90 : 90} days.
              </span>
              <div className="flex gap-2">
                {detail.manual ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing((value) => !value)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/12 px-3 text-[11px] font-semibold text-silver-300"
                    >
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void removeManual(detail)}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 text-[11px] font-semibold text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </>
                ) : null}
                <button
                  type="button"
                  onClick={() => {
                    setDetail(null);
                    setEditing(false);
                  }}
                  className="inline-flex min-h-[34px] items-center rounded-lg border border-white/12 px-3 text-[11px] font-semibold text-silver-300"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function AddUserPanel({
  token,
  restaurants,
  onCreated,
}: {
  token: string;
  restaurants: Restaurant[];
  onCreated: () => void;
}) {
  const [form, setForm] = useState({
    businessId: "",
    name: "",
    phone: "",
    email: "",
    note: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const businessOptions = useMemo(
    () => restaurants.slice().sort((a, b) => a.name.localeCompare(b.name)),
    [restaurants]
  );

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!form.businessId || !form.name.trim()) {
      setError("Pick a business and enter a name.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await createAdminUser(token, {
        businessId: form.businessId,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        note: form.note.trim(),
      });
      setForm({ businessId: "", name: "", phone: "", email: "", note: "" });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the customer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-5 grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <section className="panel p-5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
          Customer details
        </h2>
        <form onSubmit={(event) => void submit(event)} className="mt-3 space-y-2.5">
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              Business
            </span>
            <select
              value={form.businessId}
              onChange={(event) => setForm((current) => ({ ...current, businessId: event.target.value }))}
              className="mt-1 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white focus:border-white/30 focus:outline-none"
            >
              <option value="">Select a business</option>
              {businessOptions.map((business) => (
                <option key={business.id} value={business.id}>
                  {business.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              Name
            </span>
            <input
              value={form.name}
              onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
              placeholder="Walk-in guest name"
              className="mt-1 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          <div className="grid gap-2.5 sm:grid-cols-2">
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Phone
              </span>
              <input
                value={form.phone}
                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                inputMode="tel"
                placeholder="10-digit mobile"
                className="mt-1 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                Email
              </span>
              <input
                value={form.email}
                onChange={(event) => setForm((current) => ({ ...current, email: event.target.value }))}
                placeholder="Optional"
                className="mt-1 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              Note
            </span>
            <input
              value={form.note}
              onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
              placeholder="Regular, walk-in, birthday…"
              className="mt-1 min-h-[42px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
            />
          </label>
          {error ? <p className="text-[11.5px] text-red-300">{error}</p> : null}
          <button
            type="submit"
            disabled={busy || !form.businessId || !form.name.trim()}
            className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
            Add customer
          </button>
        </form>
      </section>

      <aside className="panel h-fit p-5">
        <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
          How users appear
        </h2>
        <ul className="mt-3 space-y-2 text-[11.5px] text-silver-300">
          {[
            "Scanning a QR or opening a review/menu/queue page creates a visitor row automatically, tied to the browser device ID.",
            "Joining the waiting queue attaches the guest's name and phone to that same device.",
            "Manual entries are for walk-ins and phone customers who never scanned — they show 0 scans until the device matches.",
            "Owner logins see name, phone, visit counts and review status for their own business; device ID and IP stay admin-only.",
          ].map((point) => (
            <li key={point} className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              {point}
            </li>
          ))}
        </ul>
      </aside>
    </div>
  );
}
