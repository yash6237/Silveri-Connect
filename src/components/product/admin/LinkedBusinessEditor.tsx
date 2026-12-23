import { useEffect, useMemo, useState } from "react";
import { Loader2, Save } from "lucide-react";
import {
  bulkUpdateRestaurants,
  type LinkedBusinessPatch,
  type PlanOption,
  type Restaurant,
} from "../../../lib/app-api";
import { findLinkedGroups } from "../../../lib/business-groups";
import { planChoices, planMonths, type PlanChoice, type PlanDuration } from "../../../lib/plans";
import { PlanPicker } from "./PlanPicker";
import { LinkedBusinesses } from "./LinkedBusinesses";

function addMonths(iso: string, months: number): string {
  if (!iso || months <= 0) return "";
  const base = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) return "";
  const end = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, 1)
  );
  const lastDay = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)
  ).getUTCDate();
  end.setUTCDate(Math.min(base.getUTCDate(), lastDay));
  return end.toISOString().slice(0, 10);
}

/**
 * Admin-only selector for owners with several businesses. The admin ticks the
 * exact businesses to change, then applies one plan or status to that subset.
 * Nothing here is visible to owners and no rating flow is touched.
 */
export function LinkedBusinessEditor({
  token,
  restaurants,
  plans,
  onUpdated,
  onToast,
  onApplied,
  compact = false,
}: {
  token: string;
  restaurants: Restaurant[];
  plans: PlanOption[];
  onUpdated: (next: Restaurant) => void;
  onToast: (message: string) => void;
  onApplied?: (ids: string[]) => void;
  compact?: boolean;
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkPlan, setBulkPlan] = useState("");
  const [bulkDuration, setBulkDuration] = useState<PlanDuration | "">("");
  const [bulkAmount, setBulkAmount] = useState("");
  const [bulkStart, setBulkStart] = useState("");
  const [bulkEnd, setBulkEnd] = useState("");
  const [bulkBusy, setBulkBusy] = useState("");
  const [moduleDraft, setModuleDraft] = useState({ review: true, menu: false, queue: false, rewards: false });
  const [error, setError] = useState("");

  const groups = useMemo(() => findLinkedGroups(restaurants), [restaurants]);

  // Module switches start from the first selected business so an admin can
  // see the current state and flip only what needs changing.
  useEffect(() => {
    const first = restaurants.find((item) => item.id === selectedIds[0]);
    if (!first) return;
    setModuleDraft({
      review: Boolean(first.modules?.review),
      menu: Boolean(first.modules?.menu),
      queue: Boolean(first.modules?.queue),
      rewards: Boolean(first.modules?.rewards) || (first.features || []).includes("rewards"),
    });
  }, [restaurants, selectedIds]);

  useEffect(() => {
    if (bulkPlan || plans.length === 0) return;
    const first = plans.filter((plan) => plan.active).flatMap(planChoices)[0];
    if (!first) return;
    const start = new Date().toISOString().slice(0, 10);
    setBulkPlan(first.plan);
    setBulkDuration(first.duration);
    setBulkAmount(String(first.price || ""));
    setBulkStart(start);
    setBulkEnd(addMonths(start, first.months));
  }, [plans, bulkPlan]);

  const toggleSelected = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((value) => value !== id) : [...current, id]
    );
  };

  const selectGroup = (ids: string[], selected: boolean) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      for (const id of ids) {
        if (selected) next.add(id);
        else next.delete(id);
      }
      return Array.from(next);
    });
  };

  const pickBulkPlan = (choice: PlanChoice | null) => {
    const start = bulkStart || new Date().toISOString().slice(0, 10);
    setBulkPlan(choice?.plan || "");
    setBulkDuration(choice?.duration || "");
    setBulkStart(start);
    setBulkEnd(choice ? addMonths(start, choice.months) : "");
    if (choice) setBulkAmount(String(choice.price || ""));
  };

  const applyBulk = async (update: LinkedBusinessPatch, label: string) => {
    if (selectedIds.length === 0) return;
    setBulkBusy(label);
    setError("");
    try {
      const result = await bulkUpdateRestaurants(token, selectedIds, update);
      const appliedIds: string[] = [];
      for (const row of result.results) {
        if (row.ok && row.restaurant) {
          onUpdated(row.restaurant);
          appliedIds.push(row.id);
        }
      }
      if (appliedIds.length > 0) onApplied?.(appliedIds);
      if (result.failed > 0) {
        const firstFailure = result.results.find((row) => !row.ok);
        setError(
          `${result.updated} updated, ${result.failed} failed. ${firstFailure?.error || ""}`.trim()
        );
      }
      onToast(`${result.updated} selected business(es) ${label}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the selected businesses.");
    } finally {
      setBulkBusy("");
    }
  };

  const applyBulkPlan = () => {
    if (!bulkPlan) {
      setError("Choose a plan for the selected businesses.");
      return;
    }
    const listPrice = plans
      .flatMap(planChoices)
      .find((row) => row.plan === bulkPlan && row.duration === bulkDuration)?.price;
    const start = bulkStart || new Date().toISOString().slice(0, 10);
    void applyBulk(
      {
        plan: bulkPlan,
        duration: bulkDuration || undefined,
        amount: Math.max(0, Number(bulkAmount) || Number(listPrice) || 0),
        startDate: start,
        endDate: bulkEnd || addMonths(start, planMonths(plans, bulkPlan, bulkDuration)),
      },
      "plan updated"
    );
  };

  const applyBulkModules = () => {
    if (selectedIds.length === 0) return;
    // Every checkbox in the draft becomes a feature for all selected rows — one
    // explicit switch per module, no silent propagation from a neighbour row.
    const features = (["review", "menu", "queue", "rewards"] as const).filter(
      (key) => moduleDraft[key]
    );
    void applyBulk(
      { modules: { ...moduleDraft }, features: [...features] },
      "modules updated"
    );
  };

  return (
    <div className="space-y-3">
      <LinkedBusinesses
        groups={groups}
        selectedIds={selectedIds}
        onToggle={toggleSelected}
        onSelectGroup={selectGroup}
        compact={compact}
      />

      {selectedIds.length > 0 ? (
        <div className="rounded-xl border border-amber-500/25 bg-amber-500/[0.05] p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-[11.5px] font-semibold text-amber-100">
              {selectedIds.length} business(es) selected for bulk edit
            </p>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="min-h-[26px] rounded-md border border-white/15 px-2 text-[10px] font-semibold text-silver-300 transition hover:text-white"
            >
              Clear selection
            </button>
          </div>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2 lg:grid-cols-[1.2fr_0.8fr_1fr_1fr_auto]">
            <label className="block">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Plan</span>
              <PlanPicker
                plans={plans}
                plan={bulkPlan}
                duration={bulkDuration}
                onPick={pickBulkPlan}
                emptyLabel="Choose plan"
                className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Amount</span>
              <input
                type="number"
                min={0}
                value={bulkAmount}
                onChange={(event) => setBulkAmount(event.target.value)}
                className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-2 text-[11.5px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">Start</span>
              <input
                type="date"
                value={bulkStart}
                onChange={(event) => setBulkStart(event.target.value)}
                className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-1.5 text-[11px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">End</span>
              <input
                type="date"
                value={bulkEnd}
                onChange={(event) => setBulkEnd(event.target.value)}
                className="mt-0.5 min-h-[32px] w-full rounded-lg border border-white/10 bg-ink-900/80 px-1.5 text-[11px] text-white focus:border-amber-500/50 focus:outline-none"
              />
            </label>
            <div className="flex flex-wrap items-end gap-1.5">
              <button
                type="button"
                onClick={applyBulkPlan}
                disabled={bulkBusy !== ""}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-[10.5px] font-bold text-ink-950 transition hover:bg-amber-400 disabled:opacity-50"
              >
                {bulkBusy === "plan updated" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Save className="h-3 w-3" />
                )}
                Apply plan
              </button>
              <button
                type="button"
                onClick={() => void applyBulk({ status: "disabled" }, "disabled")}
                disabled={bulkBusy !== ""}
                className="min-h-[32px] rounded-lg border border-red-500/30 px-2 text-[10.5px] font-semibold text-red-300 transition hover:bg-red-500/10 disabled:opacity-50"
              >
                Disable
              </button>
              <button
                type="button"
                onClick={() => void applyBulk({ status: "active" }, "enabled")}
                disabled={bulkBusy !== ""}
                className="min-h-[32px] rounded-lg border border-emerald-500/30 px-2 text-[10.5px] font-semibold text-emerald-300 transition hover:bg-emerald-500/10 disabled:opacity-50"
              >
                Enable
              </button>
            </div>

            <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2">
              <span className="text-[9.5px] uppercase tracking-[0.12em] text-silver-500">
                Modules
              </span>
              {(["review", "menu", "queue", "rewards"] as const).map((key) => (
                <label
                  key={key}
                  className="inline-flex items-center gap-1 text-[10.5px] capitalize text-silver-300"
                >
                  <input
                    type="checkbox"
                    checked={moduleDraft[key]}
                    onChange={(event) =>
                      setModuleDraft((current) => ({ ...current, [key]: event.target.checked }))
                    }
                    className="h-3.5 w-3.5 accent-amber-500"
                  />
                  {key}
                </label>
              ))}
              <button
                type="button"
                onClick={applyBulkModules}
                disabled={bulkBusy !== ""}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/20 disabled:opacity-50"
              >
                {bulkBusy === "modules updated" ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Save className="h-3 w-3" />
                )}
                Apply modules
              </button>
              <span className="text-[9.5px] text-silver-600">
                Rewards stay as bought; changes apply only to the selected businesses.
              </span>
            </div>
          </div>
        </div>
      ) : null}

      {error ? <p className="text-[11px] text-red-300">{error}</p> : null}
    </div>
  );
}
