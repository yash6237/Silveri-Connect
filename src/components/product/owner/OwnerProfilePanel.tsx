import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import { Check, ImagePlus, KeyRound, Loader2, MapPin, Phone, Save, Store } from "lucide-react";
import {
  changeOwnerPassword,
  updateOwnerProfile,
  uploadOwnerLogo,
  type OwnerProfileInput,
  type Restaurant,
} from "../../../lib/app-api";
import { compressImage } from "../../../lib/image";
import { BusinessLogo } from "../BusinessLogo";
import { QrBundle } from "../QrBundle";

const PLAN_LABEL: Record<string, string> = {
  "1m": "1 month",
  "2m": "2 months",
  "3m": "3 months",
  "12m": "1 year",
};

type OwnerProfileForm = {
  name: string;
  brandName: string;
  storeCode: string;
  storeNumber: string;
  avgServiceMin: string;
  address: string;
  phone: string;
  whatsapp: string;
  hours: string;
  cuisine: string;
  area: string;
  city: string;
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

/**
 * Owner profile: their own business information, plan state and every QR card.
 * Plan, modules and status stay read-only here; only the admin can change them.
 */
export function OwnerProfilePanel({
  credential,
  restaurant,
  onSaved,
}: {
  credential: string;
  restaurant: Restaurant;
  onSaved: (next: Restaurant) => void;
}) {
  const [form, setForm] = useState<OwnerProfileForm>(() => toForm(restaurant));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [uploadNotice, setUploadNotice] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState("");
  const [pwNotice, setPwNotice] = useState("");
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setForm(toForm(restaurant));
  }, [restaurant]);

  const plan = restaurant.subscription;
  const planText = plan?.plan
    ? plan.planLabel && plan.planLabel !== plan.plan
      ? plan.planLabel
      : PLAN_LABEL[plan.plan] || plan.plan
    : "No plan";
  const place = [restaurant.area, restaurant.city].filter(Boolean).join(", ") || "Location not set";

  const dirty = useMemo(
    () => JSON.stringify(form) !== JSON.stringify(toForm(restaurant)),
    [form, restaurant]
  );

  const patch = (key: keyof OwnerProfileForm, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
    setNotice("");
  };

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (saving) return;
    const lat = numberOrNull(form.lat);
    const lng = numberOrNull(form.lng);
    // Profile edits are a separate action from logo upload; keep its notice visible
    // only on the upload row and let a profile save show its own message.
    setUploadNotice("");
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
      const input: OwnerProfileInput = {
        name: form.name.trim(),
        brandName: form.brandName.trim(),
        storeCode: form.storeCode.trim(),
        storeNumber: form.storeNumber.trim(),
        avgServiceMin: Math.max(0, Math.min(120, Number(form.avgServiceMin) || 0)),
        address: form.address.trim(),
        phone: form.phone.trim(),
        whatsapp: form.whatsapp.trim(),
        hours: form.hours.trim(),
        cuisine: form.cuisine.trim(),
        area: form.area.trim(),
        city: form.city.trim(),
        logo: form.logo.trim(),
        geo: { lat, lng },
      };
      const next = await updateOwnerProfile(credential, input);
      onSaved({ ...restaurant, ...next });
      setNotice("Profile saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the profile.");
    } finally {
      setSaving(false);
    }
  };

  const uploadLogo = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    setUploadError("");
    setUploadNotice("");
    setNotice("");
    try {
      const dataUrl = await compressImage(file, 500, 0.82);
      const { url } = await uploadOwnerLogo(credential, dataUrl);
      const next = await updateOwnerProfile(credential, { logo: url });
      onSaved({ ...restaurant, ...next });
      setForm((current) => ({ ...current, logo: next.logo || url }));
      setUploadNotice("Logo updated.");
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : "Could not upload that image.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submitPassword = async (event: React.FormEvent) => {
    event.preventDefault();
    if (pwBusy) return;
    setPwError("");
    setPwNotice("");
    if (!currentPassword || !newPassword) {
      setPwError("Enter your current password and a new password.");
      return;
    }
    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New passwords do not match.");
      return;
    }
    setPwBusy(true);
    try {
      await changeOwnerPassword(credential, currentPassword, newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPwNotice("Password changed.");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Could not change password.");
    } finally {
      setPwBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-4">
      <section className="panel p-4">
        <div className="flex flex-wrap items-start gap-4">
          <div className="flex flex-col items-center gap-2">
            <button
              type="button"
              data-logo-upload="owner"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="group relative block h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04] transition hover:border-amber-400/50 focus-visible:border-amber-400 focus-visible:outline-none disabled:cursor-wait"
              aria-label={restaurant.logo ? "Change logo" : "Upload logo"}
              title={restaurant.logo ? "Change logo" : "Upload logo"}
            >
              <BusinessLogo
                logo={restaurant.logo}
                name={restaurant.name}
                className="h-full w-full"
                fallbackClassName="text-[18px] font-bold uppercase text-silver-300"
              />
              {uploading ? (
                <span className="absolute inset-0 grid place-items-center bg-ink-950/70">
                  <Loader2 className="h-5 w-5 animate-spin text-amber-300" aria-hidden="true" />
                </span>
              ) : (
                <span className="absolute inset-0 grid place-items-center bg-ink-950/65 text-silver-100 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                  <ImagePlus className="h-5 w-5" aria-hidden="true" />
                </span>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              data-logo-input="owner"
              onChange={(event) => void uploadLogo(event.target.files?.[0])}
            />
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="font-display text-lg font-semibold text-white">{restaurant.name}</h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-silver-400">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3 w-3" aria-hidden="true" /> {place}
              </span>
              {restaurant.phone ? (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3 w-3" aria-hidden="true" /> {restaurant.phone}
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <Store className="h-3 w-3" aria-hidden="true" /> {restaurant.category || restaurant.type}
              </span>
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                disabled={uploading}
                className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 text-[11px] font-semibold text-amber-200 transition hover:border-amber-400/60 hover:bg-amber-500/15 disabled:opacity-50"
              >
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ImagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                {uploading ? "Uploading..." : restaurant.logo ? "Change logo" : "Upload logo"}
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

            <dl className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-lg border border-white/10 bg-ink-950/50 p-2">
                <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">Plan</dt>
                <dd className="mt-0.5 text-[11.5px] font-semibold text-white">{planText}</dd>
              </div>
              <div className="rounded-lg border border-white/10 bg-ink-950/50 p-2">
                <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">Amount</dt>
                <dd className="mt-0.5 text-[11.5px] font-semibold text-white">
                  {plan?.amount ? `₹${plan.amount.toLocaleString("en-IN")}` : "—"}
                </dd>
              </div>
              <div className="rounded-lg border border-white/10 bg-ink-950/50 p-2">
                <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">Ends</dt>
                <dd className="mt-0.5 text-[11.5px] font-semibold text-white">
                  {plan?.endDate || "—"}
                </dd>
              </div>
              <div className="rounded-lg border border-white/10 bg-ink-950/50 p-2">
                <dt className="text-[9px] uppercase tracking-[0.12em] text-silver-600">Days left</dt>
                <dd
                  className={clsx(
                    "mt-0.5 text-[11.5px] font-semibold",
                    plan?.daysLeft !== null && plan?.daysLeft !== undefined && plan.daysLeft < 0
                      ? "text-red-300"
                      : "text-white"
                  )}
                >
                  {plan?.daysLeft === null || plan?.daysLeft === undefined
                    ? "—"
                    : plan.daysLeft < 0
                      ? "Expired"
                      : `${plan.daysLeft} days`}
                </dd>
              </div>
            </dl>

            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: "Reviews", on: restaurant.modules?.review },
                { label: "Menu", on: restaurant.modules?.menu },
                { label: "Queue", on: restaurant.modules?.queue },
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
            </div>

            {(restaurant.services?.length ?? 0) > 0 ? (
              <div className="mt-2 flex flex-wrap items-center gap-1">
                <span className="text-[9px] uppercase tracking-[0.12em] text-silver-600">
                  Services
                </span>
                {(restaurant.services ?? []).map((service) => (
                  <span
                    key={service}
                    className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[9.5px] text-silver-300"
                  >
                    {service}
                  </span>
                ))}
              </div>
            ) : null}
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
      </section>

      <section className="panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-[15px] font-semibold text-white">Business details</h2>
            <p className="text-[10.5px] text-silver-500">
              Shown on your public review, menu and queue pages.
            </p>
          </div>
          {notice ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] font-semibold text-emerald-300">
              <Check className="h-3 w-3" aria-hidden="true" /> {notice}
            </span>
          ) : null}
        </div>

        <form onSubmit={save} className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Business name">
              <input
                value={form.name ?? ""}
                onChange={(event) => patch("name", event.target.value)}
                required
                minLength={2}
                maxLength={120}
                className={inputClass}
              />
            </Field>
            <Field label="Category">
              <input
                value={restaurant.category || restaurant.type || ""}
                readOnly
                className={`${inputClass} text-silver-400`}
              />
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
                value={form.phone ?? ""}
                onChange={(event) => patch("phone", event.target.value)}
                maxLength={20}
                className={inputClass}
                placeholder="+91 98765 43210"
              />
            </Field>
            <Field label="WhatsApp">
              <input
                value={form.whatsapp ?? ""}
                onChange={(event) => patch("whatsapp", event.target.value)}
                maxLength={20}
                className={inputClass}
                placeholder="Optional"
              />
            </Field>
            <Field label="Area">
              <input
                value={form.area ?? ""}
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
            <Field label="Hours">
              <input
                value={form.hours ?? ""}
                onChange={(event) => patch("hours", event.target.value)}
                maxLength={120}
                className={inputClass}
                placeholder="11am – 11pm"
              />
            </Field>
            {(restaurant.type || "restaurant") === "restaurant" ? (
              <Field label="Cuisine">
                <input
                  value={form.cuisine ?? ""}
                  onChange={(event) => patch("cuisine", event.target.value)}
                  maxLength={120}
                  className={inputClass}
                  placeholder="North Indian, Chinese"
                />
              </Field>
            ) : null}
            <Field label="Logo URL">
              <input
                value={form.logo ?? ""}
                onChange={(event) => patch("logo", event.target.value)}
                maxLength={500}
                className={inputClass}
                placeholder="Upload above or paste a https link"
              />
            </Field>
          </div>
          <Field label="Address">
            <textarea
              value={form.address ?? ""}
              onChange={(event) => patch("address", event.target.value)}
              maxLength={200}
              rows={2}
              className={`${inputClass} min-h-[60px] py-2`}
            />
          </Field>

          {error ? <p className="text-[11px] text-red-300">{error}</p> : null}

          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] text-silver-600">
              Plan, modules and status are managed by Silveri Connect.
            </p>
            <button
              type="submit"
              disabled={saving || !form.name?.trim()}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
            >
              {saving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {dirty ? "Save changes" : "Saved"}
            </button>
          </div>
        </form>
      </section>

      <section className="panel p-4">
        <div className="flex items-center gap-2">
          <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-amber-400">
            <KeyRound className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="font-display text-[15px] font-semibold text-white">Change password</h2>
            <p className="text-[10.5px] text-silver-500">Use this when you want a new password. Forgot password still works from login.</p>
          </div>
        </div>
        <form onSubmit={(event) => void submitPassword(event)} className="mt-4 grid gap-3 sm:grid-cols-3">
          <Field label="Current password">
            <input
              type="password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
              className={inputClass}
            />
          </Field>
          <Field label="New password">
            <input
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              className={inputClass}
              placeholder="At least 8 characters"
            />
          </Field>
          <Field label="Confirm new password">
            <input
              type="password"
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              autoComplete="new-password"
              minLength={8}
              className={inputClass}
            />
          </Field>
          {pwError ? <p className="text-[11px] text-red-300 sm:col-span-3">{pwError}</p> : null}
          {pwNotice ? <p className="text-[11px] text-emerald-300 sm:col-span-3">{pwNotice}</p> : null}
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={pwBusy}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3.5 text-[11.5px] font-semibold text-silver-200 transition hover:border-amber-400/40 hover:text-amber-200 disabled:opacity-50"
            >
              {pwBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />}
              Change password
            </button>
          </div>
        </form>
      </section>

      <section className="panel p-4">
        <h2 className="font-display text-[15px] font-semibold text-white">QR cards</h2>
        <p className="text-[10.5px] text-silver-500">
          Download PNG, copy or share any code. Every scan is tracked against your business.
        </p>
        <div className="mt-3">
          <QrBundle business={restaurant} />
        </div>
      </section>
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

function toForm(restaurant: Restaurant): OwnerProfileForm {
  return {
    name: restaurant.name || "",
    brandName: restaurant.brandName || "",
    storeCode: restaurant.storeCode || restaurant.slug || "",
    storeNumber: restaurant.storeNumber || "",
    avgServiceMin: String(restaurant.avgServiceMin ?? ""),
    address: restaurant.address || "",
    phone: restaurant.phone || "",
    whatsapp: restaurant.whatsapp || "",
    hours: restaurant.hours || "",
    cuisine: restaurant.cuisine || "",
    area: restaurant.area || "",
    city: restaurant.city || "",
    logo: restaurant.logo || "",
    lat: restaurant.geo?.lat != null ? String(restaurant.geo.lat) : "",
    lng: restaurant.geo?.lng != null ? String(restaurant.geo.lng) : "",
  };
}
