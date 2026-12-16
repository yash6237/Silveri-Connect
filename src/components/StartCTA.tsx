import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowRight, Check, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";
import { products } from "../data";
import { Btn, Reveal, Section } from "./ui";

type Status = "idle" | "loading" | "success" | "error";

const businesses = [
  "Restaurant / Café",
  "Salon / Barber",
  "Clinic / Hospital",
  "Shop / Retail",
  "Professional",
  "Other",
];

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem("silveri_stack");
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((id): id is string => typeof id === "string")
      .map((id) => products.find((product) => product.id === id)?.name ?? id)
      .slice(0, 20);
  } catch {
    return [];
  }
}

const benefits = [
  "Go live in minutes, not weeks",
  "No app needed for your customers",
  "Start now, upgrade only when ready",
];

export function StartCTA() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");
  const [stack, setStack] = useState<string[]>([]);
  const successRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    business: businesses[0],
  });

  useEffect(() => {
    const sync = () => setStack(readStack());
    sync();
    window.addEventListener("silveri:stack", sync);
    return () => window.removeEventListener("silveri:stack", sync);
  }, []);

  useEffect(() => {
    if (status === "success") successRef.current?.focus();
  }, [status]);

  const update = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStatus("loading");
    setError("");
    const payload = { ...form, tools: stack };
    try {
      const response = await fetch("/api/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(data?.error ?? "Could not submit right now. Please try again.");
      }

      const encoded = new URLSearchParams();
      encoded.set("form-name", "lead");
      encoded.set("name", payload.name);
      encoded.set("email", payload.email);
      encoded.set("business", payload.business);
      encoded.set("phone", payload.phone);
      encoded.set("tools", payload.tools.join(", "));
      try {
        await fetch("/", {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: encoded.toString(),
        });
      } catch {}

      setStatus("success");
      setForm({ name: "", email: "", phone: "", business: businesses[0] });
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    }
  };

  return (
    <Section id="start" ariaLabel="Get started with Silveri Connect">
      <div className="container-x">
        <div className="relative overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.13] via-ink-800 to-ink-900 p-6 sm:p-9 lg:p-12">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(245,166,35,0.2),transparent_65%)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(234,228,216,0.08),transparent_65%)]"
          />

          <div className="relative grid gap-10 lg:grid-cols-[0.95fr_1.05fr] lg:gap-14">
            <div>
              <Reveal>
                <span className="eyebrow">
                  <span className="h-px w-7 bg-amber-500/80" aria-hidden="true" />
                  Get started
                </span>
                <h2 className="mt-3 text-3xl font-semibold leading-[1.06] text-white sm:text-4xl lg:text-[2.7rem]">
                  Ready for your first{" "}
                  <span className="text-amber-300">50 reviews?</span>
                </h2>
                <p className="mt-4 max-w-md text-[14.5px] leading-relaxed text-silver-400">
                  Tell us a little about your business. We will set up the right first tool
                  and share a free QR you can print today.
                </p>
              </Reveal>

              <Reveal delay={0.08}>
                <ul className="mt-6 space-y-3">
                  {benefits.map((benefit) => (
                    <li key={benefit} className="flex items-center gap-2.5 text-[13px] text-silver-300">
                      <span className="grid h-6 w-6 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      </span>
                      {benefit}
                    </li>
                  ))}
                </ul>
              </Reveal>

              <Reveal delay={0.14}>
                <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[11.5px] text-silver-400">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    SSL secure
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    Razorpay + PayPal
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    Made in India
                  </span>
                </div>
              </Reveal>
            </div>

            <Reveal delay={0.1}>
              <div className="rounded-2xl border border-white/10 bg-ink-900/70 p-5 shadow-glow sm:p-6">
                {status === "success" ? (
                  <div
                    ref={successRef}
                    role="status"
                    aria-live="polite"
                    tabIndex={-1}
                    className="flex min-h-[360px] flex-col items-center justify-center text-center outline-none"
                  >
                    <span className="grid h-14 w-14 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10">
                      <CheckCircle2 className="h-7 w-7 text-emerald-400" aria-hidden="true" />
                    </span>
                    <h3 className="mt-4 text-xl font-semibold text-white">Request received.</h3>
                    <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-silver-400">
                      We received your setup request. Our team reviews it and contacts you by email
                      shortly. This is a request, not an account yet — there is no automatic
                      approval email.
                    </p>
                    <a
                      href="/signup"
                      className="mt-3 text-[11.5px] font-semibold text-amber-300 hover:text-amber-200"
                    >
                      Need an owner login now? Sign up here.
                    </a>
                    <button
                      type="button"
                      onClick={() => setStatus("idle")}
                      className="mt-6 inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-4 text-[12.5px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                    >
                      Send another request
                    </button>
                  </div>
                ) : (
                  <form onSubmit={onSubmit} className="space-y-4" aria-label="Get started form">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <label className="block">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                          Your name
                        </span>
                        <input
                          required
                          value={form.name}
                          onChange={(event) => update("name", event.target.value)}
                          placeholder="Aarav Mehta"
                          autoComplete="name"
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                          Email
                        </span>
                        <input
                          required
                          type="email"
                          value={form.email}
                          onChange={(event) => update("email", event.target.value)}
                          placeholder="you@business.com"
                          autoComplete="email"
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                          Business type
                        </span>
                        <select
                          value={form.business}
                          onChange={(event) => update("business", event.target.value)}
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white focus:border-amber-500/50 focus:outline-none"
                        >
                          {businesses.map((business) => (
                            <option key={business} value={business} className="bg-ink-900">
                              {business}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block">
                        <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                          Phone / WhatsApp
                        </span>
                        <input
                          type="tel"
                          value={form.phone}
                          onChange={(event) => update("phone", event.target.value)}
                          placeholder="Optional"
                          autoComplete="tel"
                          className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                        />
                      </label>
                    </div>

                    {stack.length > 0 ? (
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
                        <div className="text-[10px] uppercase tracking-[0.16em] text-silver-500">
                          Your selected tools
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                          {stack.map((tool) => (
                            <span
                              key={tool}
                              className="inline-flex items-center rounded-md border border-amber-500/20 bg-amber-500/10 px-2 py-1 text-[10.5px] font-medium text-amber-200"
                            >
                              {tool}
                            </span>
                          ))}
                        </div>
                      </div>
                    ) : null}

                    {status === "error" ? (
                      <p
                        role="alert"
                        className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-[12px] text-red-300"
                      >
                        {error}
                      </p>
                    ) : null}

                    <Btn type="submit" className="w-full" disabled={status === "loading"}>
                      {status === "loading" ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                          Sending...
                        </>
                      ) : (
                        <>
                          Get my free setup
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </>
                      )}
                    </Btn>
                    <p className="text-center text-[10.5px] leading-relaxed text-silver-500">
                      Submitting sends a setup request, not an account. Our team reviews it and
                      contacts you by email. No spam, no card required.
                    </p>
                  </form>
                )}
              </div>
            </Reveal>
          </div>
        </div>
      </div>
    </Section>
  );
}
