import { useCallback, useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Bell, ChevronLeft, Loader2, RefreshCw } from "lucide-react";
import {
  customerLink,
  getCustomerHistory,
  getCustomerId,
  getCustomerSession,
  getQueueStatus,
  joinQueue,
  leaveQueue,
  recordEvent,
  requestCustomerOtp,
  saveCustomerId,
  sendQueueOtp,
  verifyCustomerOtp,
  type CustomerVisit,
  type QueueSnapshot,
} from "../../lib/app-api";
import { rememberStore, storePlace } from "../../lib/store";
import { isFeatureDisabled } from "../../lib/entitlements";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { ShareButton } from "./ShareButton";
import { BusinessHeader } from "./customer/BusinessHeader";
import { HistoryTable, historyDate, historyTime } from "./customer/HistoryTable";
import { MobileSignIn } from "./customer/MobileSignIn";
import { isSignInError, maskPhone, readCustomer, readLocal, saveCustomer, writeLocal } from "./customer/session";

const storageKey = (slug: string) => `silveri_queue_${slug}`;

/** One wording for every status on this page. */
const STATUS: Record<string, string> = {
  booked: "Waiting",
  waiting: "Waiting",
  notified: "Please come to counter",
  serving: "Your turn",
  visited: "Visited",
  done: "Visited",
  no_show: "Not visited",
  skipped: "Not visited",
  cancelled: "Cancelled",
};
const statusText = (status: string) => STATUS[status] || "Waiting";
const isCalled = (status: string) => status === "notified" || status === "serving";
const isWaiting = (status: string) => status === "booked" || status === "waiting";
const isActive = (status: string) => isWaiting(status) || isCalled(status);
/** Only these closed tokens may be made again on the same day. */
const canRegenerate = (status: string) => ["cancelled", "no_show", "skipped"].includes(status);

const BOX = "flex min-w-0 flex-col items-center rounded-2xl border p-3 text-center";
const BOX_LABEL = "text-[12px] font-semibold leading-snug text-silver-300";
const BOX_NUMBER = "font-display text-5xl font-bold tabular-nums";

