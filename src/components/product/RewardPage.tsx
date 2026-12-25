import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import {
  claimReward,
  getPublicReward,
  getRewardWallet,
  recordEvent,
  requestRewardOtp,
  verifyRewardOtp,
  type RewardClaim,
  type RewardInfo,
  type RewardWallet,
} from "../../lib/app-api";
import { rememberStore } from "../../lib/store";
import { ProductShell } from "./ProductShell";
import { BusinessHeader } from "./customer/BusinessHeader";
import { HistoryTable, historyDate } from "./customer/HistoryTable";
import { MobileSignIn } from "./customer/MobileSignIn";
import { isSignInError, maskPhone, readCustomer, readLocal, saveCustomer, writeLocal } from "./customer/session";

const REWARD_BUSINESS_KEY = "silveri_reward_business";
/** One-time proof of the OTP, saved as `<businessId>:<id>` until it is used. */
const REWARD_VERIFY_KEY = "silveri_reward_verify";

const STATUS: Record<RewardClaim["status"], { label: string; tone: string }> = {
  pending_approval: { label: "Waiting for approval", tone: "text-amber-300" },
  approved: { label: "Approved", tone: "text-emerald-300" },
  rejected: { label: "Rejected", tone: "text-rose-300" },
};

function newId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function savedVerification(businessId: string): string {
  const saved = readLocal(REWARD_VERIFY_KEY);
  return businessId && saved.startsWith(`${businessId}:`) ? saved.slice(businessId.length + 1) : "";
}

