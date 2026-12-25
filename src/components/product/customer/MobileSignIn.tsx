import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { readLocal, writeLocal } from "./session";

type OtpResult = { required: boolean; channel?: string; devCode?: string };

const FIELD =
  "mt-1.5 min-h-[46px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-[15px] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none disabled:opacity-60";
const PRIMARY =
  "inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50";

const EMAIL_KEY = "silveri_customer_email";

/**
 * Mobile number (and email, when the OTP goes by email) → "Generate OTP" → OTP → "Submit". The server checks the OTP;
 * nothing opens until `onSubmit` resolves.
 */
export function MobileSignIn({
  title,
  hint,
  otpRequired,
  otpEmail = false,
  initialPhone = "",
  disabled = false,
  onRequestOtp,
  onSubmit,
}: {
  title: string;
  hint: string;
  otpRequired: boolean;
  /** The OTP goes to an email, so the form asks for one. */
  otpEmail?: boolean;
  initialPhone?: string;
  disabled?: boolean;
  onRequestOtp: (phone: string, email: string) => Promise<OtpResult>;
  onSubmit: (input: { phone: string; email: string; code: string; name: string }) => Promise<void>;
}) {
  const [phone, setPhone] = useState(initialPhone);
  const [email, setEmail] = useState(() => (otpEmail ? readLocal(EMAIL_KEY) : ""));
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [sent, setSent] = useState<OtpResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const digits = phone.replace(/\D/g, "");

  const run = async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const requestOtp = () =>
    run(async () => {
      const result = await onRequestOtp(digits, email.trim());
      if (!result.required) {
        await onSubmit({ phone: digits, email: email.trim(), code: "", name: name.trim() });
        return;
      }
      setCode("");
      setSent(result);
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (digits.length < 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    if (otpEmail && !/^\S+@\S+\.\S{2,}$/.test(email.trim())) {
      setError("Please enter a valid email address.");
      return;
    }
    if (otpRequired && !sent) {
      void requestOtp();
      return;
    }
    if (otpRequired && code.length < 4) {
      setError(`Enter the OTP we sent to your ${otpEmail ? "email" : "mobile"}.`);
      return;
    }
    void run(async () => {
      await onSubmit({ phone: digits, email: email.trim(), code, name: name.trim() });
      if (otpEmail) writeLocal(EMAIL_KEY, email.trim());
    });
  };

  return (
    <form onSubmit={submit} noValidate className="rounded-3xl border border-white/10 bg-ink-900/80 p-5">
      <h2 className="font-display text-[17px] font-semibold text-white">{title}</h2>
      <p className="mt-1 text-[12px] leading-relaxed text-silver-400">{hint}</p>

      <label className="mt-4 block text-[12px] font-semibold text-silver-300">
        Mobile number
        <input
          type="tel"
          inputMode="numeric"
          autoComplete="tel"
          maxLength={18}
          value={phone}
          disabled={Boolean(sent) || busy}
          onChange={(event) => setPhone(event.target.value)}
          placeholder="10-digit mobile number"
          className={FIELD}
        />
      </label>

      {otpEmail ? (
        <label className="mt-3 block text-[12px] font-semibold text-silver-300">
          Email <span className="font-normal text-silver-500">(your OTP comes here)</span>
          <input
            type="email"
            autoComplete="email"
            maxLength={160}
            value={email}
            disabled={Boolean(sent) || busy}
            onChange={(event) => setEmail(event.target.value)}
            placeholder="you@example.com"
            className={FIELD}
          />
        </label>
      ) : null}

      {sent ? (
        <label className="mt-3 block text-[12px] font-semibold text-silver-300">
          OTP
          <input
            autoFocus
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={code}
            onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
            placeholder="6-digit OTP"
            className={`${FIELD} tracking-[0.25em] placeholder:tracking-normal`}
          />
        </label>
      ) : (
        <label className="mt-3 block text-[12px] font-semibold text-silver-300">
          Your name <span className="font-normal text-silver-500">(optional)</span>
          <input
            autoComplete="name"
            maxLength={60}
            value={name}
            disabled={busy}
            onChange={(event) => setName(event.target.value)}
            className={FIELD}
          />
        </label>
      )}

      {sent && otpEmail && !sent.devCode ? (
        <p className="mt-2 text-[12px] text-silver-400">Check your inbox and spam folder. The OTP works for 5 minutes.</p>
      ) : null}
      {sent?.devCode ? <p className="mt-2 text-[12px] text-emerald-300">Local test OTP: {sent.devCode}</p> : null}
      {error ? (
        <p role="alert" className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
          {error}
        </p>
      ) : null}

      <button type="submit" disabled={busy || disabled} className={`mt-4 ${PRIMARY}`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
        {otpRequired && !sent ? "Generate OTP" : "Submit"}
      </button>

      {sent ? (
        <div className="mt-2 flex justify-between text-[12px] font-semibold">
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setSent(null);
              setError("");
            }}
            className="min-h-[36px] text-silver-400 hover:text-white"
          >
            {otpEmail ? "Change details" : "Change number"}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void requestOtp()}
            className="min-h-[36px] text-amber-300 hover:text-amber-200 disabled:opacity-50"
          >
            Send OTP again
          </button>
        </div>
      ) : null}
    </form>
  );
}
