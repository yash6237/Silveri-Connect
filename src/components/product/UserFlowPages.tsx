/**
 * Phase H page specs (all ten, so production and the admin previews share one
 * vocabulary):
 *
 *  1 Customer home /u/:businessId — branding + only bought feature cards;
 *    primary CTA: open a bought flow; access: customer session; API: customer/access.
 *  2 QR review /review/:slug — frozen rating flow; CTA: submit rating; optional
 *    login; API: public/review + events.
 *  3 Digital menu /menu/:slug — browse sections; CTA: view item; public read;
 *    API: public/menu.
 *  4 Queue join /queue/:slug — verify mobile, join; CTA: join queue; login;
 *    API: public/queue/*.
 *  5 Queue status /queue/:slug/status — own token + live position; CTA: open
 *    status; login; API: customer/history + public/queue/status.
 *  6 Visit history /customer/history — own tokens; CTA: view token; login;
 *    API: customer/history.
 *  7 Take Reward /reward/:slug — OTP + QR/claim; CTA: claim; login; API: reward/*.
 *  8 Reward wallet /reward/wallet — points + claims; CTA: refresh; login;
 *    API: public/reward/me.
 *  9 Unavailable /unavailable/:product — locked state; CTA: ask business to
 *    upgrade; public; API: customer/access (no feature leak).
 * 10 Thank you /thanks/:type — confirmation; CTA: next step; login where
 *    relevant; API: none.
 *
 * Client counterparts are rendered from the same `scopeFromFeatures` engine in
 * OwnerPage and /internal/access/client/<combo>; user previews use this file.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Check,
  ClipboardList,
  Gift,
  Loader2,
  Lock,
  QrCode,
  RefreshCw,
  Sparkles,
  UtensilsCrossed,
  Users,
  Wallet,
} from "lucide-react";
import {
  CUSTOMER_TOKEN_KEY,
  getCustomerAccess,
  getCustomerHistory,
  getQueueStatus,
  type CustomerVisit,
} from "../../lib/app-api";
import {
  PRODUCT_LABEL,
  scopeFromFeatures,
  type ProductKey,
} from "../../lib/entitlements";
import { ProductShell } from "./ProductShell";
import { BusinessLogo } from "./BusinessLogo";
import { FeatureGate } from "../ui/FeatureGate";

function readToken(): string {
  try {
    return localStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

function SignIn({ title }: { title: string }) {
  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <div className="flex items-center gap-2">
        <Lock className="h-4 w-4 text-amber-300" aria-hidden="true" />
        <h2 className="text-[13px] font-semibold text-white">{title}</h2>
      </div>
      <p className="mt-2 text-[11.5px] leading-relaxed text-silver-400">
        Sign in once with your mobile number to see only the features this business has enabled.
      </p>
      <a
        href="/user/login"
        className="mt-3 inline-flex min-h-[38px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300"
      >
        Sign in <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </a>
    </section>
  );
}

function Card({
  title,
  text,
  href,
  icon,
  tone = "amber",
}: {
  title: string;
  text: string;
  href: string;
  icon: ReactNode;
  tone?: "amber" | "emerald";
}) {
  return (
    <a
      href={href}
      className={clsx(
        "group flex items-start gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5",
        tone === "emerald"
          ? "border-emerald-400/20 bg-emerald-400/[0.05] hover:border-emerald-400/40"
          : "border-white/10 bg-white/[0.03] hover:border-amber-400/40"
      )}
    >
      <span className={clsx("mt-0.5", tone === "emerald" ? "text-emerald-300" : "text-amber-300")}>
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2">
          <span className="text-[12.5px] font-semibold text-white">{title}</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0 text-silver-500 transition group-hover:text-amber-300" aria-hidden="true" />
        </span>
        <span className="mt-1 block text-[10.5px] leading-relaxed text-silver-400">{text}</span>
      </span>
    </a>
  );
}

function CustomerHome({ businessId }: { businessId: string }) {
  const [token] = useState(() => readToken());
  const [access, setAccess] = useState<{
    businessName: string;
    slug: string;
    logo?: string;
    scope: Record<string, boolean>;
    products: string[];
  } | null>(null);
  const [busy, setBusy] = useState(Boolean(token));
  const [error, setError] = useState("");

  useEffect(() => {
    if (!token) return;
    let alive = true;
    setBusy(true);
    getCustomerAccess(token, businessId)
      .then((data) => {
        if (alive) setAccess(data);
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "Could not load this business.");
      })
      .finally(() => {
        if (alive) setBusy(false);
      });
    return () => {
      alive = false;
    };
  }, [token, businessId]);

  const scope = access ? scopeFromFeatures(access.products) : null;
  const slug = access?.slug || "";

  return (
    <ProductShell label="Customer home" maxWidth="max-w-2xl">
      <div className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2">
            {access?.logo ? (
              <BusinessLogo
                logo={access.logo}
                name={access.businessName}
                className="h-9 w-9 rounded-xl border border-white/10 bg-white/[0.04] text-[11px] font-bold uppercase text-amber-200"
              />
            ) : (
              <Sparkles className="h-5 w-5 text-amber-300" aria-hidden="true" />
            )}
            <h1 className="font-display text-xl font-semibold text-white">
              {access?.businessName || "Your business"}
            </h1>
          </div>
          <p className="mt-2 text-[12px] text-silver-400">
            Everything you can use here is included in this store&apos;s plan.
          </p>
        </div>
        {!token ? <SignIn title="Customer home" /> : null}
        {busy ? (
          <div className="grid place-items-center rounded-2xl border border-white/10 py-12" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" aria-hidden="true" />
          </div>
        ) : null}
        {error ? (
          <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-3 text-[11.5px] text-rose-100">
            {error}
          </div>
        ) : null}
        {scope ? (
          <div className="grid gap-2 sm:grid-cols-2">
            <FeatureGate product="review" scope={scope}>
              {slug ? (
                <Card
                  title="QR Review"
                  text="Rate your visit. Low ratings stay private to the business."
                  href={`/review/${encodeURIComponent(slug)}`}
                  icon={<QrCode className="h-4 w-4" aria-hidden="true" />}
                />
              ) : null}
            </FeatureGate>
            <FeatureGate product="menu" scope={scope}>
              {slug ? (
                <Card
                  title="Digital Menu"
                  text="Browse categories and items from this store."
                  href={`/menu/${encodeURIComponent(slug)}`}
                  icon={<UtensilsCrossed className="h-4 w-4" aria-hidden="true" />}
                />
              ) : null}
            </FeatureGate>
            {scope.queue && slug ? (
              <Card
                title="Waiting Queue"
                text="Join the queue and follow your live token."
                href={`/queue/${encodeURIComponent(slug)}`}
                icon={<Users className="h-4 w-4" aria-hidden="true" />}
                tone="emerald"
              />
            ) : null}
            {scope.rewards && slug ? (
              <Card
                title="Digital Reward"
                text="Claim a reward and check your points."
                href={`/reward/${encodeURIComponent(slug)}`}
                icon={<Gift className="h-4 w-4" aria-hidden="true" />}
                tone="emerald"
              />
            ) : null}
            {scope.rewards ? (
              <Card
                title="My wallet"
                text="Approved points and past claims."
                href="/reward/wallet"
                icon={<Wallet className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}
            {scope.queue ? (
              <Card
                title="Queue status"
                text="Your current token and people ahead."
                href={`/queue/${encodeURIComponent(slug)}/status`}
                icon={<ClipboardList className="h-4 w-4" aria-hidden="true" />}
              />
            ) : null}
          </div>
        ) : null}
        {access && !access.products.length ? (
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <p className="text-[12px] text-silver-300">No customer features are enabled for this store yet.</p>
            <a href="/unavailable/all" className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
              Learn more <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        ) : null}
      </div>
    </ProductShell>
  );
}

function isActive(status: string): boolean {
  return ["booked", "waiting", "notified", "serving"].includes(status);
}

function QueueStatus({ slug }: { slug: string }) {
  const [token] = useState(() => readToken());
  const [visits, setVisits] = useState<CustomerVisit[]>([]);
  const [snapshot, setSnapshot] = useState<Awaited<ReturnType<typeof getQueueStatus>> | null>(null);
  const [busy, setBusy] = useState(Boolean(token));
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!token) return;
    try {
      const [history, live] = await Promise.all([
        getCustomerHistory(),
        slug ? getQueueStatus(slug, "") : Promise.resolve(null),
      ]);
      setVisits(history.visits);
      setSnapshot(live);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your queue status.");
    } finally {
      setBusy(false);
    }
  }, [token, slug]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 5000);
    return () => window.clearInterval(timer);
  }, [load]);

  const current = visits.find(
    (visit) => isActive(visit.status) && (!slug || visit.slug === slug || visit.storeCode === slug)
  );
  const statusLabel = current?.statusLabel || current?.status || "";

  return (
    <ProductShell label="Queue status" maxWidth="max-w-xl">
      <div className="space-y-4">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-amber-300" aria-hidden="true" />
            <h1 className="font-display text-xl font-semibold text-white">Your queue status</h1>
          </div>
          <p className="mt-2 text-[12px] text-silver-400">This refreshes automatically while the page is open.</p>
        </div>
        {!token ? <SignIn title="Sign in to see your token" /> : null}
        {error ? (
          <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-3 text-[11.5px] text-rose-100">
            {error}
          </div>
        ) : null}
        {busy ? (
          <div className="grid place-items-center rounded-2xl border border-white/10 py-12" role="status">
            <Loader2 className="h-6 w-6 animate-spin text-amber-300" aria-hidden="true" />
          </div>
        ) : null}
        {current ? (
          <section className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.06] p-5 text-center">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/90">Your token</p>
            <p className="mt-1 font-display text-4xl font-bold text-white">{current.token}</p>
            <p className="mt-2 text-[12px] text-silver-200">{statusLabel}</p>
            {snapshot ? (
              <p className="mt-1 text-[11px] text-silver-400">
                {snapshot.waiting} waiting · {snapshot.ahead} ahead · estimated {snapshot.estimateMin ?? "—"} min
              </p>
            ) : null}
            <button
              type="button"
              onClick={() => void load()}
              className="mt-3 inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[10.5px] font-semibold text-silver-200 hover:text-amber-300"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" /> Refresh
            </button>
          </section>
        ) : token && !busy ? (
          <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
            <p className="text-[12px] text-silver-300">You don&apos;t have an active queue token right now.</p>
            <a
              href={slug ? `/queue/${encodeURIComponent(slug)}` : "/customer/history"}
              className="mt-3 inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300"
            >
              {slug ? "Join the queue" : "View history"} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </section>
        ) : null}
      </div>
    </ProductShell>
  );
}

function Unavailable({ product }: { product: string }) {
  const key = (product === "reward" ? "rewards" : product) as ProductKey;
  const label = PRODUCT_LABEL[key] || "This feature";
  return (
    <ProductShell label="Unavailable" maxWidth="max-w-xl">
      <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-6 text-center">
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-ink-950/60">
          <Lock className="h-4 w-4 text-amber-300" aria-hidden="true" />
        </div>
        <h1 className="mt-3 font-display text-lg font-semibold text-white">{label} is not available</h1>
        <p className="mx-auto mt-2 max-w-sm text-[11.5px] leading-relaxed text-silver-400">
          This business has not enabled {label}. Ask them to upgrade their plan if you need it.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <a href="/user/login" className="inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300">
            Sign in <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
          <a href="/" className="inline-flex min-h-[36px] items-center rounded-lg border border-white/15 px-4 text-[11px] font-semibold text-silver-200 hover:text-amber-300">
            Back to site
          </a>
        </div>
      </div>
    </ProductShell>
  );
}

const THANKS: Record<string, { title: string; text: string; href: string; cta: string; icon: ReactNode }> = {
  review: {
    title: "Thanks for your review",
    text: "Your rating has been recorded. Private feedback goes only to the business.",
    href: "/",
    cta: "Back to site",
    icon: <Check className="h-5 w-5" aria-hidden="true" />,
  },
  queue: {
    title: "You're in the queue",
    text: "Keep this page open or check back for your live token and position.",
    href: "/customer/history",
    cta: "View my tokens",
    icon: <Users className="h-5 w-5" aria-hidden="true" />,
  },
  reward: {
    title: "Claim submitted",
    text: "The business will review it. Points appear in your wallet after approval.",
    href: "/reward/wallet",
    cta: "Open my wallet",
    icon: <Gift className="h-5 w-5" aria-hidden="true" />,
  },
  feedback: {
    title: "Feedback sent",
    text: "Low ratings stay private between you and the business.",
    href: "/customer/history",
    cta: "View history",
    icon: <Check className="h-5 w-5" aria-hidden="true" />,
  },
};

function Thanks({ type }: { type: string }) {
  const content = THANKS[type] || THANKS.review;
  return (
    <ProductShell label="Thank you" maxWidth="max-w-xl">
      <div className="rounded-2xl border border-emerald-400/20 bg-emerald-400/[0.06] p-6 text-center">
        <div className="mx-auto grid h-10 w-10 place-items-center rounded-xl border border-emerald-400/30 text-emerald-300">
          {content.icon}
        </div>
        <h1 className="mt-3 font-display text-lg font-semibold text-white">{content.title}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[11.5px] leading-relaxed text-emerald-100/80">{content.text}</p>
        <a
          href={content.href}
          className="mt-4 inline-flex min-h-[36px] items-center gap-2 rounded-lg bg-amber-400 px-4 text-[11px] font-bold text-ink-950 hover:bg-amber-300"
        >
          {content.cta} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>
    </ProductShell>
  );
}

export function UserFlowPage({
  kind,
  businessId = "",
  slug = "",
  product = "",
  type = "",
}: {
  kind: "customer-home" | "queue-status" | "unavailable" | "thanks";
  businessId?: string;
  slug?: string;
  product?: string;
  type?: string;
}) {
  if (kind === "customer-home") return <CustomerHome businessId={businessId} />;
  if (kind === "queue-status") return <QueueStatus slug={slug} />;
  if (kind === "unavailable") return <Unavailable product={product} />;
  return <Thanks type={type} />;
}
