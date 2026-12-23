import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Check,
  Clock,
  Gift,
  Loader2,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Wallet,
  X,
} from "lucide-react";
import {
  CUSTOMER_PHONE_KEY,
  CUSTOMER_TOKEN_KEY,
  claimReward,
  getPublicReward,
  getRewardWallet,
  requestRewardOtp,
  verifyRewardOtp,
  type RewardClaim,
  type RewardInfo,
  type RewardWallet,
} from "../../lib/app-api";
import { ProductShell } from "./ProductShell";
import { BusinessLogo } from "./BusinessLogo";

const REWARD_BUSINESS_KEY = "silveri_reward_business";
const REWARD_VERIFY_KEY = "silveri_reward_verify";

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeLocal(key: string, value: string) {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function newId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function statusLabel(status: string): string {
  return (
    {
      pending_approval: "Awaiting approval",
      approved: "Approved",
      rejected: "Not approved",
    } as Record<string, string>
  )[status] || status;
}

function statusTone(status: string): string {
  if (status === "approved") return "text-emerald-300";
  if (status === "rejected") return "text-rose-300";
  return "text-amber-300";
}

function ClaimRow({ claim }: { claim: RewardClaim }) {
  return (
    <li className="flex items-start justify-between gap-3 rounded-xl border border-white/[0.07] bg-white/[0.03] px-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[11.5px] font-medium text-white">
          {claim.source === "qr" ? "QR reward" : "Take a Reward"}
          <span className="ml-2 text-silver-500">{claim.mobileMasked}</span>
        </p>
        <p className="mt-0.5 text-[10px] text-silver-500">
          {claim.points} points · {claim.requestedAt ? new Date(claim.requestedAt).toLocaleString() : "—"}
        </p>
        {claim.decisionReason ? (
          <p className="mt-1 text-[10px] text-rose-200/80">Reason: {claim.decisionReason}</p>
        ) : null}
      </div>
      <span className={clsx("shrink-0 text-[10px] font-semibold uppercase tracking-wide", statusTone(claim.status))}>
        {statusLabel(claim.status)}
      </span>
    </li>
  );
}

function WalletCard({
  wallet,
  busy,
  onRefresh,
}: {
  wallet: RewardWallet;
  busy: boolean;
  onRefresh: () => void;
}) {
  return (
    <section className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.05] p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 text-emerald-300" aria-hidden="true" />
          <h2 className="text-[13px] font-semibold text-white">My wallet</h2>
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={busy}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10px] font-semibold text-silver-300 hover:text-amber-300 disabled:opacity-50"
        >
          <RefreshCw className={clsx("h-3 w-3", busy && "animate-spin")} aria-hidden="true" /> Refresh
        </button>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
          <p className="font-display text-2xl font-bold text-amber-300">{wallet.points}</p>
          <p className="text-[9px] uppercase tracking-wide text-silver-500">Points</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
          <p className="font-display text-2xl font-bold text-white">{wallet.pending}</p>
          <p className="text-[9px] uppercase tracking-wide text-silver-500">Pending</p>
        </div>
        <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
          <p className="font-display text-2xl font-bold text-white">{wallet.approved}</p>
          <p className="text-[9px] uppercase tracking-wide text-silver-500">Approved</p>
        </div>
      </div>
      {wallet.claims.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {wallet.claims.slice(0, 8).map((claim) => (
            <ClaimRow key={claim.id} claim={claim} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[11px] text-silver-500">No reward claims yet.</p>
      )}
      <a
        href="/reward/wallet"
        className="mt-3 inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-300 hover:text-amber-200"
      >
        Open full wallet <ArrowRight className="h-3 w-3" aria-hidden="true" />
      </a>
    </section>
  );
}

export function RewardPage({
  slug = "",
  qr = "",
  walletOnly = false,
}: {
  slug?: string;
  qr?: string;
  walletOnly?: boolean;
}) {
  const [info, setInfo] = useState<RewardInfo | null>(null);
  const [wallet, setWallet] = useState<RewardWallet | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [phone, setPhone] = useState(() => readLocal(CUSTOMER_PHONE_KEY));
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [token, setToken] = useState(() => readLocal(CUSTOMER_TOKEN_KEY));
  const [verifyId, setVerifyId] = useState(() => readLocal(REWARD_VERIFY_KEY));
  const [businessId, setBusinessId] = useState(() => readLocal(REWARD_BUSINESS_KEY));

  const refreshWallet = useCallback(async (id: string, customerToken: string) => {
    if (!id || !customerToken) return;
    try {
      setWallet(await getRewardWallet(id));
    } catch {
      setWallet(null);
    }
  }, []);

  useEffect(() => {
    let alive = true;
    async function load() {
      setBusy(true);
      setError("");
      try {
        if (walletOnly) {
          const id = readLocal(REWARD_BUSINESS_KEY);
          const customerToken = readLocal(CUSTOMER_TOKEN_KEY);
          if (!id || !customerToken) {
            if (alive) setError("Sign in with your mobile number to see your wallet.");
          } else {
            setBusinessId(id);
            setToken(customerToken);
            setVerifyId(readLocal(REWARD_VERIFY_KEY));
            setPhone(readLocal(CUSTOMER_PHONE_KEY));
            await refreshWallet(id, customerToken);
          }
        } else {
          const data = await getPublicReward(slug, qr);
          if (alive) {
            setInfo(data);
            const storedBusiness = readLocal(REWARD_BUSINESS_KEY);
            if (storedBusiness) setBusinessId(storedBusiness);
            if (qr && data.qr && "valid" in data.qr && data.qr.valid === false) {
              setNotice("This reward QR is not valid. You can still take the reward directly.");
            }
          }
          const storedToken = readLocal(CUSTOMER_TOKEN_KEY);
          const storedBusiness = readLocal(REWARD_BUSINESS_KEY);
          if (alive && storedToken && storedBusiness) await refreshWallet(storedBusiness, storedToken);
        }
      } catch (err) {
        if (alive) setError(err instanceof Error ? err.message : "Could not load the reward page.");
      } finally {
        if (alive) setBusy(false);
      }
    }
    void load();
    return () => {
      alive = false;
    };
  }, [slug, qr, walletOnly, refreshWallet]);

  const sendOtp = async () => {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await requestRewardOtp({ phone, businessId: businessId || undefined });
      if (!result.required) {
        setOtpSent(true);
        setNotice("Enter your mobile number to continue.");
        return;
      }
      setOtpSent(true);
      if (result.devCode) setDevCode(result.devCode);
      setNotice(
        result.channel === "dev" && result.devCode
          ? `Local test code: ${result.devCode}`
          : `We sent a code to ${phone}.`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    setBusy(true);
    setError("");
    try {
      const result = await verifyRewardOtp({
        phone,
        code,
        businessId: businessId || undefined,
        name: name || undefined,
      });
      writeLocal(CUSTOMER_TOKEN_KEY, result.token);
      writeLocal(CUSTOMER_PHONE_KEY, phone);
      writeLocal(REWARD_BUSINESS_KEY, result.businessId);
      writeLocal(REWARD_VERIFY_KEY, result.otpVerificationId);
      setToken(result.token);
      setBusinessId(result.businessId);
      setVerifyId(result.otpVerificationId);
      setOtpSent(false);
      setCode("");
      setNotice(`Signed in as ${result.mobileMasked}.`);
      await refreshWallet(result.businessId, result.token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not verify the code.");
    } finally {
      setBusy(false);
    }
  };

  const claim = async (source: "qr" | "take-reward") => {
    if (!token || !verifyId || !businessId) {
      setError("Verify your mobile number before claiming a reward.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await claimReward({
        businessId,
        qr: source === "qr" ? qr : undefined,
        source,
        idempotencyKey: newId(),
        otpVerificationId: verifyId,
      });
      setNotice(
        result.claim.status === "pending_approval"
          ? "Claim sent. The business will approve it shortly."
          : statusLabel(result.claim.status)
      );
      writeLocal(REWARD_VERIFY_KEY, "");
      setVerifyId("");
      await refreshWallet(businessId, token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not claim the reward.");
      await refreshWallet(businessId, token);
    } finally {
      setBusy(false);
    }
  };

  const signOut = () => {
    writeLocal(CUSTOMER_TOKEN_KEY, "");
    writeLocal(REWARD_VERIFY_KEY, "");
    writeLocal(REWARD_BUSINESS_KEY, "");
    setToken("");
    setVerifyId("");
    setBusinessId("");
    setWallet(null);
    setNotice("Signed out.");
  };

  const storeName = info?.restaurant?.name || "this store";
  const qrValid = Boolean(qr && info?.qr && "valid" in info.qr && info.qr.valid);

  return (
    <ProductShell label="Digital Reward" maxWidth="max-w-2xl">
      <div className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-3">
            {info?.restaurant ? (
              <BusinessLogo
                logo={info.restaurant.logo}
                name={info.restaurant.name}
                fallback={<Gift className="h-5 w-5 text-amber-300" aria-hidden="true" />}
                className="h-10 w-10 shrink-0 rounded-xl border border-white/10 bg-white/[0.04] text-[12px] font-bold uppercase text-amber-200"
              />
            ) : (
              <Gift className="h-5 w-5 text-amber-300" aria-hidden="true" />
            )}
            <div className="min-w-0">
              <h1 className="font-display text-xl font-semibold text-white">Digital Reward</h1>
              {info?.restaurant?.name ? (
                <p className="truncate text-[11.5px] text-silver-400">{info.restaurant.name}</p>
              ) : null}
            </div>
          </div>
          <p className="mt-2 text-[12px] leading-relaxed text-silver-300">
            {walletOnly
              ? "Your reward points and claim history on this device."
              : `Collect points at ${storeName}. Every approved claim adds ${info?.points ?? 10} points to your wallet.`}
          </p>
        </div>

        {busy && !info && !wallet ? (
          <div className="grid place-items-center rounded-2xl border border-white/10 py-12" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" aria-hidden="true" />
          </div>
        ) : null}
        {error ? (
          <div className="flex items-start gap-2 rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-3 text-[11.5px] text-rose-100">
            <X className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {error}
          </div>
        ) : null}
        {notice ? (
          <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-3 text-[11.5px] text-amber-100">
            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" /> {notice}
          </div>
        ) : null}

        {!walletOnly && info ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                <p className="text-[9px] uppercase tracking-wide text-silver-500">Points per claim</p>
                <p className="mt-1 font-display text-2xl font-bold text-amber-300">{info.points}</p>
              </div>
              <div className="rounded-xl border border-white/10 bg-ink-950/50 p-3">
                <p className="text-[9px] uppercase tracking-wide text-silver-500">Scan</p>
                <p className="mt-1 flex items-center gap-1.5 text-[12px] text-silver-200">
                  {qrValid ? <QrCode className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" /> : null}
                  {qrValid ? "Reward QR verified" : "No QR — take the reward directly"}
                </p>
              </div>
            </div>

            {!token || !verifyId ? (
              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center gap-2">
                  <Phone className="h-4 w-4 text-amber-300" aria-hidden="true" />
                  <h2 className="text-[13px] font-semibold text-white">Verify your mobile</h2>
                </div>
                <p className="mt-1.5 text-[11px] text-silver-400">
                  Your number is masked everywhere. We never show it on a public page.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-silver-500">Mobile number</span>
                    <input
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      inputMode="numeric"
                      autoComplete="tel"
                      placeholder="10-digit mobile"
                      className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 text-[12px] text-white outline-none focus:border-amber-400/60"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-silver-500">Name (optional)</span>
                    <input
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="Your name"
                      className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 text-[12px] text-white outline-none focus:border-amber-400/60"
                    />
                  </label>
                </div>
                {otpSent ? (
                  <div className="mt-3">
                    <label className="block">
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-silver-500">Verification code</span>
                      <input
                        value={code}
                        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        placeholder="6-digit code"
                        className="mt-1 h-10 w-full rounded-lg border border-white/10 bg-ink-950/60 px-3 text-[12px] tracking-[0.3em] text-white outline-none focus:border-amber-400/60"
                      />
                    </label>
                    {devCode ? (
                      <p className="mt-1.5 text-[10px] text-silver-500">Local test code: {devCode}</p>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void verify()}
                      disabled={busy || code.length < 4}
                      className="mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Verify & continue
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => void sendOtp()}
                    disabled={busy || phone.replace(/\D/g, "").length < 10}
                    className="mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                  >
                    <Phone className="h-3.5 w-3.5" aria-hidden="true" /> Send code
                  </button>
                )}
              </section>
            ) : (
              <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[13px] font-semibold text-white">Ready to claim</h2>
                    <p className="mt-1 text-[11px] text-silver-400">
                      Signed in on this device. Your claim stays pending until the store approves it.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={signOut}
                    className="shrink-0 text-[10px] font-semibold text-silver-400 hover:text-amber-300"
                  >
                    Sign out
                  </button>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {qrValid ? (
                    <button
                      type="button"
                      onClick={() => void claim("qr")}
                      disabled={busy}
                      className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300 disabled:opacity-50"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" /> Claim with QR
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => void claim("take-reward")}
                    disabled={busy}
                    className="inline-flex min-h-[38px] items-center gap-2 rounded-lg border border-white/15 px-4 text-[11px] font-semibold text-white hover:border-amber-400/50 hover:text-amber-200 disabled:opacity-50"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden="true" /> Take a Reward
                  </button>
                </div>
              </section>
            )}
          </>
        ) : null}

        {wallet ? (
          <WalletCard
            wallet={wallet}
            busy={busy}
            onRefresh={() => {
              if (token) void refreshWallet(businessId, token);
            }}
          />
        ) : null}

        {walletOnly && !wallet ? (
          <a
            href={slug ? `/reward/${encodeURIComponent(slug)}` : "/user/login"}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300"
          >
            Sign in to see your wallet <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        ) : null}

        <p className="flex items-center gap-1.5 text-[10px] text-silver-600">
          <Clock className="h-3 w-3" aria-hidden="true" /> Points never expire. Approval is required before points are added.
        </p>
      </div>
    </ProductShell>
  );
}