const BOX = "flex min-w-0 flex-col items-center rounded-2xl border p-3 text-center";
const BOX_LABEL = "text-[12px] font-semibold leading-snug text-silver-300";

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
  const [loading, setLoading] = useState(!walletOnly);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [customer, setCustomer] = useState(readCustomer);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const claimLock = useRef(false);
  const viewLogged = useRef("");

  const business = info?.restaurant ?? null;
  const businessId = business?.id ?? (walletOnly ? readLocal(REWARD_BUSINESS_KEY) : "");
  const signedIn = Boolean(customer.token && customer.phone);

  const signOut = useCallback(() => {
    saveCustomer("", "");
    writeLocal(REWARD_VERIFY_KEY, "");
    setCustomer({ token: "", phone: "" });
    setWallet(null);
    setConfirming(false);
    setNotice("");
  }, []);

  useEffect(() => {
    if (walletOnly) return;
    let alive = true;
    setLoading(true);
    setLoadError("");
    getPublicReward(slug, qr)
      .then((data) => {
        if (!alive) return;
        setInfo(data);
        rememberStore(data.restaurant);
        if (qr && data.qr && !data.qr.valid) {
          setNotice("This reward QR is not valid. You can still generate a reward here.");
        }
        if (viewLogged.current !== data.restaurant.id) {
          viewLogged.current = data.restaurant.id;
          void recordEvent({
            slug: data.restaurant.storeCode || data.restaurant.slug,
            restaurantId: data.restaurant.id,
            brandId: data.restaurant.brandId,
            type: "reward_view",
          });
        }
      })
      .catch((err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : "Could not load the reward page.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [slug, qr, walletOnly]);

  const refreshWallet = useCallback(async () => {
    if (!businessId || !customer.token) return;
    try {
      setWallet(await getRewardWallet(businessId));
    } catch (err) {
      if (isSignInError(err)) signOut();
      else setError(err instanceof Error ? err.message : "Could not load your rewards.");
    }
  }, [businessId, customer.token, signOut]);

  // The owner's approval shows up without a page refresh.
  useEffect(() => {
    void refreshWallet();
    const timer = window.setInterval(() => void refreshWallet(), 15000);
    return () => window.clearInterval(timer);
  }, [refreshWallet]);

  const verify = async (input: { phone: string; email: string; code: string; name: string }) => {
    const result = await verifyRewardOtp({
      phone: input.phone,
      email: input.email,
      code: input.code,
      businessId,
      name: input.name || undefined,
    });
    saveCustomer(result.token, input.phone);
    writeLocal(REWARD_BUSINESS_KEY, businessId);
    writeLocal(REWARD_VERIFY_KEY, `${businessId}:${result.otpVerificationId}`);
    setCustomer({ token: result.token, phone: input.phone });
    return result.otpVerificationId;
  };

  const signIn = async (input: { phone: string; email: string; code: string; name: string }) => {
    await verify(input);
    setError("");
    setNotice(confirming ? "Mobile number confirmed. Now tap Generate reward." : "");
    setConfirming(false);
  };

  const qrValid = Boolean(qr && info?.qr?.valid);
  const qrId = info?.qr?.valid ? info.qr.qrId : "";

  const generate = async () => {
    if (claimLock.current || !info) return;
    let verificationId = savedVerification(businessId);
    if (!verificationId && info.otp.required) {
      setError("");
      setNotice("");
      setConfirming(true);
      return;
    }
    claimLock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      if (!verificationId) verificationId = await verify({ phone: customer.phone, email: "", code: "", name: "" });
      await claimReward({
        businessId,
        qr: qrValid ? qr : undefined,
        source: qrValid ? "qr" : "take-reward",
        idempotencyKey: newId(),
        otpVerificationId: verificationId,
      });
      writeLocal(REWARD_VERIFY_KEY, "");
      setNotice("Request sent. Points are added after the business approves it.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not generate the reward.");
    } finally {
      await refreshWallet();
      claimLock.current = false;
      setBusy(false);
    }
  };

  // One request per day, or one per reward QR; the server enforces the same rule.
  const current =
    wallet?.claims.find((claim) =>
      qrValid
        ? claim.qrId === qrId
        : !claim.qrId && new Date(claim.requestedAt).toDateString() === new Date().toDateString()
    ) ?? null;

  return (
    <ProductShell label="Digital Rewards" maxWidth="max-w-md">
      <div className="mx-auto w-full max-w-md">
        {loading ? (
          <div className="grid place-items-center rounded-3xl border border-white/10 py-12" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" aria-hidden="true" />
            <span className="sr-only">Loading</span>
          </div>
        ) : loadError ? (
          <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
            <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
            <p role="alert" className="mt-3 text-[13px] text-red-300">{loadError}</p>
          </div>
        ) : business ? (
          <BusinessHeader store={business} />
        ) : (
          <h1 className="font-display text-xl font-semibold text-white">My rewards</h1>
        )}

        {error ? (
          <p role="alert" className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
            {error}
          </p>
        ) : null}
        {notice ? (
          <p role="status" className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-100">
            {notice}
          </p>
        ) : null}

        {info && (!signedIn || confirming) ? (
          <div className="mt-4">
            <MobileSignIn
              key={confirming ? "confirm" : "sign-in"}
              title={confirming ? "Confirm your mobile number" : "Get your reward"}
              hint={
                confirming
                  ? "Every reward needs a fresh OTP, so nobody else can use your number."
                  : "Enter your mobile number to generate a reward and see your points."
              }
              otpRequired={info.otp.required}
              otpEmail={Boolean(info.otp.email)}
              initialPhone={customer.phone}
              onRequestOtp={(phone, email) => requestRewardOtp({ phone, email, businessId })}
              onSubmit={signIn}
            />
          </div>
        ) : null}

        {signedIn && !loading && !loadError ? (
          <>
            <div className="mt-4 flex items-center justify-between gap-3 text-[12px] text-silver-400">
              <span>Mobile {maskPhone(customer.phone)}</span>
              <button type="button" onClick={signOut} className="min-h-[32px] font-semibold hover:text-amber-300">
                Change number
              </button>
            </div>
            <div className={info ? "mt-1 grid grid-cols-2 gap-2.5" : "mt-1"}>
              {info ? (
                <div className={`${BOX} border-amber-500/35 bg-amber-500/[0.08]`} data-generate-reward>
                  <p className={BOX_LABEL}>{info.points} points per reward</p>
                  <div className="flex min-h-[84px] w-full flex-1 flex-col items-center justify-center" aria-live="polite">
                    {current ? (
                      <>
                        <p className={`text-[14px] font-bold leading-snug ${STATUS[current.status].tone}`}>
                          {STATUS[current.status].label}
                        </p>
                        <p className="mt-1.5 text-[11.5px] leading-snug text-silver-400">
                          {qrValid ? "This reward QR is used." : "Next reward from tomorrow."}
                        </p>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void generate()}
                        disabled={busy || confirming || !wallet}
                        className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-2 text-[13px] font-bold leading-tight text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                        Generate reward
                      </button>
                    )}
                  </div>
                </div>
              ) : null}
              <div className={`${BOX} border-white/10 bg-ink-900/80`} data-reward-count>
                <p className={BOX_LABEL}>Your rewards here</p>
                <div className="flex min-h-[84px] flex-1 flex-col items-center justify-center" aria-live="polite">
                  <p className="font-display text-5xl font-bold tabular-nums text-white">{wallet ? wallet.approved : "—"}</p>
                  <p className="mt-1 text-[12px] text-silver-500">{wallet ? `${wallet.points} points` : ""}</p>
                </div>
              </div>
            </div>

            <HistoryTable
              title="Your reward history here"
              columns={["Date", "Reward / points", "Status"]}
              empty="No reward yet at this place."
              rows={
                wallet?.claims.slice(0, 40).map((claim) => ({
                  id: claim.id,
                  cells: [
                    historyDate(claim.requestedAt),
                    `${claim.points} points`,
                    <span key="status">
                      <span className={`font-semibold ${STATUS[claim.status].tone}`}>{STATUS[claim.status].label}</span>
                      {claim.decisionReason ? (
                        <span className="mt-0.5 block break-words text-silver-500">{claim.decisionReason}</span>
                      ) : null}
                    </span>,
                  ],
                })) ?? null
              }
            />
          </>
        ) : null}

        {walletOnly && !signedIn ? (
          <p className="mt-4 text-[13px] text-silver-400">
            Open the reward link or QR of a business and sign in with your mobile number to see your rewards.
          </p>
        ) : null}

        <p className="mt-4 text-center text-[11.5px] text-silver-500">
          Points are added after the business approves your request.
        </p>
      </div>
    </ProductShell>
  );
}
