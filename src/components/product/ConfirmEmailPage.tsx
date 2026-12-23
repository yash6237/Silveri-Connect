import { useState } from "react";
import { CheckCircle2, Loader2, Mail } from "lucide-react";
import { confirmSignupEmail, resendSignupEmail } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

/** Opened from the signup email. The button (not the page load) uses the link,
 *  because mail scanners open every link and would burn a one-time token. */
export function ConfirmEmailPage() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get("token") || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState<"" | "approved" | "waiting">("");

  const confirm = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await confirmSignupEmail(token);
      setDone(result.approved ? "approved" : "waiting");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm this email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Confirm email">
      <div className="mx-auto w-full max-w-sm rounded-3xl border border-white/10 bg-ink-900/80 p-6">
        <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
          {done ? <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> : <Mail className="h-5 w-5" aria-hidden="true" />}
        </span>
        <h1 className="mt-4 text-xl font-semibold text-white">{done ? "Email confirmed" : "Confirm your email"}</h1>
        <p className="mt-1 text-[12.5px] leading-relaxed text-silver-400" role={done ? "status" : undefined}>
          {done === "approved"
            ? "Your account is approved. You can sign in now."
            : done === "waiting"
              ? "Thank you. You can sign in once our team approves your account."
              : "Press the button to confirm this email for your Silveri Connect account."}
        </p>
        {error ? (
          <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
            {error}
          </p>
        ) : null}
        {done ? (
          <a
            href="/login"
            className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-amber-500 text-[13px] font-bold text-ink-950 hover:bg-amber-400"
          >
            Go to sign in
          </a>
        ) : (
          <button
            type="button"
            onClick={() => void confirm()}
            disabled={busy || !token}
            className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-[13px] font-bold text-ink-950 hover:bg-amber-400 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            Confirm email
          </button>
        )}
        {error || !token ? <ResendEmail /> : null}
      </div>
    </ProductShell>
  );
}

export function ResendEmail({ email: known = "" }: { email?: string }) {
  const [email, setEmail] = useState(known);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const resend = async () => {
    setBusy(true);
    try {
      setNote((await resendSignupEmail(email.trim())).message);
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Could not send the email.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 space-y-2">
      {!known ? (
        <input
          type="email"
          aria-label="Your email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          placeholder="owner@business.com"
          className="min-h-[42px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
        />
      ) : null}
      <button
        type="button"
        onClick={() => void resend()}
        disabled={busy || !email.trim()}
        className="min-h-[38px] rounded-xl border border-white/15 px-4 text-[12px] font-semibold text-silver-200 hover:text-white disabled:opacity-50"
      >
        Resend email
      </button>
      {note ? (
        <p role="status" className="text-[11.5px] text-silver-400">
          {note}
        </p>
      ) : null}
    </div>
  );
}