export function PublicQueuePage({ slug }: { slug: string }) {
  const [snapshot, setSnapshot] = useState<QueueSnapshot | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [customer, setCustomer] = useState(readCustomer);
  // Without an OTP provider the number alone opens the page; the server gives
  // the session when the first token is made.
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [previewCode, setPreviewCode] = useState("");
  const [partySize, setPartySize] = useState(1);
  const [entryId, setEntryId] = useState(() => readLocal(storageKey(slug)));
  const [history, setHistory] = useState<CustomerVisit[] | null>(null);
  const [generating, setGenerating] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [confirmLeaveOpen, setConfirmLeaveOpen] = useState(false);
  const generateLock = useRef(false);
  const viewLogged = useRef("");
  const notified = useRef("");
  const adopted = useRef("");

  const business = snapshot?.restaurant ?? null;
  const isPreview = business?.id === "demo_business" || slug === "silveri-demo";
  const signedIn = isPreview ? open : Boolean(customer.token && customer.phone) || open;
  const businessId = business?.id ?? "";

  const rememberEntry = useCallback(
    (id: string) => {
      writeLocal(storageKey(slug), id);
      setEntryId(id);
    },
    [slug]
  );

  const load = useCallback(
    async (id: string) => {
      try {
        const data = await getQueueStatus(slug, id);
        setSnapshot(data);
        setLoadError("");
        rememberStore(data.restaurant);
        // The day changed or the queue was reset: this token is over.
        if (id && !data.entry) rememberEntry("");
      } catch (err) {
        setLoadError(err instanceof Error ? err.message : "Queue is unavailable.");
      }
    },
    [slug, rememberEntry]
  );

  // Live: current token, own token and the line all come from this one call.
  useEffect(() => {
    void load(entryId);
    const timer = window.setInterval(() => void load(entryId), 3000);
    return () => window.clearInterval(timer);
  }, [load, entryId]);

  useEffect(() => {
    if (!business || viewLogged.current === business.id) return;
    viewLogged.current = business.id;
    void recordEvent({
      slug: isPreview ? slug : business.storeCode || business.slug,
      restaurantId: business.id,
      brandId: business.brandId,
      type: "queue_view",
    });
  }, [business, isPreview, slug]);

  const signOut = useCallback(() => {
    saveCustomer("", "");
    rememberEntry("");
    setCustomer({ token: "", phone: "" });
    setOpen(false);
    setHistory(null);
    setError("");
  }, [rememberEntry]);

  // A saved sign-in lasts 30 days. Check it once so an expired one asks for the
  // OTP again instead of failing on the button.
  useEffect(() => {
    if (!customer.token) return;
    void getCustomerSession(customer.token).catch((err) => {
      if (isSignInError(err)) signOut();
    });
  }, [customer.token, signOut]);

  const ownStatus = snapshot?.entry ? `${snapshot.entry.id}:${snapshot.entry.status}` : "";
  useEffect(() => {
    if (!customer.token || !businessId || isPreview) return;
    let alive = true;
    void getCustomerHistory(businessId)
      .then((result) => {
        if (alive) setHistory(result.visits);
      })
      .catch(() => {
        if (alive) setHistory((current) => current ?? []);
      });
    return () => {
      alive = false;
    };
  }, [customer.token, businessId, isPreview, ownStatus]);

  // The same number may have made today's token on another phone.
  const today = history?.find((visit) => visit.day === snapshot?.day) ?? null;
  useEffect(() => {
    if (!today || !isActive(today.status) || today.entryId === entryId || adopted.current === today.entryId) return;
    adopted.current = today.entryId;
    rememberEntry(today.entryId);
  }, [today, entryId, rememberEntry]);

  const entry = snapshot?.entry ?? null;
  const latest = entry ?? (today && !isActive(today.status) ? today : null);
  const active = entry && isActive(entry.status) ? entry : null;
  const regenerate = !active && latest && canRegenerate(latest.status) ? latest : null;

  // Works while the page is open; SMS/WhatsApp from the server covers closed tabs.
  useEffect(() => {
    if (!active || !snapshot) return;
    const close = isCalled(active.status) || snapshot.ahead <= 1;
    const key = `${active.id}:${isCalled(active.status)}`;
    if (!close || notified.current === key) return;
    notified.current = key;
    try {
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification(isCalled(active.status) ? "It's your turn" : "Your turn is close", {
          body: isCalled(active.status)
            ? "Please go to the counter now."
            : "You are next. Please stay near the counter.",
        });
      }
    } catch {
      /* notifications are optional */
    }
  }, [active, snapshot]);

  const place = business ? storePlace(business) : "";
  const path = business
    ? `/q/${encodeURIComponent(business.storeCode || business.slug)}`
    : `/queue/${encodeURIComponent(slug)}`;
  usePageMeta({
    title: business
      ? `Join the queue at ${business.name}${place ? `, ${place}` : ""} | Silveri Connect`
      : "Queue | Silveri Connect",
    description: business
      ? `Live token and waiting position for ${business.name}${place ? ` in ${place}` : ""}. Join from your phone — no app needed.`
      : undefined,
    path,
    jsonLd: business
      ? localBusinessJsonLd({ name: business.name, url: path, address: business.address, phone: business.phone })
      : undefined,
  });

  const signIn = async (input: { phone: string; email: string; code: string; name: string }) => {
    if (isPreview) {
      setPreviewCode(input.code);
      setCustomer({ token: "", phone: input.phone });
    } else if (snapshot?.otp?.required) {
      const result = await verifyCustomerOtp({ ...input, businessId });
      saveCustomer(result.token, input.phone);
      setCustomer({ token: result.token, phone: input.phone });
      setName(result.name || input.name);
    } else {
      setCustomer({ token: "", phone: input.phone });
    }
    if (input.name) setName(input.name);
    setError("");
    setOpen(true);
  };

  const generate = async () => {
    // The ref stops a second tap before React has disabled the button; the
    // server also returns the same token for a repeated request.
    if (generateLock.current) return;
    generateLock.current = true;
    setGenerating(true);
    setError("");
    try {
      const result = await joinQueue(slug, {
        name: name || "Guest",
        phone: customer.phone,
        code: isPreview ? previewCode : "",
        customerId: isPreview ? "" : getCustomerId(),
        partySize,
      });
      if (result.customerToken) {
        saveCustomer(result.customerToken, customer.phone);
        setCustomer({ token: result.customerToken, phone: customer.phone });
      }
      if (result.customerId) saveCustomerId(result.customerId);
      rememberEntry(result.entry.id);
      await load(result.entry.id);
      try {
        if (typeof Notification !== "undefined" && Notification.permission === "default") {
          void Notification.requestPermission();
        }
      } catch {
        /* notifications are optional */
      }
    } catch (err) {
      if (isSignInError(err)) signOut();
      else if (isPreview) setOpen(false);
      setError(err instanceof Error ? err.message : "Could not make your token. Please try again.");
    } finally {
      generateLock.current = false;
      setGenerating(false);
    }
  };

  const leaveConfirmed = async () => {
    if (!entry) return;
    setConfirmLeaveOpen(false);
    setLeaving(true);
    setError("");
    try {
      await leaveQueue(slug, entry.id, isPreview ? "" : getCustomerId());
      if (isPreview) rememberEntry("");
      else await load(entry.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not leave the queue.");
    } finally {
      setLeaving(false);
    }
  };

  if (!snapshot || !business) {
    return (
      <ProductShell maxWidth="max-w-md" label="Queue">
        <div className="mx-auto w-full max-w-md">
          {!loadError ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center" role="status">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Checking the queue…</p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">
                {isFeatureDisabled(loadError) ? "Feature unavailable" : "Queue unavailable"}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">{loadError}</p>
              {isFeatureDisabled(loadError) ? (
                <p className="mt-2 text-[12px] font-medium text-amber-200">Ask the business to enable it.</p>
              ) : (
                <button
                  type="button"
                  onClick={() => void load(entryId)}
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

  const paused = !snapshot.open;

  return (
    <ProductShell maxWidth="max-w-md" label="Queue">
      <div className="mx-auto w-full max-w-md">
        <BusinessHeader
          store={business}
          outletPurpose="queue"
          actions={
            <ShareButton title={`${business.name} queue`} text={`Join the queue at ${business.name} from your phone.`} />
          }
        />

        {paused ? (
          <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-[12px] text-amber-200">
            The queue is paused right now. Please ask the staff.
          </p>
        ) : null}
        {error || loadError ? (
          <p role="alert" className="mt-3 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-[12px] text-red-300">
            {error || loadError}
          </p>
        ) : null}

        {!signedIn ? (
          <div className="mt-4">
            <MobileSignIn
              title="Get your token"
              hint="Enter your mobile number. It is used only for your token and turn updates."
              otpRequired={Boolean(snapshot.otp?.required)}
              otpEmail={!isPreview && Boolean(snapshot.otp?.email)}
              initialPhone={customer.phone}
              disabled={isPreview && paused}
              onRequestOtp={(phone, email) =>
                isPreview ? sendQueueOtp(slug, phone) : requestCustomerOtp({ phone, email, businessId })
              }
              onSubmit={signIn}
            />
          </div>
        ) : (
          <>
            <div className="mt-4 flex items-center justify-between gap-3 text-[12px] text-silver-400">
              <span>Mobile {maskPhone(customer.phone)}</span>
              <button type="button" onClick={signOut} className="min-h-[32px] font-semibold hover:text-amber-300">
                Change number
              </button>
            </div>

            <div className="mt-1 grid grid-cols-2 gap-2.5">
              <div className={clsx(BOX, "border-amber-500/35 bg-amber-500/[0.08]")} data-own-token>
                <p className={BOX_LABEL}>Your token number</p>
                <div className="flex min-h-[84px] w-full flex-1 flex-col items-center justify-center" aria-live="polite">
                  {active || regenerate ? (
                    <>
                      <p className={clsx(BOX_NUMBER, active ? "text-white" : "text-silver-500")}>
                        {(active ?? regenerate)?.token}
                      </p>
                      <p className="mt-1 text-[12px] font-semibold text-amber-200">
                        {statusText((active ?? regenerate)?.status ?? "")}
                      </p>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void generate()}
                      disabled={generating || paused}
                      className="inline-flex min-h-[52px] w-full items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-2 text-[13px] font-bold leading-tight text-ink-950 transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {generating ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                      Generate token number
                    </button>
                  )}
                </div>
                {regenerate ? (
                  <button
                    type="button"
                    onClick={() => void generate()}
                    disabled={generating || paused}
                    className="min-h-[32px] text-[11.5px] font-semibold text-amber-300 underline underline-offset-2 hover:text-amber-200 disabled:opacity-50"
                  >
                    Regenerate token number
                  </button>
                ) : null}
              </div>
              <div className={clsx(BOX, "border-white/10 bg-ink-900/80")} data-current-token>
                <p className={BOX_LABEL}>Current token number</p>
                <div className="flex min-h-[84px] flex-1 flex-col items-center justify-center" aria-live="polite">
                  <p className={clsx(BOX_NUMBER, "text-white")}>{snapshot.current?.token ?? "—"}</p>
                  <p className="mt-1 text-[12px] text-silver-500">
                    {snapshot.waiting === 1 ? "1 waiting" : `${snapshot.waiting} waiting`}
                  </p>
                </div>
              </div>
            </div>

            {active ? (
              <div className="mt-2.5 rounded-2xl border border-white/10 bg-ink-900/80 px-3.5 py-3 text-center text-[12.5px] text-silver-300">
                {isCalled(active.status) ? (
                  <p className="font-semibold text-emerald-200">It&apos;s your turn. Please go to the counter.</p>
                ) : (
                  <p>
                    {snapshot.ahead <= 1 ? (
                      <Bell className="mr-1.5 inline h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                    ) : null}
                    {snapshot.ahead <= 0
                      ? "You are next. Please stay near the counter."
                      : `${snapshot.ahead} ${snapshot.ahead === 1 ? "person is" : "people are"} ahead of you.`}
                    {snapshot.estimateMin ? ` About ${snapshot.estimateMin} min.` : ""}
                  </p>
                )}
                {isWaiting(active.status) ? (
                  <button
                    type="button"
                    onClick={() => setConfirmLeaveOpen(true)}
                    disabled={leaving}
                    className="mt-1 min-h-[32px] text-[12px] font-semibold text-silver-500 hover:text-rose-200 disabled:opacity-50"
                  >
                    {leaving ? "Leaving…" : "Leave queue"}
                  </button>
                ) : null}
              </div>
            ) : (
              <label className="mt-2.5 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-ink-900/80 px-3.5 py-2 text-[12px] font-semibold text-silver-300">
                Number of guests
                <select
                  value={partySize}
                  onChange={(event) => setPartySize(Number(event.target.value))}
                  className="min-h-[40px] rounded-lg border border-white/10 bg-ink-950 px-2.5 text-[13px] text-white focus:border-amber-500/50 focus:outline-none"
                >
                  {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
                    <option key={count} value={count}>{count}</option>
                  ))}
                </select>
              </label>
            )}

            {isPreview ? null : (
              <HistoryTable
                title="Your history here"
                columns={["Date", "Token no.", "Time", "Status"]}
                empty="No token yet at this place."
                rows={
                  customer.token
                    ? history?.map((visit) => ({
                        id: visit.entryId,
                        cells: [
                          historyDate(visit.joinedAt),
                          visit.token,
                          historyTime(visit.joinedAt),
                          visit.day !== snapshot.day && isActive(visit.status) ? "Closed" : statusText(visit.status),
                        ],
                      })) ?? null
                    : []
                }
              />
            )}
          </>
        )}

        {snapshot.previous.length > 0 ? (
          <p className="mt-4 text-center text-[12px] text-silver-500">
            Recently called:{" "}
            {snapshot.previous
              .slice(0, 4)
              .map((item) => `${item.token} (${statusText(item.status)})`)
              .join(", ")}
          </p>
        ) : null}

        <div className="mt-4 text-center">
          {isPreview || !customer.token ? null : (
            <a
              href={customerLink(getCustomerId())}
              className="mr-2 inline-flex min-h-[36px] items-center rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
            >
              My visits
            </a>
          )}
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
