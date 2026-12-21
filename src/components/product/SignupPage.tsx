import { useMemo, useState } from "react";
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  ClipboardCopy,
  Loader2,
  Mail,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { submitSignup, type MailDraft, type SignupRequest } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

const TYPES = [
  { value: "restaurant", label: "Restaurant / Cafe" },
  { value: "salon", label: "Salon / Studio" },
  { value: "shop", label: "Shop / Store" },
] as const;

type Done = { request: SignupRequest; adminMail: MailDraft; expiresIn: string };

const PRODUCT_OPTIONS = [
  { value: "", label: "Select a plan/product" },
  { value: "review", label: "Starter - QR Review only" },
  { value: "menu", label: "Starter - Digital Menu only" },
  { value: "queue", label: "Starter - Waiting Queue only" },
  { value: "reward", label: "Starter - Digital Reward only" },
  { value: "review-menu", label: "Growth - QR Review + Digital Menu" },
  { value: "review-queue", label: "Growth - QR Review + Waiting Queue" },
  { value: "review-reward", label: "Growth - QR Review + Digital Reward" },
  { value: "menu-queue", label: "Growth - Digital Menu + Waiting Queue" },
  { value: "menu-reward", label: "Growth - Digital Menu + Digital Reward" },
  { value: "queue-reward", label: "Growth - Waiting Queue + Digital Reward (custom)" },
  { value: "review-menu-queue", label: "Growth - QR Review + Digital Menu + Waiting Queue" },
  { value: "all", label: "Growth - All four products" },
] as const;

function readSelection() {
  if (typeof window === "undefined") return { plan: "", product: "" };
  const params = new URLSearchParams(window.location.search);
  const plan = (params.get("plan") || "").trim().toLowerCase();
  const rawProduct = (params.get("product") || "").trim().toLowerCase();
  const aliases: Record<string, string> = {
    "ai-review": "review",
    "smart-review": "review",
    "qr-menu": "menu",
    loyalty: "rewards",
    tapqueue: "queue",
  };
  const product = aliases[rawProduct] || rawProduct;
  return { plan, product };
}

export function SignupPage() {
  const initial = readSelection();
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
    selectedProduct:
      initial.product ||
      (initial.plan === "growth" || initial.plan === "scale" ? "all" : ""),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<Done | null>(null);
  const [copied, setCopied] = useState(false);

  const selectedPlan = useMemo(() => {
    if (form.selectedProduct === "all") return initial.plan === "scale" ? "scale" : "growth";
    if (["review", "menu", "queue", "reward"].includes(form.selectedProduct)) return "starter";
    if (form.selectedProduct) return initial.plan === "scale" ? "scale" : "growth";
    return initial.plan || "";
  }, [form.selectedProduct, initial.plan]);

  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.selectedProduct) {
      setError("Please select a plan or product before signing up.");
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
        selectedPlan,
        selectedProduct: form.selectedProduct,
      });
      setDone(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit signup.");
    } finally {
      setBusy(false);
    }
  };

  const copyMail = async () => {
    if (!done) return;
    const text = `To: admin@silvericonnect.com\nSubject: ${done.adminMail.subject}\n\n${done.adminMail.body}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard may be blocked; the draft is visible on screen anyway */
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
            can sign in, and your dashboard will show only the products you bought.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Selected plan / product
              </span>
              <select
                value={form.selectedProduct}
                onChange={(event) => set("selectedProduct", event.target.value)}
                className={`mt-1.5 ${inputClass}`}
              >
                {PRODUCT_OPTIONS.map((option) => (
                  <option key={option.value || "none"} value={option.value} className="bg-ink-900">
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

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
              Admin approval is pending. The approval link stays valid for{" "}
              <strong>{done.expiresIn}</strong>. After approval, use the email link/password setup
              to sign in. Your dashboard will show only the products you selected.
            </p>

            <div className="mt-3 rounded-xl border border-white/10 bg-ink-950/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Mail for admin
                </p>
                <button
                  type="button"
                  onClick={() => void copyMail()}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10.5px] font-semibold text-silver-300 transition hover:text-white"
                >
                  <ClipboardCopy className="h-3 w-3" aria-hidden="true" />
                  {copied ? "Copied" : "Copy"}
                </button>
              </div>
              <p className="mt-1.5 text-[11.5px] font-semibold text-white">{done.adminMail.subject}</p>
              <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-silver-400">
                {done.adminMail.body}
              </pre>
            </div>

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

            <p className="mt-3 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-silver-600">
              <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
              No mail provider is connected yet, so the admin draft is shown here to copy. Automatic
              mail switches on when a provider key is added.
            </p>
          </div>
        </div>
      ) : null}
    </ProductShell>
  );
}
