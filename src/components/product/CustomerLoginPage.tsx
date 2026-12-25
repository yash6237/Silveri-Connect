import { useEffect, useState } from "react";
import { Loader2, ShieldCheck, Smartphone } from "lucide-react";
import {
  CUSTOMER_PHONE_KEY,
  CUSTOMER_TOKEN_KEY,
  getOtpSettings,
  requestCustomerOtp,
  verifyCustomerOtp,
} from "../../lib/app-api";
import { usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";

/** One sign-in for all customer features. A verified mobile is reused across
 *  reviews, menus, queues and rewards, so QR deep links never ask twice. */
export function CustomerLoginPage() {
  usePageMeta({
    title: "Customer sign in | Silveri Connect",
    description: "Sign in once with your mobile number to use the business features you have access to.",
    path: "/user/login",
    noindex: true,
  });

  const params = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
  const businessId = params.get("business") || "";
  const requestedName = params.get("name") || "";
  const rawNext = params.get("next") || "";
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "";

  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [byEmail, setByEmail] = useState(false);
  const [name, setName] = useState(requestedName);
  useEffect(() => {
    getOtpSettings()
      .then((settings) => setByEmail(settings.email))
      .catch(() => undefined);
  }, []);
  const [code, setCode] = useState("");
  const [stage, setStage] = useState<"phone" | "code">("phone");
  const [devCode, setDevCode] = useState("");
  const [mode, setMode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const signIn = (token: string, customerId: string) => {
    try {
      localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
      localStorage.setItem(CUSTOMER_PHONE_KEY, phone.replace(/[^\d]/g, ""));
    } catch {
      /* ignore */
    }
    const target = next || `/customer/${encodeURIComponent(customerId)}`;
    window.location.assign(target);
  };

  const sendCode = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await requestCustomerOtp({ phone, email: byEmail ? email.trim() : undefined, businessId, name: name.trim() || undefined });
      setMode(result.mode);
      if (!result.required) {
        setNotice("Code verification is not enabled for this business. Please ask the staff for help.");
        return;
      }
      setDevCode(result.devCode || "");
      setStage("code");
      setNotice(
        result.channel === "dev"
          ? "Test mode: use the code shown below."
          : `Code sent by ${result.channel === "email" ? "email. Check your spam folder too" : result.channel === "whatsapp" ? "WhatsApp" : "SMS"}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send a code.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError("Enter the 6-digit code we sent you.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await verifyCustomerOtp({
        phone,
        email: byEmail ? email.trim() : undefined,
        code,
        name: name.trim() || undefined,
        businessId: businessId || undefined,
      });
      signIn(result.token, result.customerId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify this code.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Customer sign in">
      <div className="mx-auto mt-8 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            {stage === "phone" ? (
              <Smartphone className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            )}
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-white">
            {stage === "phone" ? "Sign in once" : "Enter your code"}
          </h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            {stage === "phone"
              ? "Your mobile number is your account. One sign-in works across every feature the business enabled."
              : `We sent a 6-digit code to ${byEmail ? email.trim() : phone}. It expires in 5 minutes.`}
          </p>

          {stage === "phone" ? (
            <form onSubmit={sendCode} className="mt-5 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Mobile number
                </span>
                <input
                  required
                  inputMode="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                  placeholder="10-digit mobile number"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              {byEmail ? (
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">Email</span>
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    placeholder="you@example.com"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>
              ) : null}
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Name <span className="normal-case tracking-normal text-silver-600">(optional)</span>
                </span>
                <input
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  placeholder="Your name"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              <button
                type="submit"
                disabled={busy || phone.trim().length < 10}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {busy ? "Sending code..." : "Send verification code"}
              </button>
            </form>
          ) : (
            <form onSubmit={verify} className="mt-5 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  6-digit code
                </span>
                <input
                  required
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={code}
                  onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                  autoComplete="one-time-code"
                  placeholder="000000"
                  className="mt-1.5 min-h-[46px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-center text-lg font-semibold tracking-[0.35em] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>
              {devCode ? (
                <p role="status" className="rounded-lg border border-amber-400/30 bg-amber-400/[0.08] px-3 py-2 text-[11.5px] text-amber-100">
                  Test code: <span className="font-mono text-base font-bold tracking-widest">{devCode}</span>
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy || !/^\d{6}$/.test(code)}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {busy ? "Verifying..." : "Verify and continue"}
              </button>
              <button
                type="button"
                onClick={() => { setStage("phone"); setCode(""); setDevCode(""); setError(""); setNotice(""); }}
                className="w-full text-center text-[11px] text-silver-500 transition hover:text-white"
              >
                Use a different number
              </button>
            </form>
          )}

          {notice ? (
            <p role="status" className="mt-3 rounded-lg border border-sky-400/25 bg-sky-400/10 px-3 py-2 text-[11.5px] text-sky-200">{notice}</p>
          ) : null}
          {error ? (
            <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">{error}</p>
          ) : null}
        </div>
        {mode && mode !== "dev" ? (
          <p className="mt-3 text-center text-[10.5px] text-silver-600">Code delivery: {mode}</p>
        ) : null}
      </div>
    </ProductShell>
  );
}
