import { useEffect, useState } from "react";
import {
  ArrowRight,
  Building2,
  Check,
  Loader2,
  Lock,
  KeyRound,
  LogIn,
  Mail,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import {
  CUSTOMER_PHONE_KEY,
  CUSTOMER_TOKEN_KEY,
  createTestCustomerSession,
  getAdminTestLogins,
  lookupLoginRole,
  pinLogin,
  requestRenewal,
  restorePreviewOwner,
  unifiedLogin,
  type AdminTestLogin,
  type RolePreview,
} from "../../lib/app-api";
import { ResendEmail } from "./ConfirmEmailPage";
import { ProductShell } from "./ProductShell";

const ADMIN_TOKEN_KEY = "silveri_admin_token";
const SESSION_KEY = "silveri_owner_session";

function isExpiredMessage(message: string) {
  return message.toLowerCase().includes("plan has expired");
}

/** One form for every role. The email decides where the session lands. */
export function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [renewBusy, setRenewBusy] = useState(false);
  const [renewNotice, setRenewNotice] = useState("");
  const [rolePreview, setRolePreview] = useState<RolePreview | "">("");
  const [mode, setMode] = useState<"password" | "code">("password");
  const [codeId, setCodeId] = useState("");
  const [codePin, setCodePin] = useState("");
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [testLogins, setTestLogins] = useState<AdminTestLogin[] | null>(null);
  const [testCustomerPhone, setTestCustomerPhone] = useState("");
  const [testBusy, setTestBusy] = useState("");
  const [testError, setTestError] = useState("");

  const expired = isExpiredMessage(error);
  const emailLooksComplete = email.includes("@") && /\.[a-z]{2,}$/i.test(email.trim());

  const readAdminToken = () => {
    try {
      return localStorage.getItem(ADMIN_TOKEN_KEY) || "";
    } catch {
      return "";
    }
  };

  // Test logins are admin-only: no admin session means the panel never loads
  // and the credentials never reach a visitor's browser.
  useEffect(() => {
    const adminToken = readAdminToken();
    if (!adminToken) return;
    let cancelled = false;
    void getAdminTestLogins(adminToken)
      .then((data) => {
        if (cancelled) return;
        setTestLogins(data.accounts);
        setTestCustomerPhone(data.customerPhone || "");
      })
      .catch(() => {
        /* expired or missing admin session: keep the panel hidden */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const openTestClient = async (row: AdminTestLogin) => {
    setTestBusy(`client:${row.id}`);
    setTestError("");
    try {
      const data = await unifiedLogin(row.email, row.password);
      if (data.role !== "owner") throw new Error("This test login is not an owner account.");
      try {
        sessionStorage.setItem(SESSION_KEY, data.token);
        localStorage.setItem(SESSION_KEY, data.token);
      } catch {
        /* ignore */
      }
      window.location.assign(`/owner/${encodeURIComponent(data.token)}`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not open the client console.");
      setTestBusy("");
    }
  };

  const restoreTestLogin = async (row: AdminTestLogin) => {
    const adminToken = readAdminToken();
    if (!adminToken) {
      setTestError("Admin session ended. Sign in again to restore preview logins.");
      return;
    }
    setTestBusy(`restore:${row.id}`);
    setTestError("");
    try {
      await restorePreviewOwner(adminToken, row.id);
      const data = await getAdminTestLogins(adminToken);
      setTestLogins(data.accounts);
      setTestCustomerPhone(data.customerPhone || "");
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not restore the preview login.");
    } finally {
      setTestBusy("");
    }
  };

  const openTestCustomer = async (row: AdminTestLogin) => {
    const adminToken = readAdminToken();
    if (!adminToken) {
      setTestError("Admin session ended. Sign in again to use test logins.");
      return;
    }
    setTestBusy(`customer:${row.id}`);
    setTestError("");
    try {
      const data = await createTestCustomerSession(adminToken, row.id);
      try {
        localStorage.setItem(CUSTOMER_TOKEN_KEY, data.token);
        localStorage.setItem(CUSTOMER_PHONE_KEY, data.phone);
      } catch {
        /* ignore */
      }
      window.location.assign(`/u/${encodeURIComponent(data.businessId)}`);
    } catch (err) {
      setTestError(err instanceof Error ? err.message : "Could not open the customer view.");
      setTestBusy("");
    }
  };

  useEffect(() => {
    const value = email.trim();
    if (!value || !value.includes("@")) {
      setRolePreview("");
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      void lookupLoginRole(value).then((role) => {
        if (!cancelled) setRolePreview(role);
      });
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [email]);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setRenewNotice("");
    try {
      const data = await unifiedLogin(email.trim(), password);
      if (data.role === "super_admin" || data.role === "admin") {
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

  const submitAccessCode = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!/^\d{4}$/.test(codePin)) {
      setCodeError("Enter the 4-digit assistant code.");
      return;
    }
    setCodeBusy(true);
    setCodeError("");
    try {
      const data = await pinLogin(codeId.trim(), codePin);
      try {
        sessionStorage.setItem(SESSION_KEY, data.token);
        localStorage.setItem(SESSION_KEY, data.token);
      } catch {
        /* ignore */
      }
      window.location.assign(`/owner/${encodeURIComponent(data.token)}`);
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : "Could not sign in with this code.");
    } finally {
      setCodeBusy(false);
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
    <ProductShell maxWidth={testLogins ? "max-w-2xl" : "max-w-md"} label="Sign in">
      <div className="mx-auto mt-8 w-full max-w-sm">
        <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-6 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-7">
          <span className="grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
            <Building2 className="h-5 w-5" aria-hidden="true" />
          </span>
          <h1 className="mt-4 font-display text-2xl font-semibold text-white">Sign in to Silveri</h1>
          <p className="mt-1 text-[12.5px] leading-relaxed text-silver-500">
            {mode === "password"
              ? "Your email detects your account automatically — owner, admin or super admin."
              : "Staff and kiosk devices can sign in with the 4-digit code issued by your admin."}
          </p>

          <div className="mt-4 grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-ink-950/60 p-1" role="tablist" aria-label="Sign-in method">
            <button
              type="button"
              role="tab"
              aria-selected={mode === "password"}
              onClick={() => { setMode("password"); setCodeError(""); }}
              className={`min-h-[36px] rounded-lg text-[11.5px] font-semibold transition ${
                mode === "password" ? "bg-white/10 text-white" : "text-silver-500 hover:text-white"
              }`}
            >
              Email & password
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "code"}
              onClick={() => { setMode("code"); setError(""); }}
              className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg text-[11.5px] font-semibold transition ${
                mode === "code" ? "bg-white/10 text-white" : "text-silver-500 hover:text-white"
              }`}
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> 4-digit code
            </button>
          </div>

          {mode === "password" ? (
          <form onSubmit={submit} className="mt-5 space-y-3">
            <label className="block">
              <span className="flex items-center justify-between gap-2">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                  Email
                </span>
                {rolePreview && (rolePreview !== "invalid" || emailLooksComplete) ? (
                  <span
                    role="status"
                    className={`inline-flex items-center gap-1.5 rounded-full py-0.5 pl-2 pr-2.5 text-[11px] font-medium ring-1 ring-inset transition-colors ${
                      rolePreview === "super_admin"
                        ? "bg-amber-400/[0.08] text-amber-200 ring-amber-300/25"
                        : rolePreview === "admin"
                          ? "bg-sky-400/[0.08] text-sky-200 ring-sky-300/25"
                          : rolePreview === "owner"
                            ? "bg-emerald-400/[0.08] text-emerald-200 ring-emerald-300/25"
                            : "bg-white/[0.03] text-silver-400 ring-white/10"
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`h-1.5 w-1.5 rounded-full ${
                        rolePreview === "super_admin"
                          ? "bg-amber-300 shadow-[0_0_6px_rgba(252,211,77,0.9)]"
                          : rolePreview === "admin"
                            ? "bg-sky-300 shadow-[0_0_6px_rgba(125,211,252,0.9)]"
                            : rolePreview === "owner"
                              ? "bg-emerald-300 shadow-[0_0_6px_rgba(110,231,183,0.9)]"
                              : "bg-silver-500"
                      }`}
                    />
                    {rolePreview === "super_admin"
                      ? "super admin"
                      : rolePreview === "admin"
                        ? "admin"
                        : rolePreview === "owner"
                          ? "owner"
                          : "invalid"}
                  </span>
                ) : null}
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
                  placeholder="you@business.com"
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
                {error.toLowerCase().includes("confirm your email") ? <ResendEmail email={email.trim()} /> : null}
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
              disabled={busy || !email || !password}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {busy ? "Signing in..." : "Sign in"}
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
          ) : (
          <form onSubmit={submitAccessCode} className="mt-5 space-y-3">
            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                Assistant code ID
              </span>
              <div className="relative mt-1.5">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                <input
                  required
                  value={codeId}
                  onChange={(event) => setCodeId(event.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  placeholder="Code ID from your admin"
                />
              </div>
            </label>

            <label className="block">
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                4-digit code
              </span>
              <input
                required
                inputMode="numeric"
                pattern="[0-9]{4}"
                maxLength={4}
                value={codePin}
                onChange={(event) => setCodePin(event.target.value.replace(/\D/g, "").slice(0, 4))}
                autoComplete="one-time-code"
                className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-center text-lg font-semibold tracking-[0.5em] text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                placeholder="0000"
              />
            </label>

            {codeError ? (
              <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                {codeError}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={codeBusy || !codeId.trim() || !/^\d{4}$/.test(codePin)}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[13px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {codeBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              {codeBusy ? "Signing in..." : "Open my console"}
            </button>

            <p className="text-[10.5px] leading-relaxed text-silver-600">
              A code only opens the products your business bought. Ask your admin for the code ID and 4-digit value.
            </p>
          </form>
          )}

          <p className="mt-4 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-silver-600">
            <ShieldCheck className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
            {mode === "password"
              ? "New owner accounts need admin approval before the first sign-in."
              : "Codes expire or rotate when your admin changes them. Never share a code outside your team."}
          </p>
        </div>
      </div>

      {testLogins ? (
        <section
          aria-label="Admin test logins"
          className="mx-auto mt-6 w-full max-w-2xl rounded-3xl border border-white/10 bg-ink-900/80 p-5 backdrop-blur-xl sm:p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300/80">
                Admin only
              </p>
              <h2 className="mt-1 font-display text-lg font-semibold text-white">Test logins</h2>
              <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
                One client console and one customer view for each of the ten plans. This panel
                only appears when a signed-in admin opens this page, so visitors never see these
                accounts.
              </p>
            </div>
            <a href="/admin" className="text-[11px] text-silver-500 transition hover:text-white">
              Back to admin
            </a>
          </div>

          {testError ? (
            <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
              {testError}
            </p>
          ) : null}

          <ul className="mt-4 grid gap-2">
            {testLogins.map((row) => (
              <li key={row.id} className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[12.5px] font-semibold text-white">{row.label}</p>
                    <p className="mt-0.5 break-all font-mono text-[10.5px] text-silver-400">
                      {row.email} · {row.password}
                    </p>
                    <p className="break-all font-mono text-[10.5px] text-silver-600">
                      4-digit code {row.pin}
                      {row.pinId ? ` · ID ${row.pinId}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void openTestClient(row)}
                      disabled={!row.seeded || Boolean(testBusy)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testBusy === `client:${row.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : null}
                      Client console
                    </button>
                    <button
                      type="button"
                      onClick={() => void openTestCustomer(row)}
                      disabled={!row.seeded || Boolean(testBusy)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/10 px-3 text-[11px] font-semibold text-emerald-200 transition hover:border-emerald-400/50 hover:text-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testBusy === `customer:${row.id}` ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      ) : null}
                      Customer view
                    </button>
                  </div>
                </div>
                {!row.seeded ? (
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <p className="text-[10.5px] text-amber-200/80">
                      {row.businessId
                        ? "This test account is missing an active preview PIN for its plan."
                        : "This test login was changed or is not seeded on this server."}
                    </p>
                    <button
                      type="button"
                      onClick={() => void restoreTestLogin(row)}
                      disabled={Boolean(testBusy)}
                      className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:border-amber-400/60 hover:text-amber-100 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {testBusy === `restore:${row.id}` ? (
                        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <RotateCcw className="h-3 w-3" aria-hidden="true" />
                      )}
                      Restore preview login
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>

          <p className="mt-3 text-[10.5px] leading-relaxed text-silver-600">
            Client console uses the real owner email login for that plan. Customer view signs in
            as the preview guest{testCustomerPhone ? ` (${testCustomerPhone})` : ""} and opens the
            customer home of the same business. Real customer sign-in with mobile OTP is at{" "}
            <a href="/user/login" className="text-amber-300 transition hover:text-amber-200">
              /user/login
            </a>
            .
          </p>
        </section>
      ) : null}
    </ProductShell>
  );
}
