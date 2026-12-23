import clsx from "clsx";
import { Link2 } from "lucide-react";
import type { BusinessGroup } from "../../../lib/business-groups";
import { BusinessLogo } from "../BusinessLogo";

type Props = {
  groups: BusinessGroup[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onSelectGroup: (ids: string[], selected: boolean) => void;
  compact?: boolean;
};

export function LinkedBusinesses({
  groups,
  selectedIds,
  onToggle,
  onSelectGroup,
  compact = false,
}: Props) {
  const chosen = new Set(selectedIds);

  return (
    <section className={clsx("panel", compact ? "p-3.5" : "p-5")}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
            <Link2 className="h-4 w-4 text-amber-400" aria-hidden="true" /> Linked businesses
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-silver-500">
            Owners with more than one business are grouped by login email or contact number. Select
            exactly which businesses to edit or disable.
          </p>
        </div>
        {chosen.size > 0 ? (
          <span className="rounded-md border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10.5px] font-semibold text-amber-200">
            {chosen.size} selected
          </span>
        ) : null}
      </div>

      {groups.length === 0 ? (
        <p className="mt-3 text-[11.5px] text-silver-500">
          No businesses share an owner email or contact number yet.
        </p>
      ) : (
        <div className={clsx("mt-3", compact ? "space-y-2" : "grid gap-2 lg:grid-cols-2")}>
          {groups.map((group) => {
            const ids = group.businesses.map((rest) => rest.id);
            const allSelected = ids.every((id) => chosen.has(id));
            return (
              <fieldset key={group.key} className="min-w-0 rounded-xl border border-white/10 bg-ink-950/50 p-3">
                <legend className="px-1 text-[10.5px] font-semibold text-silver-400">
                  {group.kind === "email" ? "Email" : "Phone"}: {group.value} · {ids.length} businesses
                </legend>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onSelectGroup(ids, !allSelected)}
                    className="min-h-[26px] rounded-md border border-white/15 px-2 text-[10px] font-semibold text-silver-300 transition hover:border-amber-500/40 hover:text-amber-200"
                  >
                    {allSelected ? "Clear group" : "Select group"}
                  </button>
                </div>
                <ul className="mt-2 space-y-1.5">
                  {group.businesses.map((rest) => (
                    <li key={rest.id}>
                      <label className="flex cursor-pointer items-start gap-2 rounded-lg px-1.5 py-1 text-[11.5px] hover:bg-white/[0.03]">
                        <input
                          type="checkbox"
                          checked={chosen.has(rest.id)}
                          onChange={() => onToggle(rest.id)}
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-amber-500"
                        />
                        <BusinessLogo
                          logo={rest.logo}
                          name={rest.name}
                          className="mt-0.5 h-6 w-6 shrink-0 rounded-md border border-white/10 bg-white/[0.04] text-[9px] font-bold uppercase text-silver-300"
                        />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold text-white">{rest.name}</span>
                          <span className="block truncate text-[10px] text-silver-500">
                            {rest.subscription?.planLabel || rest.subscription?.plan || "No plan"} ·{" "}
                            {rest.status || "active"}
                          </span>
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              </fieldset>
            );
          })}
        </div>
      )}
    </section>
  );
}
