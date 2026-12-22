import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  Check,
  ImagePlus,
  Loader2,
  MessageSquare,
  Pencil,
  Save,
  ShieldCheck,
  Star,
  Store,
  Users,
} from "lucide-react";
import {
  listAdminReviews,
  listAdminUsers,
  updateRestaurant,
  uploadBusinessLogo,
  type AdminReviewList,
  type Restaurant,
  type VisitorList,
} from "../../../lib/app-api";
import { compressImage } from "../../../lib/image";
import { QrBundle } from "../QrBundle";

const PLAN_LABEL: Record<string, string> = {
  "1m": "1 month",
  "2m": "2 months",
  "3m": "3 months",
  "12m": "1 year",
};

const FEATURE_LABELS = {
  review: "Review",
  menu: "Menu",
  queue: "Queue",
  rewards: "Rewards",
} as const;

function boughtFeatures(business: Restaurant): string[] {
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
  return (Object.keys(FEATURE_LABELS) as Array<keyof typeof FEATURE_LABELS>)
    .filter((key) => Boolean(flags[key]) || listed.includes(key))
    .map((key) => FEATURE_LABELS[key]);
}

const BUSINESS_TYPES = [
  { id: "restaurant", label: "Restaurant" },
  { id: "salon", label: "Salon" },
  { id: "shop", label: "Shop" },
] as const;

type ProfileForm = {
  name: string;
  ownerName: string;
  brandName: string;
  storeCode: string;
  storeNumber: string;
  avgServiceMin: string;
  phone: string;
  whatsapp: string;
  address: string;
  area: string;
  city: string;
  hours: string;
  category: string;
  logo: string;
  lat: string;
  lng: string;
};

function numberOrNull(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : null;
}

function toForm(business: Restaurant): ProfileForm {
  return {
    name: business.name || "",
    ownerName: business.ownerName || "",
    brandName: business.brandName || "",
    storeCode: business.storeCode || business.slug || "",
    storeNumber: business.storeNumber || "",
    avgServiceMin: String(business.avgServiceMin ?? ""),
    phone: business.phone || "",
    whatsapp: business.whatsapp || "",
    address: business.address || "",
    area: business.area || "",
    city: business.city || "",
    hours: business.hours || "",
    category: business.category || business.type || "restaurant",
    logo: business.logo || "",
    lat: business.geo?.lat != null ? String(business.geo.lat) : "",
    lng: business.geo?.lng != null ? String(business.geo.lng) : "",
  };
}

/**
 * Admin view of one client: everything the owner sees about their own business,
 * plus admin-only contact editing, logo upload and every QR card.
 */
