import { useMemo, useState } from "react";
import clsx from "clsx";
import { Loader2, Search, Save, Power } from "lucide-react";
import {
  updateRestaurant,
  type PlanOption,
  type Restaurant,
} from "../../../lib/app-api";
import { findLinkedGroups, groupLabelsByBusiness } from "../../../lib/business-groups";
import { LinkedBusinessEditor } from "./LinkedBusinessEditor";
import { BusinessLogo } from "../BusinessLogo";

type Draft = {
  plan: string;
  amount: string;
  startDate: string;
  endDate: string;
  status: "active" | "disabled";
};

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
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const pageSize = 8;

  const linkedLabels = useMemo(
    () => groupLabelsByBusiness(findLinkedGroups(restaurants)),
    [restaurants]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return restaurants
      .filter((rest) => Boolean(rest.subscription?.plan))
      .filter((rest) =>
        q
          ? [rest.name, rest.ownerName, rest.owner?.email, rest.city]
              .filter(Boolean)
              .some((value) => String(value).toLowerCase().includes(q))
          : true
      )
      .sort((a, b) => (a.subscription?.daysLeft ?? 0) - (b.subscription?.daysLeft ?? 0));
  }, [restaurants, search]);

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

  const pickPlan = (rest: Restaurant, planId: string) => {
    const plan = plans.find((item) => item.id === planId);
    const current = draftFor(rest);
    const start = current.startDate || new Date().toISOString().slice(0, 10);
    patch(rest, {
      plan: planId,
      startDate: planId ? start : "",
      endDate: plan ? addMonths(start, plan.months) : "",
      amount:
        plan && !current.amount ? String(plan.price || "") : current.amount,
    });
  };

  const save = async (rest: Restaurant) => {
    const draft = draftFor(rest);
    setSaving(rest.id);
    setError("");
    try {
      const updated = await updateRestaurant(token, rest.id, {
        plan: draft.plan,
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
    <section className="panel p-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
            Live subscriptions
          </h2>
          <p className="mt-0.5 text-[11px] text-silver-500">
            Choose a business and edit its plan, amount and dates right here. Saving also records a payment entry.
          </p>
        </div>
        <label className="relative min-w-[200px]">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500"
            aria-hidden="true"
          />
          <input
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setPage(1);
            }}
            placeholder="Search business, owner, email"
            className="min-h-[34px] w-full rounded-lg border border-white/10 bg-ink-950/70 pl-8 pr-2.5 text-[11.5px] text-white placeholder:text-silver-600 focus:border-white/30 focus:outline-none"
          />
        </label>
      </div>

      <div className="mt-4">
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
      </div>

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
                    <select
                      value={draft.plan}
                      onChange={(event) => pickPlan(rest, event.target.value)}
                      className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
                    >
                      <option value="">No plan</option>
                      {plans.map((plan) => (
                        <option key={plan.id} value={plan.id}>
                          {plan.label} ({plan.months} mo)
                        </option>
                      ))}
                    </select>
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

      {pages > 1 ? (
        <div className="mt-3 flex items-center justify-between gap-2 text-[10.5px] text-silver-500">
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
      ) : null}
    </section>
  );
}
