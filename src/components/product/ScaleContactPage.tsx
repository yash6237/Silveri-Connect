import { useState } from "react";
import { ArrowRight, CheckCircle2, Loader2, Mail, Send } from "lucide-react";
import { submitLead } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

const OUTLETS = ["1 outlet", "2-5 outlets", "6-20 outlets", "20+ outlets"] as const;

const NEEDS = [
  "Multiple outlets and staff logins",
  "A single QR review page per outlet",
  "Digital menus for every location",
  "Waiting queue for each counter",
  "Custom pricing and onboarding",
] as const;

type Form = {
  business: string;
  name: string;
  email: string;
  phone: string;
  outlets: string;
  message: string;
};

const inputClass =
  "mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none";

export function ScaleContactPage() {
  const [form, setForm] = useState<Form>({
    business: "",
    name: "",
    email: "",
    phone: "",
    outlets: OUTLETS[1],
    message: "",
  });
  const [selected, setSelected] = useState<string[]>([...NEEDS.slice(0, 2)]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  const set = <K extends keyof Form>(key: K, value: Form[K]) =>
    setForm((current) => ({ ...current, [key]: value }));

  const toggle = (need: string) =>
    setSelected((current) =>
      current.includes(need) ? current.filter((item) => item !== need) : [...current, need]
    );

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (!form.business.trim() || !form.email.trim()) {
      setError("Please enter your business name and email address.");
      return;
    }
    setBusy(true);
    try {
      const answers = [
        `Business: ${form.business.trim()}`,
        `Contact: ${form.name.trim() || "-"}`,
        `Outlets: ${form.outlets}`,
        `Needs: ${selected.length ? selected.join("; ") : "-"}`,
        `Details: ${form.message.trim() || "-"}`,
      ].join("\n");
      await submitLead({
        name: form.name.trim() || form.business.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        business: form.business.trim(),
        message: `Scale plan request.\n${answers}`,
        source: "pricing-scale",
        products: selected,
      });
      setSent(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send your request. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-2xl" label="Scale plan">
      <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-8">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-amber-500/25 bg-amber-500/[0.08] text-amber-400">
          <Mail className="h-5 w-5" aria-hidden="true" />
        </span>
        <h1 className="mt-4 font-display text-2xl font-semibold text-white">Talk to us about Scale</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-silver-400">
          Tell us a little about your outlets and what you need. Our team will review your answers and
          send a custom plan and price within one working day.
        </p>

        {sent ? (
          <div className="mt-6 rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.07] p-5">
            <div className="flex items-center gap-2 text-emerald-300">
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
              <h2 className="text-[15px] font-semibold">Request received</h2>
            </div>
            <p className="mt-2 text-[12.5px] leading-relaxed text-emerald-100/80">
              Thanks {form.name.trim() || "there"}. We have your answers and will contact you at{" "}
              <span className="font-semibold">{form.email.trim()}</span> within one working day.
            </p>
            <a
              href="/"
              className="mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 px-4 text-[12px] font-semibold text-silver-200 transition hover:border-white/30 hover:text-white"
            >
              Back to the site
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                  Business name
                </span>
                <input
                  value={form.business}
                  onChange={(event) => set("business", event.target.value)}
                  placeholder="Your company or brand"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                  Your name
                </span>
                <input
                  value={form.name}
                  onChange={(event) => set("name", event.target.value)}
                  placeholder="Full name"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                  Email
                </span>
                <input
                  type="email"
                  value={form.email}
                  onChange={(event) => set("email", event.target.value)}
                  placeholder="you@company.com"
                  className={inputClass}
                />
              </label>
              <label className="block">
                <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                  Phone (optional)
                </span>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(event) => set("phone", event.target.value)}
                  placeholder="+91 98765 43210"
                  className={inputClass}
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                Number of outlets
              </span>
              <select
                value={form.outlets}
                onChange={(event) => set("outlets", event.target.value)}
                className={inputClass}
              >
                {OUTLETS.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>

            <fieldset className="rounded-xl border border-white/10 bg-ink-950/40 p-3.5">
              <legend className="px-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                What do you need?
              </legend>
              <div className="mt-1 grid gap-2 sm:grid-cols-2">
                {NEEDS.map((need) => (
                  <label key={need} className="flex items-start gap-2 text-[12px] text-silver-300">
                    <input
                      type="checkbox"
                      checked={selected.includes(need)}
                      onChange={() => toggle(need)}
                      className="mt-0.5 h-3.5 w-3.5 accent-amber-500"
                    />
                    {need}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
                Anything else? (optional)
              </span>
              <textarea
                value={form.message}
                onChange={(event) => set("message", event.target.value)}
                rows={3}
                placeholder="Tell us about your locations, team size or timeline"
                className={`${inputClass} min-h-[92px] py-2.5`}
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
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Send className="h-4 w-4" aria-hidden="true" />}
              {busy ? "Sending..." : "Send my requirements"}
            </button>
            <p className="text-center text-[10.5px] text-silver-600">
              We use these answers only to prepare your Scale quote.
            </p>
          </form>
        )}
      </div>
    </ProductShell>
  );
}
