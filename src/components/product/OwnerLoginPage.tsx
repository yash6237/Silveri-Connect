import { useState } from "react";
import { KeyRound, Loader2, LogIn, Mail } from "lucide-react";
import { ownerLogin } from "../../lib/app-api";
import { ProductShell } from "./ProductShell";

const SESSION_KEY = "silveri_owner_session";

export function OwnerLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const data = await ownerLogin(email.trim(), password);
      try {
        sessionStorage.setItem(SESSION_KEY, data.token);
        localStorage.setItem(SESSION_KEY, data.token);
      } catch {
        /* ignore */
      }
      window.location.assign(`/owner/${encodeURIComponent(data.token)}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not sign in.";
      // A freshly added business can take a few seconds to reach every storage
      // node, so a first login may look like a wrong password. Say so plainly.
      setError(
        message.toLowerCase().includes("wrong email")
          ? `${message} If the business was just added, wait about 10 seconds and try again.`
          : message
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProductShell maxWidth="max-w-md" label="Login">
      <div className="mx-auto mt-10 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <KeyRound className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-xl font-semibold text-white">Business owner login</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            Sign in to manage your reviews, menu and queue. Your access link still works too.
          </p>

          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Email
              </span>
              <div className="relative mt-1.5">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                <input
                  type="email"
                  required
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
                  placeholder="••••••••"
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
              disabled={busy || !email.trim() || !password}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-4 text-center text-[10.5px] leading-relaxed text-silver-600">
            No password? Use the owner access link shared by your account manager.
          </p>
        </div>
      </div>
    </ProductShell>
  );
}
