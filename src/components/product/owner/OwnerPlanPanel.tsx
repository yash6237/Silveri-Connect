import { CreditCard, ShieldCheck } from "lucide-react";
import clsx from "clsx";
import type { Restaurant } from "../../../lib/app-api";

/**
 * Read-only view of the current subscription for the signed-in owner.
 * Plan changes are admin-only; this panel deliberately has no edit controls.
 */
export function OwnerPlanPanel({ restaurant }: { restaurant: Restaurant }) {
  const plan = restaurant.subscription;
  const status = restaurant.status === "disabled" ? "Disabled" : "Active";
  const days = plan?.daysLeft;

  return (
    <div className="mt-4 space-y-4">
      <section className="panel p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
              <CreditCard className="h-4 w-4 text-amber-400" aria-hidden="true" /> My plan
            </h2>
            <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
              Your current plan and dates. Only Silveri Connect admin can change these.
            </p>
          </div>
          <span
            className={clsx(
              "rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.08em]",
              status === "Active"
                ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-200"
                : "border-red-400/30 bg-red-400/10 text-red-200"
            )}
          >
            {status}
          </span>
        </div>

        <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Plan", value: plan?.planLabel || plan?.plan || "No plan set" },
            { label: "Amount", value: plan?.amount ? `₹${plan.amount}` : "—" },
            { label: "Start date", value: plan?.startDate || "—" },
            { label: "End date", value: plan?.endDate || "—" },
          ].map((item) => (
            <div key={item.label} className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
              <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                {item.label}
              </p>
              <p className="mt-1 truncate text-[13px] font-semibold text-white">{item.value}</p>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <p className="text-[11.5px] text-silver-400">
            {days === null || days === undefined
              ? "No plan dates recorded yet."
              : days < 0
                ? `Plan ended ${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} ago.`
                : days === 0
                  ? "Plan ends today."
                  : `${days} day${days === 1 ? "" : "s"} remaining.`}
            {plan?.inGrace ? ` Grace access ends in ${plan.graceDaysLeft ?? 0} day${plan.graceDaysLeft === 1 ? "" : "s"}.` : ""}
          </p>
        </div>
      </section>
    </div>
  );
}
