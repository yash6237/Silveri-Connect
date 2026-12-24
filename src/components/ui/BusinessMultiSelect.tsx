import { useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import type { Restaurant } from "../../lib/app-api";
import { findLinkedGroups } from "../../lib/business-groups";
import { FILTER_CONTROL } from "./ListLayout";

/**
 * Searchable checkbox list of businesses. Branches of one owner sit together
 * with a "Select all branches" row. An empty selection means all businesses.
 */
export function BusinessMultiSelect({
  businesses,
  value,
  onChange,
}: {
  businesses: Restaurant[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrap = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  // A business can match by email and by phone; show it once, in its largest group.
  const { groups, singles } = useMemo(() => {
    const used = new Set<string>();
    const linked = findLinkedGroups(businesses)
      .map((group) => ({
        ...group,
        businesses: group.businesses.filter((rest) => !used.has(rest.id) && used.add(rest.id)),
      }))
      .filter((group) => group.businesses.length > 0);
    return { groups: linked, singles: businesses.filter((rest) => !used.has(rest.id)) };
  }, [businesses]);

  const needle = query.trim().toLowerCase();
  const matches = (rest: Restaurant) =>
    !needle ||
    [rest.name, rest.brandName, rest.area, rest.city, rest.storeCode, rest.owner?.email, rest.phone]
      .join(" ")
      .toLowerCase()
      .includes(needle);
  const chosen = new Set(value);
  const set = (ids: string[], on: boolean) => {
    const next = new Set(value);
    ids.forEach((id) => (on ? next.add(id) : next.delete(id)));
    onChange([...next]);
  };

  const label =
    value.length === 0
      ? "All businesses"
      : value.length === 1
        ? businesses.find((rest) => rest.id === value[0])?.name || "1 business"
        : `${value.length} businesses`;

  const row = (rest: Restaurant) => (
    <label key={rest.id} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5">
      <input
        type="checkbox"
        checked={chosen.has(rest.id)}
        onChange={(event) => set([rest.id], event.target.checked)}
        className="h-3.5 w-3.5 shrink-0 accent-amber-500"
      />
      <span className="min-w-0">
        <span className="block truncate text-[12px] text-white">{rest.name}</span>
        {rest.area || rest.city ? (
          <span className="block truncate text-[10.5px] text-silver-500">
            {[rest.area, rest.city].filter(Boolean).join(", ")}
          </span>
        ) : null}
      </span>
    </label>
  );

  const visibleGroups = groups
    .map((group) => ({ ...group, shown: group.businesses.filter(matches) }))
    .filter((group) => group.shown.length > 0);
  const visibleSingles = singles.filter(matches);

  return (
    <div ref={wrap} className="relative min-w-0 sm:w-48">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-label={`Businesses: ${label}`}
        className={`${FILTER_CONTROL} flex items-center justify-between gap-2 text-left`}
      >
        <span className="truncate">{label}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-silver-400" aria-hidden="true" />
      </button>
      {open ? (
        <div className="absolute left-0 top-full z-40 mt-1 w-full min-w-[17rem] rounded-xl border border-white/15 bg-ink-900 p-2 shadow-2xl shadow-black/50">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-silver-500" aria-hidden="true" />
            <input
              autoFocus
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                // Enter here only searches this list; it must not submit the filter bar.
                if (event.key === "Enter") event.preventDefault();
              }}
              aria-label="Find a business"
              placeholder="Find a business"
              className={`${FILTER_CONTROL} pl-8`}
            />
          </div>
          <div className="mt-1.5 max-h-72 space-y-1 overflow-y-auto">
            {visibleGroups.map((group) => {
              const ids = group.businesses.map((rest) => rest.id);
              const all = ids.every((id) => chosen.has(id));
              return (
                <fieldset key={group.key} className="rounded-lg border border-white/10 p-1">
                  <legend className="sr-only">Branches of {group.value}</legend>
                  <label className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 hover:bg-white/5">
                    <input
                      type="checkbox"
                      checked={all}
                      onChange={(event) => set(ids, event.target.checked)}
                      className="h-3.5 w-3.5 shrink-0 accent-amber-500"
                    />
                    <span className="min-w-0">
                      <span className="block text-[11.5px] font-semibold text-amber-200">Select all branches</span>
                      <span className="block truncate text-[10.5px] text-silver-500">{group.value}</span>
                    </span>
                  </label>
                  <div className="pl-3">{group.shown.map(row)}</div>
                </fieldset>
              );
            })}
            {visibleSingles.map(row)}
            {!visibleGroups.length && !visibleSingles.length ? (
              <p className="px-2 py-3 text-center text-[11.5px] text-silver-500">No business found.</p>
            ) : null}
          </div>
          {value.length ? (
            <button
              type="button"
              onClick={() => onChange([])}
              className="mt-1.5 w-full rounded-lg border border-white/10 py-1.5 text-[11px] font-semibold text-silver-300 hover:text-white"
            >
              Clear selection
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
