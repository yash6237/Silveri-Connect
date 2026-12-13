import { useMemo, useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCopy,
  KeyRound,
  Loader2,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { forgotPassword, resetPassword, type MailDraft } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

const inputClass =
  "min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [mail, setMail] = useState<MailDraft | null>(null);
  const [copied, setCopied] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await forgotPassword(email.trim());
      setSent(true);
      setMail(result.mail);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the reset link.");
    } finally {
      setBusy(false);
    }
  };

  const copyMail = async () => {
    if (!mail) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${mail.subject}\n\n${mail.body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      /* clipboard blocked — the text stays visible */
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Forgot password">
      <div className="mx-auto mt-10 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-white">Forgot your password?</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            Enter the owner email. We create a one-time reset link that stays valid for 15 minutes.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Email
              </span>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  className={`${inputClass} pl-9`}
                  placeholder="owner@business.com"
                />
              </div>
            </label>

            {error ? (
              <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                {error}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy || !email.trim()}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Preparing link…" : "Send reset link"}
            </button>
          </form>

          {sent ? (
            <div className="mt-4 space-y-2">
              <p
                role="status"
                className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11.5px] leading-relaxed text-emerald-200"
              >
                {mail
                  ? "Reset link ready. Open it below."
                  : "If that email belongs to an owner account, a reset link was created."}
              </p>
              {mail ? (
                <div className="rounded-xl border border-white/10 bg-ink-950/60 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                      Reset draft
                    </p>
                    <button
                      type="button"
                      onClick={() => void copyMail()}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10.5px] font-semibold text-silver-300 transition hover:text-white"
                    >
                      <ClipboardCopy className="h-3 w-3" aria-hidden="true" /> {copied ? "Copied" : "Copy"}
                    </button>
                  </div>
                  {mail.link ? (
                    <a
                      href={mail.link}
                      className="mt-1.5 inline-flex items-center gap-1 break-all text-[11.5px] font-semibold text-amber-300 hover:text-amber-200"
                    >
                      Open reset link <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
                    </a>
                  ) : null}
                  <pre className="mt-1 max-h-32 overflow-auto whitespace-pre-wrap text-[10.5px] leading-relaxed text-silver-400">
                    {mail.body}
                  </pre>
                </div>
              ) : null}
            </div>
          ) : null}

          <p className="mt-4 border-t border-white/5 pt-3 text-center text-[11px] text-silver-500">
            <a href="/owner/login" className="font-semibold text-amber-300 hover:text-amber-200">
              Back to sign in
            </a>
          </p>
        </div>
      </div>
    </ProductShell>
  );
}

export function ResetPasswordPage() {
  const token = useMemo(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("token")?.trim() ?? "";
  }, []);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");
    if (password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset the password.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Reset password">
      <div className="mx-auto mt-10 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-white">Set a new password</h1>

          {done ? (
            <div className="mt-4 space-y-3">
              <p
                role="status"
                className="flex items-start gap-2 rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11.5px] leading-relaxed text-emerald-200"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                Password changed. Sign in with the new password.
              </p>
              <a
                href="/owner/login"
                className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Go to sign in <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          ) : !token ? (
            <p role="alert" className="mt-4 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
              This reset link is missing its token. Ask for a fresh link.
            </p>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-3">
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  New password
                </span>
                <input
                  required
                  type="password"
                  minLength={6}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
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
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  autoComplete="new-password"
                  className={`mt-1.5 ${inputClass}`}
                  placeholder="Type it again"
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
                {busy ? "Saving…" : "Save new password"}
              </button>
            </form>
          )}

          <p className="mt-4 flex items-start gap-1.5 border-t border-white/5 pt-3 text-[10.5px] leading-relaxed text-silver-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            Links work once and expire after 15 minutes.
          </p>
        </div>
      </div>
    </ProductShell>
  );
}
