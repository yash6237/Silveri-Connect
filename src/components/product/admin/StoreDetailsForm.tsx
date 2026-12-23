import { useState } from "react";
import { Check, Loader2, Save } from "lucide-react";
import { updateRestaurant, type Restaurant } from "../../../lib/app-api";

/** Brand + store fields an operator changes after the first demo. */
export function StoreDetailsForm({
  token,
  restaurant,
  onSaved,
}: {
  token: string;
  restaurant: Restaurant;
  onSaved: (next: Restaurant) => void;
}) {
  const [form, setForm] = useState({
    brandName: restaurant.brandName || "",
    storeCode: restaurant.storeCode || restaurant.slug,
    storeNumber: restaurant.storeNumber || "",
    city: restaurant.city || "",
    area: restaurant.area || "",
    phone: restaurant.phone || "",
    hours: restaurant.hours || "",
    cuisine: restaurant.cuisine || "",
    avgServiceMin: String(restaurant.avgServiceMin ?? ""),
    lat: restaurant.geo?.lat != null ? String(restaurant.geo.lat) : "",
    lng: restaurant.geo?.lng != null ? String(restaurant.geo.lng) : "",
  });
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setSaved(false);
    setError("");
    try {
      const numbers = [form.lat, form.lng].map((value) => (value.trim() ? Number(value) : null));
      const next = await updateRestaurant(token, restaurant.id, {
        brandName: form.brandName.trim(),
        storeCode: form.storeCode.trim(),
        storeNumber: form.storeNumber.trim(),
        city: form.city.trim(),
        area: form.area.trim(),
        phone: form.phone.trim(),
        hours: form.hours.trim(),
        cuisine: form.cuisine.trim(),
        avgServiceMin: Math.max(0, Math.min(120, Number(form.avgServiceMin) || 0)),
        geo: {
          lat: numbers[0] != null && Number.isFinite(numbers[0]) ? numbers[0] : null,
          lng: numbers[1] != null && Number.isFinite(numbers[1]) ? numbers[1] : null,
        },
      });
      onSaved(next);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save store details.");
    } finally {
      setBusy(false);
    }
  };

  const field = (
    key: keyof typeof form,
    label: string,
    placeholder: string,
    type = "text"
  ) => (
    <label className="block">
      <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        {label}
      </span>
      <input
        type={type}
        value={form[key]}
        onChange={(event) => setForm((f) => ({ ...f, [key]: event.target.value }))}
        placeholder={placeholder}
        className="mt-1 min-h-[36px] w-full rounded-lg border border-white/10 bg-ink-950/70 px-2.5 text-[11.5px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
      />
    </label>
  );

  return (
    <form onSubmit={save} className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-2.5">
      <div className="flex items-center justify-between">
        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
          Brand &amp; store details
        </p>
        {saved ? (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300">
            <Check className="h-3 w-3" aria-hidden="true" /> Saved
          </span>
        ) : null}
      </div>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {field("brandName", "Brand", "Chai Point")}
        {field("storeCode", "Store code", "chai-point-koramangala")}
        {field("storeNumber", "Store no.", "412")}
        {field("avgServiceMin", "Avg min / guest", "5", "number")}
        {field("city", "City", "Bengaluru")}
        {field("area", "Area", "Koramangala")}
        {field("phone", "Phone", "98765 43210", "tel")}
        {field("hours", "Hours", "7am – 11pm")}
        {(restaurant.type || "restaurant") === "restaurant" ? field("cuisine", "Cuisine", "North Indian, Chinese") : null}
        {field("lat", "Latitude", "12.9352", "number")}
        {field("lng", "Longitude", "77.6245", "number")}
      </div>
      {error ? (
        <p role="alert" className="mt-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2 py-1.5 text-[10.5px] text-red-300">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy}
        className="mt-2 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15 disabled:opacity-50"
      >
        {busy ? (
          <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        ) : (
          <Save className="h-3 w-3" aria-hidden="true" />
        )}
        {busy ? "Saving…" : "Save store"}
      </button>
    </form>
  );
}