export function ClientProfilePanel({
  token,
  restaurants,
  profileId,
  onSelect,
  business,
  onUpdated,
  onOpenFull,
  onEditPlan,
}: {
  token: string;
  restaurants: Restaurant[];
  profileId: string;
  onSelect: (id: string) => void;
  business: Restaurant | null;
  onUpdated: (next: Restaurant) => void;
  onOpenFull: (business: Restaurant) => void;
  onEditPlan: (business: Restaurant) => void;
}) {
  const [form, setForm] = useState<ProfileForm>(() =>
    business ? toForm(business) : toForm({} as Restaurant)
  );
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [activity, setActivity] = useState<{
    users: VisitorList | null;
    reviews: AdminReviewList | null;
  }>({ users: null, reviews: null });
  const [activityLoading, setActivityLoading] = useState(false);

  useEffect(() => {
    if (business) setForm(toForm(business));
    setError("");
    setNotice("");
    setUploadError("");
    setUploadNotice("");
  }, [business?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // The detail page is the single place an operator checks a client: recent
  // customers, reviews, menu and queue come from the same scoped APIs the
  // Users and Reviews pages use, so nothing is duplicated or stale.
  useEffect(() => {
    if (!business?.id) {
      setActivity({ users: null, reviews: null });
      return;
    }
    let alive = true;
    setActivityLoading(true);
    (async () => {
      const [users, reviews] = await Promise.allSettled([
        listAdminUsers(token, { businessId: business.id, pageSize: 5 }),
        listAdminReviews(token, { businessId: business.id, pageSize: 5 }),
      ]);
      if (!alive) return;
      setActivity({
        users: users.status === "fulfilled" ? users.value : null,
        reviews: reviews.status === "fulfilled" ? reviews.value : null,
      });
      setActivityLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [business?.id, token]);

  const patch = (key: keyof ProfileForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!business || saving) return;
    setUploadNotice("");
    if (form.name.trim().length < 2) {
      setError("Business name is too short.");
      return;
    }
    const lat = numberOrNull(form.lat);
    const lng = numberOrNull(form.lng);
    if (
      (form.lat.trim() && lat === null) ||
      (form.lng.trim() && lng === null) ||
      (lat !== null && Math.abs(lat) > 90) ||
      (lng !== null && Math.abs(lng) > 180)
    ) {
      setError("Latitude must be between -90 and 90, and longitude between -180 and 180.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const updated = await updateRestaurant(token, business.id, {
        name: form.name.trim(),
        ownerName: form.ownerName.trim(),
        brandName: form.brandName.trim(),
        storeCode: form.storeCode.trim(),
        storeNumber: form.storeNumber.trim(),
        avgServiceMin: Math.max(0, Math.min(120, Number(form.avgServiceMin) || 0)),
        phone: form.phone.trim(),
        whatsapp: form.whatsapp.trim(),
        address: form.address.trim(),
        area: form.area.trim(),
        city: form.city.trim(),
        hours: form.hours.trim(),
        category: form.category.trim(),
        logo: form.logo.trim(),
        geo: { lat, lng },
      });
      onUpdated({ ...business, ...updated });
      setNotice("Client profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the profile.");
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (file: File | undefined) => {
    if (!file || !business) return;
    setUploading(true);
    setUploadError("");
    setUploadNotice("");
    setNotice("");
    try {
      const dataUrl = await compressImage(file, 500, 0.82);
      const { url } = await uploadBusinessLogo(token, business.id, dataUrl);
      const updated = await updateRestaurant(token, business.id, { logo: url });
      onUpdated({ ...business, ...updated });
      setForm((current) => ({ ...current, logo: updated.logo || url }));
      setUploadNotice("Logo updated.");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not upload that logo.");
    } finally {
      setUploading(false);
      if (logoInputRef.current) logoInputRef.current.value = "";
    }
  };

  const subscription = business?.subscription;
  const bought = business ? boughtFeatures(business) : [];
  const menuSections = business?.menu?.sections ?? [];
  const menuItems = menuSections.flatMap((section) => section.items ?? []);
  const visitors = activity.users;
  const recentReviews = activity.reviews?.rows ?? [];
  const recentCustomers = visitors?.users ?? [];
  const queue = business?.queue;

  return (
    <div className="mt-5 space-y-4">
      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-white">Client profile</h2>
            <p className="text-[10.5px] text-silver-500">
              Pick a client, then edit their contact, logo, location and QR bundle.
            </p>
          </div>
          <select
            aria-label="Choose client"
            value={profileId}
            onChange={(event) => onSelect(event.target.value)}
            className="min-h-[38px] max-w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white focus:border-white/30 focus:outline-none"
          >
            {restaurants.map((rest) => (
              <option key={rest.id} value={rest.id}>
                {rest.name}
              </option>
            ))}
          </select>
        </div>

        {business ? (
          <>
            <div className="mt-4 flex flex-wrap items-start gap-4">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  data-logo-upload="client"
                  onClick={() => logoInputRef.current?.click()}
                  disabled={uploading}
                  className="group relative block h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] transition hover:border-amber-400/50 focus-visible:border-amber-400 focus-visible:outline-none disabled:cursor-wait"
                  aria-label={business.logo ? "Change client logo" : "Upload client logo"}
                  title={business.logo ? "Change client logo" : "Upload client logo"}
                >
                  {business.logo ? (
                    <img
                      src={business.logo}
                      alt={`${business.name} logo`}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="grid h-full w-full place-items-center text-[15px] font-bold uppercase text-silver-200">
                      {business.name.slice(0, 2)}
                    </span>
                  )}
                  {uploading ? (
                    <span className="absolute inset-0 grid place-items-center bg-ink-950/70">
                      <Loader2 className="h-4 w-4 animate-spin text-amber-300" aria-hidden="true" />
                    </span>
                  ) : (
                    <span className="absolute inset-0 grid place-items-center bg-ink-950/65 text-silver-100 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                      <ImagePlus className="h-4 w-4" aria-hidden="true" />
                    </span>
                  )}
                </button>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  data-logo-input="client"
                  onChange={(event) => void uploadLogo(event.target.files?.[0])}
                />
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate font-display text-base font-semibold text-white">
                  {business.name}
                </p>
                <p className="mt-0.5 text-[11.5px] text-silver-400">
                  {[business.category, business.area, business.city].filter(Boolean).join(" · ") ||
                    "No category or location yet"}
                </p>
                {(business.services?.length ?? 0) > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {(business.services ?? []).map((service) => (
                      <span
                        key={service}
                        className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] text-silver-300"
                      >
                        {service}
                      </span>
                    ))}
                  </div>
                ) : null}
                <p className="mt-1 text-[10.5px] text-silver-500">
                  Owner {business.ownerName || "not added"} · {business.owner?.email || "No login email"}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    disabled={uploading}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/15 disabled:opacity-50"
                  >
                    {uploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {uploading ? "Uploading..." : business.logo ? "Change logo" : "Upload logo"}
                  </button>
                  <span className="text-[10px] text-silver-500">PNG, JPG or WebP · auto-resized</span>
                  {uploadNotice ? (
                    <span
                      role="status"
                      className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300"
                    >
                      <Check className="h-3 w-3" aria-hidden="true" /> {uploadNotice}
                    </span>
                  ) : null}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {[
                    { label: "Review", on: business.modules?.review },
                    { label: "Menu", on: business.modules?.menu },
                    { label: "Queue", on: business.modules?.queue },
                  ].map((mod) => (
                    <span
                      key={mod.label}
                      className={clsx(
                        "rounded-md border px-2 py-0.5 text-[9.5px] font-semibold",
                        mod.on
                          ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                          : "border-white/10 bg-white/[0.02] text-silver-600"
                      )}
                    >
                      {mod.label} {mod.on ? "on" : "off"}
                    </span>
                  ))}
                  <span
                    className={clsx(
                      "rounded-md border px-2 py-0.5 text-[9.5px] font-semibold",
                      business.status === "disabled"
                        ? "border-red-500/25 bg-red-500/10 text-red-300"
                        : "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                    )}
                  >
                    {business.status === "disabled" ? "Disabled" : "Active"}
                  </span>
                </div>
              </div>
            </div>

            {uploadError ? (
              <p
                role="alert"
                className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300"
              >
                {uploadError}
              </p>
            ) : null}

            <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Plan</dt>
                <dd className="mt-0.5 text-[12px] font-semibold text-white">
                  {subscription?.plan
                    ? subscription.planLabel && subscription.planLabel !== subscription.plan
                      ? subscription.planLabel
                      : PLAN_LABEL[subscription.plan] || subscription.plan
                    : "No plan"}
                </dd>
                <dd className="text-[10.5px] text-silver-500">
                  {subscription?.amount
                    ? `₹${subscription.amount.toLocaleString("en-IN")}`
                    : "No amount"}
                </dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Days left</dt>
                <dd
                  className={clsx(
                    "mt-0.5 text-[12px] font-semibold",
                    typeof subscription?.daysLeft === "number" && subscription.daysLeft < 0
                      ? "text-red-300"
                      : "text-white"
                  )}
                >
                  {typeof subscription?.daysLeft !== "number"
                    ? "—"
                    : subscription.daysLeft < 0
                      ? "Expired"
                      : `${subscription.daysLeft} days`}
                </dd>
                <dd className="text-[10.5px] text-silver-500">
                  {subscription?.endDate ? `ends ${subscription.endDate}` : "—"}
                </dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">QR codes</dt>
                <dd className="mt-0.5 text-[12px] font-semibold text-white">
                  {business.qrs?.length ?? 0}
                </dd>
                <dd className="text-[10.5px] text-silver-500">
                  {business.stats?.scans ?? 0} scans
                </dd>
              </div>
              <div className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
                <dt className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">Reviews</dt>
                <dd className="mt-0.5 text-[12px] font-semibold text-white">
                  {business.stats?.selects ?? 0}
                </dd>
                <dd className="text-[10.5px] text-silver-500">
                  {business.stats?.pushes ?? 0} posted to Google
                </dd>
              </div>
            </dl>

            <div className="mt-2.5 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-600">
                Bought features
              </span>
              {bought.length ? (
                bought.map((feature) => (
                  <span
                    key={feature}
                    className="rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300"
                  >
                    {feature}
                  </span>
                ))
              ) : (
                <span className="text-[11px] text-silver-500">No features enabled</span>
              )}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onEditPlan(business)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-white px-3 text-[11px] font-bold text-black transition hover:bg-neutral-200"
              >
                <Pencil className="h-3 w-3" aria-hidden="true" /> Plan &amp; access
              </button>
              <button
                type="button"
                onClick={() => onOpenFull(business)}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11px] font-semibold text-silver-200 transition hover:border-white/35 hover:text-white"
              >
                <Store className="h-3 w-3" aria-hidden="true" /> Open in All Business
              </button>
              <span className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[10.5px] text-silver-500">
                <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Admin-only device &amp; IP data
              </span>
            </div>
          </>
        ) : (
          <p className="mt-3 text-[12px] text-silver-500">
            No businesses yet. Add one from Add Business.
          </p>
        )}
      </section>

      {business ? (
        <>
          <section className="panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-white">
                  Activity snapshot
                </h2>
                <p className="text-[10.5px] text-silver-500">
                  Live scans, customers, reviews, menu and queue for this client. Device and IP stay
                  admin-only.
                </p>
              </div>
              {activityLoading ? (
                <span className="inline-flex items-center gap-1.5 text-[10.5px] text-silver-500">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Loading
                </span>
              ) : null}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {[
                { icon: Users, label: "Customers", value: visitors?.summary.visitors ?? 0 },
                { icon: ShieldCheck, label: "Scans", value: business.stats?.scans ?? 0 },
                { icon: MessageSquare, label: "Reviews", value: business.stats?.selects ?? 0 },
                { icon: Star, label: "Posted", value: visitors?.summary.posted ?? 0 },
              ].map((card) => (
                <div
                  key={card.label}
                  className="rounded-xl border border-white/10 bg-white/[0.02] p-2.5"
                >
                  <card.icon className="h-3.5 w-3.5 text-silver-500" aria-hidden="true" />
                  <p className="mt-1.5 font-display text-lg font-semibold text-white">
                    {card.value}
                  </p>
                  <p className="text-[9.5px] uppercase tracking-[0.12em] text-silver-600">
                    {card.label}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-ink-950/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    Recent reviews
                  </h3>
                  <span className="text-[10px] text-silver-600">
                    {activity.reviews?.total ?? 0} total
                  </span>
                </div>
                {recentReviews.length === 0 ? (
                  <p className="mt-2 text-[11px] text-silver-500">
                    No reviews yet. They appear here as customers rate and post.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {recentReviews.slice(0, 5).map((row) => (
                      <li
                        key={row.id}
                        className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-2 py-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white">
                            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" />
                            {row.rating ? `${row.rating}★` : "—"}
                            <span className="font-normal text-silver-500">
                              · {row.category || "All"}
                            </span>
                          </span>
                          <span
                            className={clsx(
                              "rounded-md border px-1.5 py-0.5 text-[9px] font-semibold",
                              row.posted
                                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300"
                                : "border-white/10 text-silver-500"
                            )}
                          >
                            {row.posted ? "Posted" : "Not posted"}
                          </span>
                        </div>
                        {row.review ? (
                          <p className="mt-0.5 truncate text-[10.5px] text-silver-400">
                            “{row.review}”
                          </p>
                        ) : null}
                        <p className="mt-0.5 text-[9.5px] text-silver-600">
                          {row.customerName || row.customerPhone || "Anonymous"} ·{" "}
                          {new Date(row.ts).toLocaleString()}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="rounded-xl border border-white/10 bg-ink-950/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    Recent customers
                  </h3>
                  <span className="text-[10px] text-silver-600">
                    {visitors?.total ?? 0} total
                  </span>
                </div>
                {recentCustomers.length === 0 ? (
                  <p className="mt-2 text-[11px] text-silver-500">
                    No customer activity in the retention window yet.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1.5">
                    {recentCustomers.slice(0, 5).map((row) => (
                      <li
                        key={row.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] px-2 py-1.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-[11px] font-medium text-silver-200">
                            {row.name || row.phone || "Anonymous"}
                          </p>
                          <p className="truncate text-[9.5px] text-silver-600">
                            {row.deviceId ? "Device tracked" : "Manual entry"} ·{" "}
                            {new Date(row.lastSeen).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="shrink-0 text-right text-[9.5px] text-silver-500">
                          <p>{row.scans} scans</p>
                          <p>
                            {row.reviews} reviews · {row.posted} posted
                          </p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-ink-950/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    Digital menu
                  </h3>
                  <span className="text-[10px] text-silver-600">
                    {business.modules?.menu ? "Module on" : "Module off"}
                  </span>
                </div>
                {!business.modules?.menu ? (
                  <p className="mt-2 text-[11px] text-silver-500">This client does not use the menu.</p>
                ) : menuItems.length === 0 ? (
                  <p className="mt-2 text-[11px] text-silver-500">
                    No menu items yet. The owner adds them from Digital Menu.
                  </p>
                ) : (
                  <>
                    <p className="mt-1.5 text-[10.5px] text-silver-500">
                      {menuSections.length} sections · {menuItems.length} items ·{" "}
                      {menuItems.filter((item) => item.active).length} available
                    </p>
                    <ul className="mt-1.5 space-y-1">
                      {menuItems.slice(0, 5).map((item) => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-[11px]"
                        >
                          <span className="flex min-w-0 items-center gap-1.5">
                            <span
                              className={clsx(
                                "h-1.5 w-1.5 shrink-0 rounded-full",
                                item.diet === "veg"
                                  ? "bg-emerald-400"
                                  : item.diet === "nonveg"
                                    ? "bg-red-400"
                                    : "bg-silver-600"
                              )}
                              aria-hidden="true"
                            />
                            <span className="truncate text-silver-200">{item.name}</span>
                            {!item.active ? (
                              <span className="shrink-0 text-[9px] text-silver-600">hidden</span>
                            ) : null}
                          </span>
                          <span className="shrink-0 text-silver-400">₹{item.price || "0"}</span>
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </div>

              <div className="rounded-xl border border-white/10 bg-ink-950/40 p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    Waiting queue
                  </h3>
                  <span className="text-[10px] text-silver-600">
                    {business.modules?.queue ? "Module on" : "Module off"}
                  </span>
                </div>
                {!business.modules?.queue ? (
                  <p className="mt-2 text-[11px] text-silver-500">This client does not use the queue.</p>
                ) : (
                  <dl className="mt-2 grid grid-cols-3 gap-2">
                    <div>
                      <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">
                        Status
                      </dt>
                      <dd
                        className={clsx(
                          "text-[11.5px] font-semibold",
                          queue?.open ? "text-emerald-300" : "text-silver-400"
                        )}
                      >
                        {queue?.open ? "Open" : "Closed"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">
                        Now serving
                      </dt>
                      <dd className="text-[11.5px] font-semibold text-white">
                        {queue?.counter ? `#${queue.counter}` : "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">Day</dt>
                      <dd className="text-[11.5px] font-semibold text-white">
                        {queue?.day || "—"}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            </div>
          </section>

          <section className="panel p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-[15px] font-semibold text-white">
                  Business information
                </h2>
                <p className="text-[10.5px] text-silver-500">
                  These details show on the public review, menu and queue pages.
                </p>
              </div>
              {notice ? (
                <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300">
                  <Check className="h-3 w-3" aria-hidden="true" /> {notice}
                </span>
              ) : null}
            </div>

            <form onSubmit={save} className="mt-3 space-y-3">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Business name">
                  <input
                    value={form.name}
                    onChange={(event) => patch("name", event.target.value)}
                    required
                    minLength={2}
                    maxLength={120}
                    className={inputClass}
                  />
                </Field>
                <Field label="Owner name">
                  <input
                    value={form.ownerName}
                    onChange={(event) => patch("ownerName", event.target.value)}
                    maxLength={120}
                    className={inputClass}
                  />
                </Field>
                <Field label="Business type">
                  <select
                    value={form.category}
                    onChange={(event) => patch("category", event.target.value)}
                    className={inputClass}
                  >
                    {BUSINESS_TYPES.map((type) => (
                      <option key={type.id} value={type.id} className="bg-ink-900">
                        {type.label}
                      </option>
                    ))}
                    {BUSINESS_TYPES.some((type) => type.id === form.category) ? null : (
                      <option value={form.category} className="bg-ink-900">
                        {form.category}
                      </option>
                    )}
                  </select>
                </Field>
                <Field label="Brand">
                  <input
                    value={form.brandName}
                    onChange={(event) => patch("brandName", event.target.value)}
                    maxLength={120}
                    className={inputClass}
                    placeholder="Chai Point"
                  />
                </Field>
                <Field label="Store code">
                  <input
                    value={form.storeCode}
                    onChange={(event) => patch("storeCode", event.target.value)}
                    maxLength={48}
                    className={inputClass}
                    placeholder="chai-point-koramangala"
                  />
                </Field>
                <Field label="Store no.">
                  <input
                    value={form.storeNumber}
                    onChange={(event) => patch("storeNumber", event.target.value)}
                    maxLength={24}
                    className={inputClass}
                    placeholder="412"
                  />
                </Field>
                <Field label="Avg min / guest">
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={form.avgServiceMin}
                    onChange={(event) => patch("avgServiceMin", event.target.value)}
                    className={inputClass}
                    placeholder="5"
                  />
                </Field>
                <Field label="Phone">
                  <input
                    value={form.phone}
                    onChange={(event) => patch("phone", event.target.value)}
                    maxLength={20}
                    className={inputClass}
                    placeholder="+91 98765 43210"
                  />
                </Field>
                <Field label="WhatsApp">
                  <input
                    value={form.whatsapp}
                    onChange={(event) => patch("whatsapp", event.target.value)}
                    maxLength={20}
                    className={inputClass}
                    placeholder="Optional"
                  />
                </Field>
                <Field label="Hours">
                  <input
                    value={form.hours}
                    onChange={(event) => patch("hours", event.target.value)}
                    maxLength={120}
                    className={inputClass}
                    placeholder="11am – 11pm"
                  />
                </Field>
                <Field label="Area">
                  <input
                    value={form.area}
                    onChange={(event) => patch("area", event.target.value)}
                    maxLength={100}
                    className={inputClass}
                  />
                </Field>
                <Field label="City">
                  <input
                    value={form.city}
                    onChange={(event) => patch("city", event.target.value)}
                    maxLength={80}
                    className={inputClass}
                  />
                </Field>
                <Field label="Latitude">
                  <input
                    type="number"
                    step="any"
                    min={-90}
                    max={90}
                    value={form.lat}
                    onChange={(event) => patch("lat", event.target.value)}
                    className={inputClass}
                    placeholder="12.9352"
                  />
                </Field>
                <Field label="Longitude">
                  <input
                    type="number"
                    step="any"
                    min={-180}
                    max={180}
                    value={form.lng}
                    onChange={(event) => patch("lng", event.target.value)}
                    className={inputClass}
                    placeholder="77.6245"
                  />
                </Field>
                <Field label="Logo URL">
                  <input
                    value={form.logo}
                    onChange={(event) => patch("logo", event.target.value)}
                    maxLength={500}
                    className={inputClass}
                    placeholder="Upload above or paste a https link"
                  />
                </Field>
              </div>
              <Field label="Address">
                <textarea
                  value={form.address}
                  onChange={(event) => patch("address", event.target.value)}
                  maxLength={200}
                  rows={2}
                  className={`${inputClass} min-h-[60px] py-2`}
                />
              </Field>

              {error ? <p className="text-[11px] text-red-300">{error}</p> : null}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[10px] text-silver-600">
                  Plan, amount, dates, modules and access are managed from Plan &amp; access.
                </p>
                <button
                  type="submit"
                  disabled={saving || form.name.trim().length < 2}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Save className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Save profile
                </button>
              </div>
            </form>
          </section>

          <section className="panel p-4">
            <h2 className="font-display text-[15px] font-semibold text-white">All QR cards</h2>
            <p className="text-[10.5px] text-silver-500">
              Every review, menu and queue code for this client. Download PNG, copy or share the link.
            </p>
            <div className="mt-3">
              <QrBundle business={business} />
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}

const inputClass =
  "min-h-[38px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[12px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        {label}
      </span>
      {children}
    </label>
  );
}
