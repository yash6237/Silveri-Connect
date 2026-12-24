import { useMemo, useState } from "react";
import clsx from "clsx";
import { CalendarClock, CheckCircle2, CreditCard, Loader2, Power, Save, TimerOff } from "lucide-react";
import {
  updateRestaurant,
  type PlanOption,
  type Restaurant,
} from "../../../lib/app-api";
import { findLinkedGroups, groupLabelsByBusiness } from "../../../lib/business-groups";
import type { PlanChoice, PlanDuration } from "../../../lib/plans";
import { FILTER_CONTROL, FilterSelect, ListLayout } from "../../ui/ListLayout";
import { StatCard } from "../../ui/StatCard";
import { PlanPicker } from "./PlanPicker";
import { LinkedBusinessEditor } from "./LinkedBusinessEditor";
import { BusinessLogo } from "../BusinessLogo";

type Draft = {
  plan: string;
  duration: PlanDuration | "";
  amount: string;
  startDate: string;
  endDate: string;
  status: "active" | "disabled";
};

const NO_FILTERS = { search: "", state: "all" };
const EXPIRING_DAYS = 30;

type PlanState = "active" | "expiring" | "expired";

/** Same rule as the list order: days left on the subscription. */
function planState(rest: Restaurant): PlanState {
  const left = rest.subscription?.daysLeft;
  if (typeof left !== "number") return "active";
  if (left < 0) return "expired";
  return left <= EXPIRING_DAYS ? "expiring" : "active";
}

function addMonths(iso: string, months: number): string {
  if (!iso || months <= 0) return "";
  const base = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return "";
  const day = base.getUTCDate();
  const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end.toISOString().slice(0, 10);
}

function draftOf(rest: Restaurant): Draft {
  return {
    plan: rest.subscription?.plan || "",
    duration: rest.subscription?.duration || "",
    amount: rest.subscription?.amount ? String(rest.subscription.amount) : "",
    startDate: rest.subscription?.startDate || "",
    endDate: rest.subscription?.endDate || "",
    status: rest.status === "disabled" ? "disabled" : "active",
  };
}

/**
 * Live subscriptions with inline edit. The client asked to change a current
 * plan from Plans & Subscriptions itself (not only All Business), and to make
 * clear *which* business is being edited when an owner has several stores.
 */
