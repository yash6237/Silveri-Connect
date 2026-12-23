import { useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  Loader2,
  Mail,
  UserRound,
  X,
} from "lucide-react";
import { submitSignup, type PlanFeature, type PlanTier, type SignupRequest } from "../../lib/app-api";
import { planOffers } from "../../lib/plans";
import { shortPlanName, usePublicPlans, type PublicPlan } from "../../lib/public-plans";
import { inr } from "../PlanPrice";
import { ProductShell } from "./ProductShell";
import { ResendEmail } from "./ConfirmEmailPage";

const TYPES = [
  { value: "restaurant", label: "Restaurant / Cafe" },
  { value: "salon", label: "Salon / Studio" },
  { value: "shop", label: "Shop / Store" },
] as const;

type Done = { request: SignupRequest; emailSent?: boolean };

const TIERS: Array<{ tier: PlanTier; label: string }> = [
  { tier: "single", label: "Single product, without dashboard" },
  { tier: "starter", label: "Starter" },
  { tier: "growth", label: "Growth" },
];

const OLD_PRODUCT: Record<string, PlanFeature[]> = {
  "ai-review": ["review"],
  "smart-review": ["review"],
  "qr-menu": ["menu"],
  loyalty: ["rewards"],
  tapqueue: ["queue"],
  "combo-a": ["review", "menu"],
  "combo-b": ["review", "queue"],
  all: ["review", "menu", "queue", "rewards"],
};

/** The plan a link asks for: a plan id, or the older `?plan=starter&product=menu` form. */
function planFromUrl(plans: PublicPlan[]): PublicPlan | undefined {
  const params = new URLSearchParams(window.location.search);
  const asked = (params.get("plan") || "").trim().toLowerCase();
  const product = (params.get("product") || "").trim().toLowerCase();
  const exact = plans.find((plan) => plan.id === asked);
  if (exact || (!product && asked !== "growth")) return exact;
  const wanted =
    OLD_PRODUCT[product || "all"] ||
    product.split("-").map((part) => (part === "reward" ? "rewards" : part) as PlanFeature);
  return plans.find(
    (plan) =>
      plan.tier === (wanted.length === 1 ? "starter" : "growth") &&
      plan.products.length === wanted.length &&
      wanted.every((item) => plan.products.includes(item))
  );
}

