import { useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  KeyRound,
  Loader2,
  Lock,
  LogIn,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { adminLogin, requestRenewal, unifiedLogin } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

const ADMIN_TOKEN_KEY = "silveri_admin_token";
const SESSION_KEY = "silveri_owner_session";

type Role = "admin" | "owner";

function isExpiredMessage(message: string) {
  return message.toLowerCase().includes("plan has expired");
}

export function LoginPage({ defaultRole = "owner" }: { defaultRole?: Role } = {}) {
  const [role, setRole] = useState<Role>(defaultRole);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [renewBusy, setRenewBusy] = useState(false);
  const [renewNotice, setRenewNotice] = useState("");

  const expired = isExpiredMessage(error);

  const switchRole = (next: Role) => {
    setRole(next);
    setError("");
    setRenewNotice("");
  };

  const submitOwner = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setRenewNotice("");
    try {
      const data = await unifiedLogin(email.trim(), password);
      if (data.role === "admin") {
        try {
          localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
        } catch {
          /* ignore */
        }
        window.location.assign("/admin");
        return;
      }
      try {
        sessionStorage.setItem(SESSION_KEY, data.token);
        localStorage.setItem(SESSION_KEY, data.token);
      } catch {
        /* ignore */
      }
      window.location.assign(`/owner/${encodeURIComponent(data.token)}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not sign in.";
      setError(
        message.toLowerCase().includes("wrong email")
          ? `${message} If the business was just added, wait about 10 seconds and try again.`
          : message
      );
    } finally {
      setBusy(false);
    }
  };

  const submitAdmin = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await adminLogin(password);
      try {
        localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      } catch {
        /* ignore */
      }
      window.location.assign("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setBusy(false);
    }
  };

  const askForRenewal = async () => {
    setRenewBusy(true);
    setRenewNotice("");
    try {
      await requestRenewal({ email: email.trim(), password });
      setRenewNotice(
        "Renewal request sent. Our team will activate your plan shortly — try signing in again after that."
      );
    } catch (err) {
      setRenewNotice(err instanceof Error ? err.message : "Could not send the request.");
    } finally {
      setRenewBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Sign in">
      <div className="mx-auto mt-8 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-white">Sign in to Silveri</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            Select your account type, then sign in with your credentials.
          </p>

          <label className="mt-5 block">
            <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
              Sign in as
            </span>
            <div className="relative mt-1.5">
              {role === "admin" ? (
                <ShieldCheck className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-amber-400" aria-hidden="true" />
              ) : (
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-emerald-400" aria-hidden="true" />
              )}
              <select
                value={role}
                onChange={(event) => switchRole(event.target.value as Role)}
                aria-label="Select account type"
                className="min-h-[44px] w-full appearance-none rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-9 text-sm font-medium text-white focus:border-amber-500/50 focus:outline-none"
              >
                <option value="owner">Owner</option>
                <option value="admin">Admin</option>
              </select>
              <ArrowRight className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 rotate-90 text-silver-500" aria-hidden="true" />
            </div>
          </label>

          {role === "admin" ? (
            <form onSubmit={submitAdmin} className="mt-4 space-y-3">
              <p className="text-[11.5px] leading-relaxed text-silver-500">
                Super admin access for managing businesses, plans, QR codes and analytics.
              </p>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Admin password
                </span>
                <div className="relative mt-1.5">
                  <LogIn className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                    placeholder="Enter admin password"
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
                disabled={busy || password.length < 1}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {busy ? "Signing in..." : "Sign in as admin"}
              </button>
            </form>
          ) : (
            <form onSubmit={submitOwner} className="mt-4 space-y-3">
              <p className="text-[11.5px] leading-relaxed text-silver-500">
                Sign in with your business email and password. Your access link still works too.
              </p>
              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Email
                </span>
                <div className="relative mt-1.5">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                    placeholder="owner@business.com"
                  />
                </div>
              </label>

              <label className="block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Password
                </span>
                <div className="relative mt-1.5">
                  <LogIn className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    className="min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                    placeholder="Enter your password"
                  />
                </div>
              </label>

              {error ? (
                <div className="space-y-2">
                  <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                    {error}
                  </p>
                  {expired ? (
                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/[0.08] px-3 py-2.5">
                      <p className="text-[11.5px] leading-relaxed text-amber-100">
                        Your plan has ended. Send a renewal request and the team will unlock your
                        console as soon as the plan is activated.
                      </p>
                      <button
                        type="button"
                        onClick={() => void askForRenewal()}
                        disabled={renewBusy || !email.trim() || !password}
                        className="mt-2 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
                      >
                        {renewBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        Subscribe now and unlock
                      </button>
                    </div>
                  ) : null}
                  {renewNotice ? (
                    <p
                      role="status"
                      className="rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200"
                    >
                      {renewNotice}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <button
                type="submit"
                disabled={busy || !password}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {busy ? "Signing in..." : "Sign in as owner"}
              </button>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/5 pt-3 text-[11px]">
                <a
                  href="/signup"
                  className="inline-flex items-center gap-1 font-semibold text-amber-300 transition hover:text-amber-200"
                >
                  Create an account <ArrowRight className="h-3 w-3" aria-hidden="true" />
                </a>
                <a
                  href="/owner/forgot"
                  className="inline-flex items-center gap-1 text-silver-500 transition hover:text-silver-300"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" /> Forgot password?
                </a>
              </div>
            </form>
          )}

          <p className="mt-4 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-silver-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            {role === "owner"
              ? "New owner accounts need admin approval before the first sign-in."
              : "Admin access is for the Silveri team only."}
          </p>
        </div>
      </div>
    </ProductShell>
  );
}
