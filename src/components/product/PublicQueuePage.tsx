import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  ChevronLeft,
  Clock,
  Loader2,
  Phone,
  RefreshCw,
  Scissors,
  ShieldCheck,
  Smartphone,
  Users,
} from "lucide-react";
import {
  CUSTOMER_PHONE_KEY,
  CUSTOMER_TOKEN_KEY,
  customerLink,
  getCustomerId,
  getCustomerSession,
  getQueueStatus,
  joinQueue,
  leaveQueue,
  saveCustomerId,
  sendQueueOtp,
  type PublicQueueEntry,
  type QueueSnapshot,
} from "../../lib/app-api";
import { rememberStore, storePlace } from "../../lib/store";
import { isFeatureDisabled } from "../../lib/entitlements";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { BusinessLogo } from "./BusinessLogo";
import { StoreIdentity } from "./StoreIdentity";
import { ShareButton } from "./ShareButton";

type Screen = "loading" | "error" | "join" | "live";

function storageKey(slug: string) {
  return `silveri_queue_${slug}`;
}

function readLocal(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 4 ? `•••• ${digits.slice(-4)}` : digits;
}

/** One wording map for every status, shared by current token and recent list. */
function statusText(status: string): string {
  return (
    {
      booked: "Waiting",
      waiting: "Waiting",
      notified: "Please come to counter",
      serving: "Your turn",
      visited: "Visited",
      done: "Visited",
      no_show: "No-show",
      skipped: "Skipped",
      cancelled: "Cancelled",
    } as Record<string, string>
  )[status] || "Waiting";
}

function isCurrentStatus(status: string): boolean {
  return status === "notified" || status === "serving";
}

function isClosedStatus(status: string): boolean {
  return ["visited", "no_show", "done", "skipped", "cancelled"].includes(status);
}

function readEntryId(slug: string): string {
  try {
    return localStorage.getItem(storageKey(slug)) || "";
  } catch {
    return "";
  }
}

function saveEntryId(slug: string, id: string) {
  try {
    if (id) localStorage.setItem(storageKey(slug), id);
    else localStorage.removeItem(storageKey(slug));
  } catch {
    /* ignore */
  }
}

function Token({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.08] p-4 text-center">
      <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">{label}</p>
      <p className="mt-1 font-display text-4xl font-bold text-white">{value}</p>
    </div>
  );
}

function EntryRow({ entry, tone }: { entry: PublicQueueEntry; tone: string }) {
  return (
    <li className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-ink-950/40 px-2.5 py-1.5">
      <span className="truncate text-[11.5px] text-silver-300">
        Token {entry.token}
        {entry.nameInitial ? ` · ${entry.nameInitial}.` : " · Guest"}
      </span>
      <span className={clsx("shrink-0 text-[10px] font-semibold uppercase tracking-wide", tone)}>
        {statusText(entry.status)}
      </span>
    </li>
  );
}

