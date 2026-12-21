import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import { AlertTriangle, Check, Clock, Gift, Loader2, Minus, RefreshCw, Users } from "lucide-react";
import { getOwnerInsights, type OwnerInsights } from "../../../lib/app-api";
import { PRODUCT_LABEL, normaliseProduct, type ProductKey } from "../../../lib/entitlements";
import { StatCard } from "../../ui/StatCard";

function stateIcon(state: string) {
  if (state === "complete") return <Check className="h-3 w-3" aria-hidden="true" />;
  if (state === "pending") return <Clock className="h-3 w-3" aria-hidden="true" />;
  if (state === "attention") return <AlertTriangle className="h-3 w-3" aria-hidden="true" />;
  return <Minus className="h-3 w-3" aria-hidden="true" />;
}

function stateTone(state: string): string {
  if (state === "complete") return "border-emerald-400/30 bg-emerald-400/[0.08] text-emerald-300";
  if (state === "pending") return "border-amber-400/30 bg-amber-400/[0.08] text-amber-300";
  if (state === "attention") return "border-rose-400/30 bg-rose-400/[0.08] text-rose-300";
  return "border-white/10 bg-white/[0.03] text-silver-500";
}

function when(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function InsightsPanel({ credential }: { credential: string }) {
  const [data, setData] = useState<OwnerInsights | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy(true);
      try {
        setData(await getOwnerInsights(credential));
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load today's insights.");
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [credential]
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const products = data?.products ?? [];
  const hasQueue = products.includes("queue");
  const hasRewards = products.includes("rewards");
  const cards = [
    ...(hasQueue
      ? [
          { label: "Visits today", value: data?.today.visits ?? 0, icon: Users },
          { label: "Current waiting", value: data?.today.waiting ?? 0, icon: Clock },
          { label: "Tokens served today", value: data?.today.served ?? 0, icon: Check },
        ]
      : []),
    ...(hasRewards
      ? [
          { label: "Rewards pending approval", value: data?.today.rewardsPending ?? 0, icon: Gift },
          { label: "Points issued today", value: data?.today.pointsIssued ?? 0, icon: Gift },
        ]
      : []),
    ...products
      .filter((product) => product !== "queue" && product !== "rewards")
      .map((product) => ({
        label: `${PRODUCT_LABEL[normaliseProduct(product) as ProductKey] || product} scans today`,
        value: data?.today.scansByProduct[product] ?? 0,
        icon: RefreshCw,
      })),
  ];

  return (
    <section className="mt-4 space-y-3" aria-label="Today's insights">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
            Today
          </h2>
          <p className="mt-0.5 text-[10.5px] text-silver-500">Live from your store data</p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/10 px-2.5 text-[10px] font-semibold text-silver-300 hover:text-amber-300 disabled:opacity-50"
        >
          <RefreshCw className={clsx("h-3 w-3", busy && "animate-spin")} aria-hidden="true" /> Refresh
        </button>
      </div>

      {busy && !data ? (
        <div className="grid place-items-center rounded-2xl border border-white/10 py-10" role="status">
          <Loader2 className="h-5 w-5 animate-spin text-amber-300" aria-hidden="true" />
        </div>
      ) : null}
      {error ? (
        <div className="rounded-xl border border-rose-400/25 bg-rose-400/[0.07] p-3 text-[11px] text-rose-100">
          {error}
        </div>
      ) : null}

      {data ? (
        <>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map((card) => (
              <StatCard
                key={card.label}
                label={card.label}
                value={card.value}
                icon={card.icon}
                loading={busy}
                error={error}
                empty="0"
              />
            ))}
          </div>
          {cards.length === 0 ? (
            <p className="rounded-xl border border-white/10 px-3 py-2.5 text-[11px] text-silver-500">
              No enabled product has live counters yet.
            </p>
          ) : null}

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h3 className="text-[12px] font-semibold text-white">Setup checklist</h3>
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {data.checklist.map((item) => (
                <li
                  key={item.id}
                  className={clsx(
                    "flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-[10.5px]",
                    stateTone(item.state)
                  )}
                >
                  {stateIcon(item.state)} {item.label}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <h3 className="text-[12px] font-semibold text-white">Recent activity</h3>
            {data.activity.length === 0 ? (
              <p className="mt-2 text-[11px] text-silver-500">No queue or reward activity yet.</p>
            ) : (
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-[10.5px]">
                  <thead className="text-silver-500">
                    <tr>
                      <th className="py-1 pr-3 font-medium">Customer</th>
                      <th className="py-1 pr-3 font-medium">Action</th>
                      <th className="py-1 pr-3 font-medium">Reference</th>
                      <th className="py-1 pr-3 font-medium">Status</th>
                      <th className="py-1 font-medium">Time</th>
                    </tr>
                  </thead>
                  <tbody className="text-silver-300">
                    {data.activity.map((row) => (
                      <tr key={`${row.type}-${row.id}`} className="border-t border-white/[0.06]">
                        <td className="py-1.5 pr-3">{row.customer || "—"}</td>
                        <td className="py-1.5 pr-3">{row.action}</td>
                        <td className="py-1.5 pr-3">{row.ref}</td>
                        <td className="py-1.5 pr-3">{row.status}</td>
                        <td className="py-1.5">{when(row.at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      ) : null}
    </section>
  );
}