export function LiveSubscriptions({
  token,
  restaurants,
  plans,
  onUpdated,
  onToast,
}: {
  token: string;
  restaurants: Restaurant[];
  plans: PlanOption[];
  onUpdated: (next: Restaurant) => void;
  onToast: (message: string) => void;
}) {
  const [draft, setDraft] = useState(NO_FILTERS);
  const [applied, setApplied] = useState(NO_FILTERS);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const pageSize = 8;

  const linkedLabels = useMemo(
    () => groupLabelsByBusiness(findLinkedGroups(restaurants)),
    [restaurants]
  );

  const subscribed = useMemo(
    () => restaurants.filter((rest) => Boolean(rest.subscription?.plan)),
    [restaurants]
  );
  const countOf = (state: PlanState) => subscribed.filter((rest) => planState(rest) === state).length;

  const filtered = useMemo(() => {
    const q = applied.search.toLowerCase();
    return subscribed
      .filter((rest) => applied.state === "all" || planState(rest) === applied.state)
      .filter((rest) =>
        q
          ? [rest.name, rest.ownerName, rest.owner?.email, rest.city]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(q))
          : true
      )
      .sort((a, b) => (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0));
  }, [subscribed, applied]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages);
  const rows = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const draftFor = (rest: Restaurant): Draft =>
    drafts[rest.id] || {
      ...draftOf(rest),
    };

  const patch = (rest: Restaurant, next: Partial<Draft>) => {
    setDrafts((current) => ({ ...current, [rest.id]: { ...draftFor(rest), ...next } }));
  };

  const pickPlan = (rest: Restaurant, choice: PlanChoice | null) => {
    const current = draftFor(rest);
    const start = current.startDate || new Date().toISOString().slice(0, 10);
    patch(rest, {
      plan: choice?.plan || "",
      duration: choice?.duration || "",
      startDate: choice ? start : "",
      endDate: choice ? addMonths(start, choice.months) : "",
      amount: choice?.price ? String(choice.price) : current.amount,
    });
  };

  const save = async (rest: Restaurant) => {
    const draft = draftFor(rest);
    setSaving(rest.id);
    setError("");
    try {
      const updated = await updateRestaurant(token, rest.id, {
        plan: draft.plan,
        duration: draft.duration || undefined,
        amount: draft.plan ? Math.max(0, Number(draft.amount) || 0) : 0,
        startDate: draft.plan ? draft.startDate : "",
        endDate: draft.plan ? draft.endDate : "",
        status: draft.status,
      });
      onUpdated(updated);
      setDrafts((current) => {
        const next = { ...current };
        delete next[rest.id];
        return next;
      });
      onToast(`${rest.name} plan saved.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the plan.");
    } finally {
      setSaving("");
    }
  };

  const toggleStatus = async (rest: Restaurant) => {
    const draft = draftFor(rest);
    const nextStatus = draft.status === "disabled" ? "active" : "disabled";
    setSaving(rest.id);
    setError("");
    try {
      const updated = await updateRestaurant(token, rest.id, { status: nextStatus });
      onUpdated(updated);
      patch(rest, { status: nextStatus });
      onToast(`${rest.name} ${nextStatus === "disabled" ? "disabled" : "enabled"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not change the status.");
    } finally {
      setSaving("");
    }
  };

  return (
    <div className="space-y-4">
      <LinkedBusinessEditor
        token={token}
        restaurants={restaurants}
        plans={plans}
        onUpdated={onUpdated}
        onToast={onToast}
        onApplied={(ids) =>
          setDrafts((current) => {
            const next = { ...current };
            for (const id of ids) delete next[id];
            return next;
          })
        }
        compact
      />
      <ListLayout
        title="Live subscriptions"
        summary={`${filtered.length} of ${subscribed.length} shown · saving also records a payment entry`}
        cards={
          <>
            <StatCard label="Subscriptions" value={subscribed.length} icon={CreditCard} />
            <StatCard label="Active" value={countOf("active")} icon={CheckCircle2} tone="text-emerald-400" />
            <StatCard label={`Ends in ${EXPIRING_DAYS} days`} value={countOf("expiring")} icon={CalendarClock} />
            <StatCard label="Expired" value={countOf("expired")} icon={TimerOff} />
          </>
        }
        onApply={() => {
          setApplied({ ...draft, search: draft.search.trim() });
          setPage(1);
        }}
        onReset={() => {
          setDraft(NO_FILTERS);
          setApplied(NO_FILTERS);
          setPage(1);
        }}
        filters={
          <>
            <input
              value={draft.search}
              onChange={(event) => setDraft((value) => ({ ...value, search: event.target.value }))}
              placeholder="Search business, owner, email"
              aria-label="Search business, owner, email"
              className={`${FILTER_CONTROL} sm:w-56`}
            />
            <FilterSelect
              label="Plan status"
              value={draft.state}
              onChange={(value) => setDraft((current) => ({ ...current, state: value }))}
              options={[
                { value: "all", label: "All statuses" },
                { value: "active", label: "Active" },
                { value: "expiring", label: `Ends in ${EXPIRING_DAYS} days` },
                { value: "expired", label: "Expired" },
              ]}
            />
          </>
        }
        pagination={
          pages > 1 ? (
        <div className="flex items-center justify-between gap-2 text-[10.5px] text-silver-500">
          <span>
            {filtered.length} subscriptions · page {safePage} of {pages}
          </span>
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              disabled={safePage <= 1}
              className="min-h-[28px] rounded-md border border-white/12 px-2 font-semibold text-silver-300 disabled:opacity-40"
            >
              Prev
            </button>
            <button
              type="button"
              onClick={() => setPage((current) => Math.min(pages, current + 1))}
              disabled={safePage >= pages}
              className="min-h-[28px] rounded-md border border-white/12 px-2 font-semibold text-silver-300 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
          ) : null
        }
      >
      {error ? <p className="mt-2 text-[11px] text-red-300">{error}</p> : null}

      {rows.length === 0 ? (
        <p className="mt-3 text-[12px] text-silver-500">No subscriptions found.</p>
      ) : (
        <div className="mt-3 space-y-2">
          {rows.map((rest) => {
            const draft = draftFor(rest);
            const busy = saving === rest.id;
            return (
              <div
                key={rest.id}
                className="rounded-xl border border-white/[0.08] bg-ink-950/50 p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <BusinessLogo
                      logo={rest.logo}
                      name={rest.name}
                      className="h-8 w-8 shrink-0 rounded-lg border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-silver-200"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-semibold text-white">{rest.name}</p>
                      <p className="truncate text-[10.5px] text-silver-500">
                        {rest.ownerName || rest.owner?.email || "No owner"}
                        {linkedLabels[rest.id]?.length ? ` · Linked: ${linkedLabels[rest.id].join(", ")}` : ""}
                        {rest.subscription?.daysLeft !== null && rest.subscription?.daysLeft !== undefined
                          ? ` · ${rest.subscription.daysLeft} day(s) left`
                          : ""}
                      </p>
                    </div>
                  </div>
                  <span
                    className={clsx(
                      "rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold",
                      draft.status === "disabled"
                        ? "border-red-500/30 bg-red-500/10 text-red-300"
                        : rest.subscription?.status === "expired"
                          ? "border-red-500/30 bg-red-500/10 text-red-300"
                          : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                    )}
                  >
                    {draft.status === "disabled"
                      ? "Disabled"
                      : rest.subscription?.status === "expired"
                        ? "Expired"
                        : "Active"}
                  </span>
                </div>

                <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_1fr_1fr_auto]">
                  <label className="block">
                    <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Plan</span>
                    <PlanPicker
                      plans={plans}
                      plan={draft.plan}
                      duration={draft.duration}
                      onPick={(choice) => pickPlan(rest, choice)}
                      className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Amount</span>
                    <input
                      type="number"
                      min={0}
                      value={draft.amount}
                      onChange={(event) => patch(rest, { amount: event.target.value })}
                      className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Start</span>
                    <input
                      type="date"
                      value={draft.startDate}
                      onChange={(event) => patch(rest, { startDate: event.target.value })}
                      className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-1.5 text-[11px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">End</span>
                    <input
                      type="date"
                      value={draft.endDate}
                      onChange={(event) => patch(rest, { endDate: event.target.value })}
                      className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-1.5 text-[11px] text-white focus:border-amber-500/50 focus:outline-none"
                    />
                  </label>
                  <div className="flex items-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => void save(rest)}
                      disabled={busy}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
                    >
                      {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleStatus(rest)}
                      disabled={busy}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 px-2 text-[10.5px] font-semibold text-silver-300 transition hover:border-white/35 hover:text-white disabled:opacity-50"
                    >
                      <Power className="h-3 w-3" />
                      {draft.status === "disabled" ? "Enable" : "Disable"}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
      </ListLayout>
    </div>
  );
}