export function PublicQueuePage({ slug }: { slug: string }) {
  const [screen, setScreen] = useState<Screen>("loading");
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [error, setError] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState(() => readLocal(CUSTOMER_PHONE_KEY));
  const [partySize, setPartySize] = useState(1);
  const [customerToken, setCustomerToken] = useState(() => readLocal(CUSTOMER_TOKEN_KEY));
  const [code, setCode] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [devCode, setDevCode] = useState("");
  const [otpChannel, setOtpChannel] = useState("");
  const [sendingOtp, setSendingOtp] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const [joining, setJoining] = useState(false);
  const [entryId, setEntryId] = useState(() => readEntryId(slug));
  const [notified, setNotified] = useState(false);
  const timer = useRef<number | null>(null);

  const load = useCallback(
    async (id: string, quiet = false) => {
      if (!quiet) setScreen("loading");
      try {
        const data = await getQueueStatus(slug, id);
        setSnapshot(data);
        rememberStore(data.restaurant);
        setError("");
        // No active token yet (or it expired/was cleared) -> show join form.
        // Active token -> show live status.
        if (id && !data.entry) {
          saveEntryId(slug, "");
          setEntryId("");
        }
        setScreen(data.entry ? "live" : "join");
        return data;
      } catch (err) {
        const message = err instanceof Error ? err.message : "Queue is unavailable.";
        if (quiet) {
          // A dropped 3-second poll must not wipe a live token screen.
          setError(message);
          return null;
        }
        setError(message);
        setScreen("error");
        return null;
      }
    },
    [slug]
  );

  // A saved customer session can expire after 30 days. Validate it once so the
  // form does not skip verification and then fail on join with a confusing error.
  useEffect(() => {
    if (!customerToken) return;
    let alive = true;
    void getCustomerSession(customerToken)
      .catch(() => {
        if (!alive) return;
        try {
          localStorage.removeItem(CUSTOMER_TOKEN_KEY);
          localStorage.removeItem(CUSTOMER_PHONE_KEY);
        } catch {
          /* ignore */
        }
        setCustomerToken("");
        setPhone("");
      });
    return () => {
      alive = false;
    };
  }, [customerToken]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const data = await load(entryId);
      if (!alive) return;
      if (!data) return;
      if (!data.entry && data.open) setScreen("join");
      else if (!data.open) setScreen("live");
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => {
    if (screen !== "live") return;
    if (timer.current) window.clearInterval(timer.current);
    timer.current = window.setInterval(() => {
      void load(entryId, true);
    }, 3000);
    return () => {
      if (timer.current) window.clearInterval(timer.current);
    };
  }, [screen, entryId, load]);

  // Browser notification when the customer is 1-2 turns away. This works while
  // the page is open; the server hook (SMS/WhatsApp/Telegram) is the durable
  // channel for closed tabs.
  useEffect(() => {
    const entry = snapshot?.entry;
    if (!entry || notified) return;
    const ahead = snapshot?.ahead ?? 99;
    if (isCurrentStatus(entry.status) || ((entry.status === "waiting" || entry.status === "booked") && ahead <= 1)) {
      setNotified(true);
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification(isCurrentStatus(entry.status) ? "It's your turn" : "Your turn is close", {
            body:
              isCurrentStatus(entry.status)
                ? "Please go to the counter now."
                : ahead <= 0
                  ? "Please go to the counter now."
                  : "You are next. Please stay near the counter.",
          });
        }
      } catch {
        /* ignore */
      }
    }
  }, [snapshot, notified]);

  const queueStore = snapshot?.restaurant ?? null;
  const queuePlace = queueStore ? storePlace(queueStore) : "";
  const queuePath = queueStore
    ? `/q/${encodeURIComponent(queueStore.storeCode || queueStore.slug)}`
    : `/queue/${encodeURIComponent(slug)}`;

  usePageMeta({
    title: queueStore
      ? `Join the queue at ${queueStore.name}${queuePlace ? `, ${queuePlace}` : ""} | Silveri Connect`
      : "Queue | Silveri Connect",
    description: queueStore
      ? `Live token and waiting position for ${queueStore.name}${
          queuePlace ? ` in ${queuePlace}` : ""
        }. Join from your phone — no app needed.`
      : undefined,
    path: queuePath,
    jsonLd: queueStore
      ? localBusinessJsonLd({
          name: queueStore.name,
          url: queuePath,
          address: queueStore.address,
          phone: queueStore.phone,
        })
      : undefined,
  });

  const cleanPhone = () => phone.replace(/[^\d]/g, "");

  const sendCode = async () => {
    const clean = cleanPhone();
    if (clean.length < 10) {
      setError("Please enter a valid mobile number.");
      return;
    }
    setSendingOtp(true);
    setError("");
    try {
      const result = await sendQueueOtp(slug, clean);
      setOtpSent(true);
      setOtpChannel(result.channel || "");
      setDevCode(result.devCode || "");
      if (result.devCode) setCode(result.devCode);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send the code.");
    } finally {
      setSendingOtp(false);
    }
  };

  const join = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Enter your name to join the queue.");
      return;
    }
    const clean = cleanPhone();
    if (clean.length < 10) {
      setError("Please enter a valid 10-digit mobile number.");
      return;
    }
    // A signed-in customer has already verified this number, so the queue does
    // not ask for a second code. Older QR links without a session keep the
    // one-time queue OTP flow below.
    const needsOtp = Boolean(snapshot?.otp?.required) && !customerToken;
    if (needsOtp && !otpSent) {
      await sendCode();
      return;
    }
    if (needsOtp && code.replace(/[^\d]/g, "").length < 4) {
      setError("Enter the code we sent to your phone.");
      return;
    }
    setJoining(true);
    setError("");
    try {
      const result = await joinQueue(slug, {
        name: cleanName,
        phone: clean,
        code: needsOtp ? code.replace(/[^\d]/g, "") : "",
        customerId: slug === "silveri-demo" ? "" : getCustomerId(),
        partySize,
      });
      saveEntryId(slug, result.entry.id);
      setEntryId(result.entry.id);
      if (result.customerToken) {
        try {
          localStorage.setItem(CUSTOMER_TOKEN_KEY, result.customerToken);
          localStorage.setItem(CUSTOMER_PHONE_KEY, clean);
        } catch { /* ignore */ }
        setCustomerToken(result.customerToken);
      }
      if (result.customerId) saveCustomerId(result.customerId);
      setNotified(false);
      setOtpSent(false);
      setDevCode("");
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          void Notification.requestPermission();
        }
      } catch {
        /* ignore */
      }
      await load(result.entry.id);
      setScreen("live");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not join the queue.");
    } finally {
      setJoining(false);
    }
  };

  const rejoin = () => {
    saveEntryId(slug, "");
    setEntryId("");
    setSnapshot(null);
    setNotified(false);
    setOtpSent(false);
    setCode("");
    setDevCode("");
    void load("", false);
  };

  const refreshLive = async () => {
    setRefreshing(true);
    try {
      await load(entryId, true);
    } finally {
      setRefreshing(false);
    }
  };

  const leave = async () => {
    if (!entryId) return;
    setConfirmLeaveOpen(true);
  };

  const leaveConfirmed = async () => {
    if (!entryId) return;
    setConfirmLeaveOpen(false);
    setLeaving(true);
    setError("");
    try {
      await leaveQueue(slug, entryId, slug === "silveri-demo" ? "" : getCustomerId());
      rejoin();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave the queue.");
    } finally {
      setLeaving(false);
    }
  };

  if (screen === "loading" || screen === "error") {
    return (
      <ProductShell maxWidth="max-w-md" label="Queue">
        <div className="mx-auto w-full max-w-md">
          {screen === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Checking the queue…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">
                {isFeatureDisabled(error) ? "Feature unavailable" : "Queue unavailable"}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This QR code may be old or the business was removed."}
              </p>
              {isFeatureDisabled(error) ? (
                <p className="mt-2 text-[12px] font-medium text-amber-200">Ask the business to enable it.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => void load(entryId, false)}
                  className="mt-4 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                </button>
              )}
            </div>
          )}
        </div>
      </ProductShell>
    );
  }

  if (!snapshot) {
    return (
      <ProductShell maxWidth="max-w-md" label="Queue">
        <div className="mx-auto max-w-sm rounded-2xl border border-white/10 bg-ink-900/70 p-5 text-center">
          <p className="text-[13px] font-semibold text-white">Queue is not available</p>
          <a href="/" className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-4 text-[12px] font-bold text-ink-950">
            Back to site
          </a>
        </div>
      </ProductShell>
    );
  }

  const entry = snapshot.entry;
  const business = snapshot.restaurant;
  const currentPath =
    typeof window === "undefined" ? `/queue/${slug}` : `${window.location.pathname}${window.location.search}`;
  const loginUrl = `/user/login?business=${encodeURIComponent(business.id)}&next=${encodeURIComponent(currentPath)}`;

  if (screen === "join") {
    return (
      <ProductShell maxWidth="max-w-md" label="Queue">
        <div className="mx-auto w-full max-w-md">
          <div className="flex items-center gap-3">
            <BusinessLogo
              logo={business.logo}
              name={business.name}
              fallback={<Scissors className="h-5 w-5" aria-hidden="true" />}
              className="h-11 w-11 shrink-0 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[13px] font-bold text-ink-950"
            />
            <div className="min-w-0">
              <h1 className="truncate text-[16px] font-semibold text-white">{business.name}</h1>
              <p className="truncate text-[11.5px] text-silver-500">
                {business.address || "Join the queue from your phone"}
              </p>
            </div>
          </div>

          <StoreIdentity store={business} purpose="queue" label={business.name} />

          <div className="mt-2 flex justify-end">
            <ShareButton
              title={`${business.name} queue`}
              text={`Join the queue at ${business.name} from your phone.`}
            />
          </div>

          <div className="mt-4 rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Now serving</p>
                <p className="mt-1 font-display text-2xl font-bold text-white">
                  {snapshot.current?.token ?? "—"}
                </p>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">Waiting</p>
                <p className="mt-1 font-display text-2xl font-bold text-white">{snapshot.waiting}</p>
              </div>
            </div>

            {!snapshot.open ? (
              <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
                The queue is paused right now. Please ask the staff.
              </p>
            ) : null}

            {snapshot.loginRequired && !customerToken ? (
              <div className="mt-4 rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] p-4 text-center">
                <ShieldCheck className="mx-auto h-6 w-6 text-amber-300" aria-hidden="true" />
                <p className="mt-2 text-[12.5px] font-semibold text-white">Sign in to get your token</p>
                <p className="mt-1 text-[11px] leading-relaxed text-silver-400">
                  One mobile sign-in keeps your token, visits and turn updates together. You won&apos;t
                  need to sign in again.
                </p>
                <a
                  href={loginUrl}
                  className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  <Smartphone className="h-4 w-4" aria-hidden="true" /> Sign in with mobile
                </a>
              </div>
            ) : (
              <form onSubmit={join} className="mt-4 space-y-3">
                {customerToken ? (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-2">
                    <span className="text-[11px] text-emerald-200">Signed in as {maskPhone(phone)}</span>
                    <a
                      href={loginUrl}
                      className="text-[10.5px] font-semibold text-emerald-300 underline-offset-2 hover:underline"
                    >
                      Switch number
                    </a>
                  </div>
                ) : null}

                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Mobile number
                  </span>
                  <div className="relative mt-1.5">
                    <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-silver-500" aria-hidden="true" />
                    <input
                      type="tel"
                      required
                      inputMode="tel"
                      value={phone}
                      disabled={otpSent || Boolean(customerToken)}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="98765 43210"
                      className="min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 pl-9 pr-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none disabled:opacity-60"
                    />
                  </div>
                  <span className="mt-1 block text-[10px] text-silver-600">
                    {customerToken
                      ? "The number you verified at sign-in."
                      : "Used only for your token and turn updates."}
                  </span>
                </label>

                {snapshot.otp?.required && !customerToken ? (
                  otpSent ? (
                    <label className="block">
                      <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                        Verification code
                      </span>
                      <input
                        value={code}
                        onChange={(event) => setCode(event.target.value)}
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={6}
                        placeholder="6-digit code"
                        className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-center text-lg font-semibold tracking-[0.3em] text-white placeholder:text-sm placeholder:tracking-normal placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                      />
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] text-silver-600">
                        Sent to {phone}
                        {otpChannel === "whatsapp" ? " on WhatsApp" : ""}.
                        <button
                          type="button"
                          onClick={() => void sendCode()}
                          disabled={sendingOtp}
                          className="font-semibold text-amber-300 underline-offset-2 hover:underline disabled:opacity-50"
                        >
                          {sendingOtp ? "Sending…" : "Resend"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setOtpSent(false);
                            setCode("");
                            setDevCode("");
                            setOtpChannel("");
                            setError("");
                          }}
                          className="font-semibold text-silver-400 underline-offset-2 hover:underline"
                        >
                          Change number
                        </button>
                      </span>
                    </label>
                  ) : (
                    <p className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 py-2 text-[10.5px] leading-relaxed text-silver-400">
                      We&apos;ll send a one-time code to confirm this number before giving you a token.
                    </p>
                  )
                ) : null}

                {devCode && !customerToken ? (
                  <p className="rounded-xl border border-emerald-400/25 bg-emerald-400/10 px-3 py-2 text-[11px] text-emerald-200">
                    Dev mode: your code is <strong className="tracking-[0.2em]">{devCode}</strong>
                  </p>
                ) : null}

                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Name
                  </span>
                  <input
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Your name"
                    required
                    maxLength={60}
                    autoComplete="name"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Party size
                  </span>
                  <select
                    value={partySize}
                    onChange={(event) => setPartySize(Number(event.target.value))}
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white focus:border-amber-500/50 focus:outline-none"
                  >
                    {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
                      <option key={count} value={count}>
                        {count} {count === 1 ? "guest" : "guests"}
                      </option>
                    ))}
                  </select>
                </label>

                {error ? (
                  <p role="alert" className="rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={joining || sendingOtp || !snapshot.open}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {joining || sendingOtp ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  )}
                  {customerToken
                    ? joining
                      ? "Joining…"
                      : "Get my token"
                    : snapshot.otp?.required && !otpSent
                      ? sendingOtp
                        ? "Sending code…"
                        : "Send code"
                      : joining
                        ? "Joining…"
                        : snapshot.otp?.required
                          ? "Verify & get my token"
                          : "Get my token"}
                </button>
              </form>
            )}
          </div>

          <p className="mt-4 text-center text-[10.5px] leading-relaxed text-silver-600">
            You can wait anywhere. Keep this page open for a notification when your turn is close.
          </p>
        </div>
      </ProductShell>
    );
  }

  if (!entry) {
    return (
      <ProductShell maxWidth="max-w-md" label="Queue">
        <div className="mx-auto max-w-sm rounded-2xl border border-white/10 bg-ink-900/70 p-5 text-center">
          <p className="text-[13px] font-semibold text-white">
            {snapshot.open ? "Join the queue to get your token." : "The queue is paused right now."}
          </p>
          {!snapshot.open ? (
            <p className="mt-1 text-[11.5px] text-silver-500">
              Please check back soon or ask the staff at the counter.
            </p>
          ) : null}
          {snapshot.open ? (
            <button
              type="button"
              onClick={() => setScreen("join")}
              className="mt-3 inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-4 text-[12px] font-bold text-ink-950"
            >
              Join queue
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void refreshLive()}
              disabled={refreshing}
              className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-4 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07] disabled:opacity-50"
            >
              <RefreshCw className={clsx("h-3.5 w-3.5", refreshing && "animate-spin")} aria-hidden="true" />
              Check again
            </button>
          )}
        </div>
      </ProductShell>
    );
  }

  const done = isClosedStatus(entry.status);

  return (
    <ProductShell maxWidth="max-w-md" label="Queue">
      <div className="mx-auto w-full max-w-md">
        <div className="flex items-center gap-3">
          <BusinessLogo
            logo={business.logo}
            name={business.name}
            fallback={<Scissors className="h-5 w-5" aria-hidden="true" />}
            className="h-11 w-11 shrink-0 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[13px] font-bold text-ink-950"
          />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[16px] font-semibold text-white">{business.name}</h1>
            <p className="truncate text-[11.5px] text-silver-500">
              {business.address || `Today · ${snapshot.day}`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void refreshLive()}
            disabled={refreshing}
            aria-label="Refresh queue status"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-silver-400 transition hover:text-amber-300 disabled:opacity-50"
          >
            <RefreshCw className={clsx("h-4 w-4", refreshing && "animate-spin")} aria-hidden="true" />
          </button>
        </div>

        <StoreIdentity store={business} purpose="queue" label={business.name} />

        {!snapshot.open ? (
          <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[11.5px] text-amber-200">
            The queue is paused right now. You can still leave the queue with your token.
          </p>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
            {error}
          </p>
        ) : null}

        <div className="mt-4 rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          {done ? (
            <div className="text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
                <Check className="h-6 w-6" aria-hidden="true" />
              </span>
              <p className="mt-3 text-[15px] font-semibold text-white">
                {entry.status === "visited" || entry.status === "done"
                  ? "All done — thank you!"
                  : statusText(entry.status)}
              </p>
              <p className="mt-1 text-[11.5px] text-silver-500">
                Token {entry.token} is closed for today.
                {entry.reason ? ` Reason: ${entry.reason}` : ""}
              </p>
              <button
                type="button"
                onClick={rejoin}
                className="mt-4 inline-flex min-h-[42px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                <Users className="h-4 w-4" aria-hidden="true" /> Join again
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2">
                <Token value={entry.token} label="Your token" />
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-4 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-silver-500">Now serving</p>
                  <p className="mt-1 font-display text-4xl font-bold text-white">
                    {snapshot.current?.token ?? "—"}
                  </p>
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    People ahead
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{snapshot.ahead}</p>
                </div>
                <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3 text-center">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                    Waiting
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-white">{snapshot.waiting}</p>
                </div>
              </div>

              {snapshot.estimateMin != null ? (
                <p className="mt-2 text-center text-[10.5px] text-silver-500">
                  {snapshot.estimateMin <= 0 ? (
                    <>You&apos;re next in line.</>
                  ) : (
                    <>
                      Roughly <strong className="text-silver-300">{snapshot.estimateMin} min</strong>{" "}
                      before your turn
                      {snapshot.avgServiceMin ? ` · about ${snapshot.avgServiceMin} min per guest` : ""}.
                    </>
                  )}
                </p>
              ) : null}

              <p
                className={clsx(
                  "mt-3 flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-center text-[11.5px] font-medium",
                  isCurrentStatus(entry.status)
                    ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                    : snapshot.ahead <= 1
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      : "border-white/[0.08] bg-white/[0.02] text-silver-400"
                )}
                aria-live="polite"
              >
                {isCurrentStatus(entry.status) ? (
                  <>It&apos;s your turn — please go to the counter.</>
                ) : snapshot.ahead <= 1 ? (
                  <>
                    <Bell className="h-3.5 w-3.5" aria-hidden="true" /> You are next. Stay nearby.
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" /> We&apos;ll update this page automatically.
                  </>
                )}
              </p>

              <p className="mt-2 text-center text-[10px] text-silver-600">
                Live · refreshes every 3 seconds
              </p>
            </>
          )}
        </div>

        {(entry.status === "booked" || entry.status === "waiting") ? (
          <button
            type="button"
            onClick={() => void leave()}
            disabled={leaving}
            className="mt-3 inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-xl border border-white/[0.1] bg-white/[0.02] px-4 text-[11.5px] font-semibold text-silver-400 transition hover:border-rose-400/30 hover:text-rose-200 disabled:opacity-60"
          >
            {leaving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            {leaving ? "Leaving…" : "Leave queue"}
          </button>
        ) : null}

        {snapshot.previous.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-white/[0.08] bg-ink-900/50 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              Recently called
            </p>
            <ul className="mt-2 space-y-1">
              {snapshot.previous.slice(0, 4).map((item) => (
                <EntryRow key={`${item.token}-${item.status}`} entry={item} tone="text-emerald-300" />
              ))}
            </ul>
          </div>
        ) : null}

        <div className="mt-4 text-center">
          {slug !== "silveri-demo" ? (
            <a
              href={customerLink(getCustomerId())}
              className="mr-2 inline-flex min-h-[36px] items-center rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
            >
              My visits
            </a>
          ) : null}
          <a
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Silveri Connect
          </a>
        </div>
      </div>
      {confirmLeaveOpen ? (
        <div
          className="fixed inset-0 z-[120] flex items-center justify-center bg-black/60 p-4"
          role="presentation"
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-ink-900 p-5 shadow-2xl"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="leave-queue-title"
            aria-describedby="leave-queue-message"
          >
            <h2 id="leave-queue-title" className="font-display text-lg font-semibold text-white">
              Leave the queue?
            </h2>
            <p id="leave-queue-message" className="mt-1 text-[12px] text-silver-300">
              Your token will be cancelled. You can join again with a new token.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setConfirmLeaveOpen(false)}
                className="rounded-lg border border-white/15 px-3 py-2 text-[12px] font-semibold text-silver-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={() => void leaveConfirmed()}
                className="rounded-lg bg-red-500 px-3 py-2 text-[12px] font-semibold text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                Leave queue
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </ProductShell>
  );
}
