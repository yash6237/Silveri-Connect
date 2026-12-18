import { useEffect, useState, type ReactNode } from "react";

export type DateRange = { from: string; to: string };

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

/** Preset ranges replace manual date hunting: one tap, then Apply if needed. */
export function quickRanges(): Array<DateRange & { label: string }> {
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(today.getDate() - 1);
  const week = new Date(today);
  week.setDate(today.getDate() - 6);
  const month = new Date(today);
  month.setDate(today.getDate() - 29);
  return [
    { label: "Today", from: dayKey(today), to: dayKey(today) },
    { label: "Yesterday", from: dayKey(yesterday), to: dayKey(yesterday) },
    { label: "7 days", from: dayKey(week), to: dayKey(today) },
    { label: "30 days", from: dayKey(month), to: dayKey(today) },
    { label: "All", from: "", to: "" },
  ];
}

type Props = {
  from: string;
  to: string;
  onApply: (from: string, to: string) => void;
  onReset?: () => void;
  leading?: ReactNode;
};

export function QuickRangePicker({ from, to, onApply, onReset, leading }: Props) {
  const [draft, setDraft] = useState<DateRange>({ from, to });
  useEffect(() => setDraft({ from, to }), [from, to]);

  const apply = (range: DateRange) => {
    setDraft({ from: range.from, to: range.to });
    onApply(range.from, range.to);
  };

  return (
    <div className="flex flex-wrap items-center gap-2 text-xs">
      {leading}
      <div className="flex flex-wrap items-center gap-1 rounded-lg border border-white/10 bg-white/[0.03] p-1">
        <span className="px-1.5 text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
          Quick
        </span>
        {quickRanges().map((range) => {
          const active = draft.from === range.from && draft.to === range.to;
          return (
            <button
              key={range.label}
              type="button"
              onClick={() => apply(range)}
              className={
                active
                  ? "rounded-md bg-white px-2 py-1 font-semibold text-black"
                  : "rounded-md px-2 py-1 text-silver-400 transition hover:bg-white/5 hover:text-white"
              }
            >
              {range.label}
            </button>
          );
        })}
      </div>
      <input
        type="date"
        value={draft.from}
        onChange={(event) => setDraft((value) => ({ ...value, from: event.target.value }))}
        aria-label="From date"
        className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-white"
      />
      <span className="text-silver-500">to</span>
      <input
        type="date"
        value={draft.to}
        onChange={(event) => setDraft((value) => ({ ...value, to: event.target.value }))}
        aria-label="To date"
        className="rounded-lg border border-white/10 bg-white/5 px-2 py-2 text-white"
      />
      <button
        type="button"
        onClick={() => apply(draft)}
        className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 font-semibold text-amber-300 transition hover:bg-amber-500/20"
      >
        Apply
      </button>
      {onReset ? (
        <button
          type="button"
          onClick={() => {
            setDraft({ from: "", to: "" });
            onReset();
          }}
          className="rounded-lg border border-white/15 px-2.5 py-2 hover:bg-white/5"
        >
          Reset
        </button>
      ) : null}
    </div>
  );
}