export function SignupPage() {
  const { plans: allPlans, loading: plansLoading, error: plansError } = usePublicPlans();
  const plans = allPlans.filter((plan) => plan.products.length > 0 && planOffers(plan).length > 0);
  const [picked, setPicked] = useState<string | null>(null);
  const plan = picked === null ? planFromUrl(plans) : plans.find((item) => item.id === picked);
  const offers = plan ? planOffers(plan) : [];
  const [duration, setDuration] = useState(() => new URLSearchParams(window.location.search).get("duration") || "");
  const offer = offers.find((item) => item.duration === duration) ?? offers[0];
  const [form, setForm] = useState({
    businessName: "",
    ownerName: "",
    email: "",
    phone: "",
    city: "",
    type: "restaurant" as (typeof TYPES)[number]["value"],
    password: "",
    confirm: "",
    message: "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!plan || !offer) {
      setError("Please choose a plan before signing up.");
      return;
    }
    if (form.password !== form.confirm) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    setBusy(true);
    try {
      const result = await submitSignup({
        businessName: form.businessName,
        ownerName: form.ownerName,
        email: form.email,
        password: form.password,
        phone: form.phone,
        city: form.city,
        type: form.type,
        message: form.message,
        planId: plan.id,
        duration: offer.duration,
      });
      setDone(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit signup.");
    } finally {
      setBusy(false);
    }
  };

  const inputClass =
    "min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none";

  return (
    <ProductShell maxWidth="max-w-lg" label="Sign up">
      <div className="mx-auto mt-8 w-full max-w-lg">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-white">Create your business account</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            Choose your plan, submit your details, and wait for admin approval. After approval you
            can sign in and see the products you bought.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <div className="grid gap-3 sm:grid-cols-[1.6fr_1fr]">
              <label className="block min-w-0">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">Plan</span>
                <select
                  required
                  value={plan?.id || ""}
                  onChange={(event) => setPicked(event.target.value)}
                  className={`mt-1.5 ${inputClass}`}
                >
                  <option value="">{plansLoading ? "Loading plans…" : "Choose a plan"}</option>
                  {TIERS.map(({ tier, label }) => {
                    const rows = plans.filter((item) => item.tier === tier);
                    return rows.length ? (
                      <optgroup key={tier} label={label} className="bg-ink-900">
                        {rows.map((item) => (
                          <option key={item.id} value={item.id}>{shortPlanName(item)}</option>
                        ))}
                      </optgroup>
                    ) : null;
                  })}
                </select>
              </label>
              <label className="block min-w-0">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">Duration</span>
                <select
                  value={offer?.duration || ""}
                  disabled={!offer}
                  onChange={(event) => setDuration(event.target.value)}
                  className={`mt-1.5 ${inputClass}`}
                >
                  {offers.map((item) => (
                    <option key={item.duration} value={item.duration} className="bg-ink-900">{item.label}</option>
                  ))}
                </select>
              </label>
            </div>
            {offer ? (
              <p className="text-[13px] text-silver-300" aria-live="polite">
                Price: <strong className="text-white">{inr(offer.price)}</strong> for {offer.months === 1 ? "1 month" : `${offer.months} months`}
              </p>
            ) : null}
            {plansError ? <p role="alert" className="text-[12px] text-red-300">{plansError}</p> : null}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Business name
                </span>
                <input
                  required
                  minLength={2}
                  value={form.businessName}
                  onChange={(event) => set("businessName", event.target.value)}
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="Silveri Kitchen"
                />
              </label>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Business type
                </span>
                <select
                  value={form.type}
                  onChange={(event) => set("type", event.target.value as typeof form.type)}
                  className={`mt-1.5 ${inputClass}`}
                >
                  {TYPES.map((type) => (
                    <option key={type.value} value={type.value} className="bg-ink-900">
                      {type.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Your name
                </span>
                <div className="relative mt-1.5">
                  <UserRound
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500"
                    aria-hidden="true"
                  />
                  <input
                    required
                    value={form.ownerName}
                    onChange={(event) => set("ownerName", event.target.value)}
                    className={`${inputClass} pl-9`}
                    placeholder="Owner name"
                  />
                </div>
              </label>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Phone
                </span>
                <input
                  value={form.phone}
                  onChange={(event) => set("phone", event.target.value)}
                  inputMode="tel"
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="+91..."
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Email
                </span>
                <div className="relative mt-1.5">
                  <Mail
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500"
                    aria-hidden="true"
                  />
                  <input
                    required
                    type="email"
                    value={form.email}
                    onChange={(event) => set("email", event.target.value)}
                    autoComplete="email"
                    className={`${inputClass} pl-9`}
                    placeholder="owner@business.com"
                  />
                </div>
              </label>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  City
                </span>
                <input
                  value={form.city}
                  onChange={(event) => set("city", event.target.value)}
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="Bengaluru"
                />
              </label>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Password
                </span>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.password}
                  onChange={(event) => set("password", event.target.value)}
                  autoComplete="new-password"
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="At least 6 characters"
                />
              </label>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Confirm password
                </span>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={form.confirm}
                  onChange={(event) => set("confirm", event.target.value)}
                  autoComplete="new-password"
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="Type it again"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Anything we should know? (optional)
              </span>
              <textarea
                value={form.message}
                onChange={(event) => set("message", event.target.value)}
                rows={2}
                className="mt-1.5 w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 py-2.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                placeholder="Number of outlets, current tools, etc."
              />
            </label>

            {error ? (
              <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Sending request..." : "Request account approval"}
            </button>
          </form>

          <p className="mt-4 border-t border-white/5 pt-3 text-center text-[11px] text-silver-500">
            Already approved?{" "}
            <a href="/owner/login" className="font-semibold text-amber-300 hover:text-amber-200">
              Sign in
            </a>
          </p>
        </div>
      </div>

      {done ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Signup received"
          className="fixed inset-0 z-50 grid place-items-center bg-ink-950/80 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-2xl border border-white/10 bg-ink-900 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-[15px] font-semibold text-white">Request received</h2>
                  <p className="text-[11.5px] text-silver-500">
                    {done.request.businessName} - {done.request.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDone(null)}
                aria-label="Close"
                className="rounded-lg border border-white/10 p-1.5 text-silver-400 transition hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2.5 text-[12px] leading-relaxed text-amber-100">
              {done.emailSent ? (
                <>
                  We sent a confirmation link to <strong>{done.request.email}</strong>. Open it within 24
                  hours. You can sign in after your email is confirmed and our team approves your account.
                </>
              ) : (
                <>
                  Your request is waiting for approval. You can sign in with your email and password once our
                  team approves it.
                </>
              )}
            </p>

            {done.emailSent ? <ResendEmail email={done.request.email} /> : null}

            <div className="mt-4 flex flex-wrap gap-2">
              <a
                href="/owner/login"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Go to sign in <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
              <button
                type="button"
                onClick={() => setDone(null)}
                className="inline-flex min-h-[40px] items-center rounded-xl border border-white/10 px-4 text-[12px] font-semibold text-silver-300 transition hover:text-white"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ProductShell>
  );
}
