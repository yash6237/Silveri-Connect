import type { PlanOption } from "../../../lib/app-api";
import { planChoices, type PlanChoice } from "../../../lib/plans";

/** Plan and duration in one list, so the price and end date always match. */
export function PlanPicker({
  plans,
  plan,
  duration,
  onPick,
  className,
  emptyLabel = "No plan",
}: {
  plans: PlanOption[];
  plan: string;
  duration: string;
  onPick: (choice: PlanChoice | null) => void;
  className: string;
  emptyLabel?: string;
}) {
  const choices = plans.filter((item) => item.active || item.id === plan).flatMap(planChoices);
  const keyOf = (row: { plan: string; duration: string }) => `${row.plan}|${row.duration}`;
  const value = plan ? `${plan}|${duration}` : "";
  const known = !value || choices.some((row) => keyOf(row) === value);
  return (
    <select
      value={value}
      onChange={(event) => onPick(choices.find((row) => keyOf(row) === event.target.value) ?? null)}
      className={className}
    >
      <option value="">{emptyLabel}</option>
      {known ? null : (
        <option value={value}>{plans.find((item) => item.id === plan)?.label || plan} · current</option>
      )}
      {choices.map((row) => (
        <option key={keyOf(row)} value={keyOf(row)}>
          {row.text}
        </option>
      ))}
    </select>
  );
}
