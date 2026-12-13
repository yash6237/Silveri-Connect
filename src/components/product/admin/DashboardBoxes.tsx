import clsx from "clsx";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  Check,
  Mail,
  MessageSquare,
  PowerOff,
  QrCode,
  ScanLine,
  ListOrdered,
  UtensilsCrossed,
  XCircle,
} from "lucide-react";
import type { AdminOverview, Restaurant } from "../../../lib/app-api";

/** Anything at or below this many days counts as "about to expire". */
export const EXPIRY_WINDOW_DAYS = 20;
/** Inside this window the badge turns red instead of amber. */
export const EXPIRY_URGENT_DAYS = 15;

type Props = {
  restaurants: Restaurant[];
  overview: AdminOverview | null;
  onOpen: (business: Restaurant) => void;
  onRenew: (business: Restaurant) => void;
  onRemind: (business: Restaurant, status: "soon" | "expired") => void;
};

function Kpi({
  label,
  value,
  icon: Icon,
  tone,
  hint,
}: {
  label: string;
  value: number | string;
  icon: typeof Building2;
  tone?: string;
  hint?: string;
}) {
  return (
    <div className="rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
      <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
        <Icon className={clsx("h-3.5 w-3.5", tone || "text-amber-400")} aria-hidden="true" />
        <span className="truncate">{label}</span>
      </div>
      <p className="mt-1.5 font-display text-2xl font-semibold text-white">{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-silver-600">{hint}</p> : null}
    </div>
  );
}

function DaysBadge({ days }: { days: number }) {
  const urgent = days <= EXPIRY_URGENT_DAYS;
  return (
    <span
      className={clsx(
        "inline-flex shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
        days < 0
          ? "border-red-500/30 bg-red-500/10 text-red-300"
          : urgent
            ? "border-red-500/30 bg-red-500/10 text-red-300"
            : "border-amber-500/30 bg-amber-500/10 text-amber-300"
      )}
    >
      {days < 0
        ? `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`
        : days === 0
          ? "Expires today"
          : `${days} day${days === 1 ? "" : "s"} left`}
    </span>
  );
}

function BusinessRow({
  business,
  status,
  onOpen,
  onRenew,
  onRemind,
}: {
  business: Restaurant;
  status: "soon" | "expired";
  onOpen: () => void;
  onRenew: () => void;
  onRemind: () => void;
}) {
  const sub = business.subscription;
  return (
    <li className="flex flex-wrap items-center gap-2 rounded-xl border border-white/[0.08] bg-ink-950/50 px-3 py-2.5">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 text-left">
        <p className="truncate text-[12.5px] font-medium text-white">{business.name}</p>
        <p className="truncate text-[10.5px] text-silver-500">
          {sub?.planLabel || "No plan"}
          {sub?.endDate ? ` · ends ${sub.endDate}` : ""}
          {business.owner?.email ? ` · ${business.owner.email}` : ""}
        </p>
      </button>
      {typeof sub?.daysLeft === "number" ? <DaysBadge days={sub.daysLeft} /> : null}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={onRemind}
          className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 px-2.5 text-[10.5px] font-semibold text-silver-200 transition hover:border-amber-500/40 hover:text-amber-200"
        >
          <Mail className="h-3 w-3" aria-hidden="true" />
          Send mail
        </button>
        <button
          type="button"
          onClick={onRenew}
          className="inline-flex min-h-[30px] items-center rounded-lg bg-amber-500 px-2.5 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          Renew
        </button>
      </div>
      <span className="sr-only">{status === "expired" ? "Plan expired" : "Plan expiring"}</span>
    </li>
  );
}

export function DashboardBoxes({ restaurants, overview, onOpen, onRenew, onRemind }: Props) {
  const counts = {
    total: restaurants.length,
    active: 0,
    expiring: 0,
    expired: 0,
    disabled: 0,
    menu: 0,
    queue: 0,
  };

  for (const rest of restaurants) {
    if (rest.status === "disabled") counts.disabled += 1;
    else if (rest.subscription?.status === "expired") counts.expired += 1;
    else if (rest.subscription?.status === "active") {
      counts.active += 1;
      const days = rest.subscription.daysLeft;
      if (typeof days === "number" && days <= EXPIRY_WINDOW_DAYS) counts.expiring += 1;
    }
    if (rest.modules?.menu) counts.menu += 1;
    if (rest.modules?.queue) counts.queue += 1;
  }

  const expiring = restaurants
    .filter(
      (rest) =>
        rest.status !== "disabled" &&
        rest.subscription?.status === "active" &&
        typeof rest.subscription.daysLeft === "number" &&
        (rest.subscription.daysLeft as number) <= EXPIRY_WINDOW_DAYS
    )
    .sort((a, b) => (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0));

  const expired = restaurants
    .filter((rest) => rest.status !== "disabled" && rest.subscription?.status === "expired")
    .sort((a, b) => (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0));

  const scans = overview?.totals.scans ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="Businesses" value={counts.total} icon={Building2} />
        <Kpi label="Active" value={counts.active} icon={Check} tone="text-emerald-400" />
        <Kpi
          label="About to expire"
          value={counts.expiring}
          icon={AlertTriangle}
          tone="text-amber-400"
          hint={`${EXPIRY_WINDOW_DAYS} days or less`}
        />
        <Kpi label="Expired" value={counts.expired} icon={XCircle} tone="text-red-400" />
        <Kpi label="Disabled" value={counts.disabled} icon={PowerOff} tone="text-silver-400" />
      </div>

      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
        <Kpi label="QR codes" value={overview?.qrCodes ?? 0} icon={QrCode} />
        <Kpi label="QR scans" value={scans} icon={ScanLine} />
        <Kpi label="Reviews" value={overview?.feedback ?? 0} icon={MessageSquare} />
        <Kpi label="Digital menu" value={counts.menu} icon={UtensilsCrossed} />
        <Kpi label="Waiting queue" value={counts.queue} icon={ListOrdered} />
      </div>

      {expiring.length || expired.length ? (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {expiring.length ? (
            <section className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                  About to expire
                </h2>
                <span className="text-[10.5px] text-silver-600">{expiring.length} businesses</span>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {expiring.slice(0, 8).map((rest) => (
                  <BusinessRow
                    key={rest.id}
                    business={rest}
                    status="soon"
                    onOpen={() => onOpen(rest)}
                    onRenew={() => onRenew(rest)}
                    onRemind={() => onRemind(rest, "soon")}
                  />
                ))}
              </ul>
              {expiring.length > 8 ? (
                <p className="mt-2 text-[10.5px] text-silver-600">
                  Showing 8 of {expiring.length}. Open All Business for the rest.
                </p>
              ) : null}
            </section>
          ) : null}

          {expired.length ? (
            <section className="panel p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-[12.5px] font-semibold uppercase tracking-[0.14em] text-red-300">
                  <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                  Expired plans
                </h2>
                <span className="text-[10.5px] text-silver-600">{expired.length} businesses</span>
              </div>
              <ul className="mt-2.5 space-y-1.5">
                {expired.slice(0, 8).map((rest) => (
                  <BusinessRow
                    key={rest.id}
                    business={rest}
                    status="expired"
                    onOpen={() => onOpen(rest)}
                    onRenew={() => onRenew(rest)}
                    onRemind={() => onRemind(rest, "expired")}
                  />
                ))}
              </ul>
              {expired.length > 8 ? (
                <p className="mt-2 text-[10.5px] text-silver-600">
                  Showing 8 of {expired.length}. Open All Business for the rest.
                </p>
              ) : null}
            </section>
          ) : null}
        </div>
      ) : (
        <section className="panel flex items-center gap-2 p-4 text-[11.5px] text-silver-400">
          <BarChart3 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          Koi plan expiry window me nahi hai. Sab active businesses theek chal rahe hain.
        </section>
      )}
    </div>
  );
}
