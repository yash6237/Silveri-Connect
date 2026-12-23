import { useCallback, useEffect, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  Clock,
  Gift,
  Loader2,
  MessageSquare,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  UtensilsCrossed,
} from "lucide-react";
import { getOwnerInsights, type OwnerInsights } from "../../../lib/app-api";
import { StatCard } from "../../ui/StatCard";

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

const GROUPS: Array<{ id: keyof OwnerInsights["cards"]; title: string; icon: typeof MessageSquare; cards: Array<[string, string]> }> = [
  { id: "review", title: "QR Review", icon: MessageSquare, cards: [["scans", "Scans"], ["positive", "Positive (3–5★)"], ["negative", "Negative (1–2★)"]] },
  { id: "menu", title: "Digital Menu", icon: UtensilsCrossed, cards: [["scans", "Scans"], ["items", "Menu items"]] },
  { id: "queue", title: "Waiting Queue", icon: Clock, cards: [["today", "Today's tokens"], ["waiting", "Waiting"], ["visited", "Visited today"], ["month", "Visitors this month"]] },
  { id: "rewards", title: "Digital Rewards", icon: Gift, cards: [["claims", "Requests"], ["approved", "Approved"], ["points", "Points given"]] },
];

/** The same card group for every product the business has. */
function CardGroups({ cards }: { cards: OwnerInsights["cards"] }) {
  const groups = GROUPS.filter((group) => cards[group.id]);
  return (
    <div className={clsx("grid gap-3", groups.length > 1 && "lg:grid-cols-2")}>
      {groups.map((group) => {
        const values = cards[group.id] as unknown as Record<string, number>;
        return (
          <section key={group.id} aria-label={group.title} className="rounded-2xl border border-white/10 bg-white/[0.02] p-3">
            <h3 className="flex items-center gap-1.5 text-[12.5px] font-semibold text-white">
              <group.icon className="h-4 w-4 text-amber-400" aria-hidden="true" /> {group.title}
            </h3>
            <div className={clsx("mt-2.5 grid grid-cols-2 gap-2", group.cards.length === 3 && "sm:grid-cols-3", group.cards.length === 4 && "sm:grid-cols-4")}>
              {group.cards.map(([key, label]) => (
                <StatCard key={key} label={label} value={values[key]} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}

/** Basic numbers only, for the single product page. */
export function ProductCards({ credential }: { credential: string }) {
  const [cards, setCards] = useState<OwnerInsights["cards"] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    getOwnerInsights(credential)
      .then((data) => setCards(data.cards))
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load the numbers."));
  }, [credential]);
  if (error) return <p role="alert" className="text-[12px] text-red-300">{error}</p>;
  return cards ? <CardGroups cards={cards} /> : null;
}

export function InsightsPanel({ credential, from, to }: { credential: string; from: string; to: string }) {
  const [data, setData] = useState<OwnerInsights | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  type UxRow = {
    key: string;
    label: string;
    icon: typeof MessageSquare;
    steps: { label: string; value: number }[];
    pct: number | null;
    pctLabel: string;
    note: string;
  };

  const load = useCallback(
    async (quiet = false) => {
      if (!quiet) setBusy(true);
      try {
        setData(await getOwnerInsights(credential, { from, to }));
        setError("");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not load today's insights.");
      } finally {
        if (!quiet) setBusy(false);
      }
    },
    [credential, from, to]
  );

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(true), 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const uxRows: UxRow[] = [];
  if (data?.ux?.review) {
    uxRows.push({
      key: "review",
      label: "QR review",
      icon: MessageSquare,
      steps: [
        { label: "Scans", value: data.ux.review.scans },
        { label: "Rated", value: data.ux.review.rated },
        { label: "Posted", value: data.ux.review.completed },
      ],
      pct: data.ux.review.completePct,
      pctLabel: "completed",
      note: "",
    });
  }
  if (data?.ux?.queue) {
    uxRows.push({
      key: "queue",
      label: "Waiting queue",
      icon: Clock,
      steps: [
        { label: "Joined", value: data.ux.queue.joined },
        { label: "Served", value: data.ux.queue.served },
      ],
      pct: data.ux.queue.servedPct,
      pctLabel: "served",
      note: data.ux.queue.left > 0 ? `${data.ux.queue.left} left before counter` : "",
    });
  }
  if (data?.ux?.menu) {
    uxRows.push({
      key: "menu",
      label: "Digital menu",
      icon: UtensilsCrossed,
      steps: [
        { label: "Opens", value: data.ux.menu.opens },
      ],
      pct: null,
      pctLabel: "",
      note: "",
    });
  }

  return (
    <section className="mt-4 space-y-3" aria-label="Product numbers">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
            My products
          </h2>
          <p className="mt-0.5 text-[10.5px] text-silver-500">Dates apply to Review, Menu scans and Rewards. The queue shows today and this month.</p>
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
          <CardGroups cards={data.cards} />

          {data.ux && (uxRows.length > 0 || data.ux.ease) ? (
            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-[12px] font-semibold text-white">User experience</h3>
                  <p className="mt-0.5 text-[10.5px] text-silver-500">
                    What guests did after opening your links · last {data.ux.rangeDays} days
                  </p>
                </div>
                {data.ux.ease?.easyPct != null ? (
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/25 bg-emerald-400/[0.08] px-2.5 py-1 text-[10.5px] font-semibold text-emerald-200">
                    <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                    {data.ux.ease.easyPct}% found it easy
                  </span>
                ) : null}
              </div>

              {uxRows.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {uxRows.map((row) => (
                    <div
                      key={row.key}
                      className="rounded-xl border border-white/[0.06] bg-ink-950/40 px-3 py-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                          <row.icon className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                          {row.label}
                          {row.note ? (
                            <span className="font-normal text-silver-500">· {row.note}</span>
                          ) : null}
                        </p>
                        {row.pctLabel ? (
                          <span className="rounded-lg border border-white/10 bg-white/[0.03] px-2 py-0.5 text-[10px] font-semibold text-silver-300">
                            {row.pct == null ? "No data yet" : `${row.pct}% ${row.pctLabel}`}
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10.5px] text-silver-400">
                        {row.steps.map((step, index) => (
                          <span key={step.label} className="inline-flex items-center gap-2">
                            {index > 0 ? (
                              <ArrowRight className="h-3 w-3 text-silver-600" aria-hidden="true" />
                            ) : null}
                            <span>
                              {step.label}{" "}
                              <strong className="font-semibold text-silver-200">{step.value}</strong>
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}

              {data.ux.ease ? (
                <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-white/[0.06] bg-ink-950/40 px-3 py-2 text-[10.5px] text-silver-400">
                  <span className="font-semibold text-white">Was it easy?</span>
                  {data.ux.ease.total > 0 ? (
                    <>
                      <span className="inline-flex items-center gap-1 text-emerald-200">
                        <ThumbsUp className="h-3 w-3" aria-hidden="true" /> Easy {data.ux.ease.easy}
                      </span>
                      <span className="inline-flex items-center gap-1 text-silver-300">
                        <ThumbsDown className="h-3 w-3" aria-hidden="true" /> Not easy{" "}
                        {data.ux.ease.hard}
                      </span>
                    </>
                  ) : (
                    <span>No guest answers yet.</span>
                  )}
                </div>
              ) : null}
            </div>
          ) : null}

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
