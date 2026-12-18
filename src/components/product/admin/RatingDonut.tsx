import clsx from "clsx";
import { Star } from "lucide-react";

type Props = {
  byRating: Record<string, number> | undefined;
};

const STARS = [5, 4, 3, 2, 1] as const;
const COLORS: Record<number, string> = {
  5: "#34d399",
  4: "#a3e635",
  3: "#fbbf24",
  2: "#fb923c",
  1: "#f87171",
};

/** Circular rating breakdown: one arc per star value, no chart library needed. */
export function RatingDonut({ byRating }: Props) {
  const counts = STARS.map((value) => Math.max(0, Number(byRating?.[String(value)] ?? 0)));
  const total = counts.reduce((sum, count) => sum + count, 0);
  const average = total
    ? STARS.reduce((sum, value, index) => sum + value * counts[index], 0) / total
    : 0;
  let offset = 0;
  const arcs = counts
    .map((count, index) => {
      const value = STARS[index];
      const start = offset;
      offset += total ? (count / total) * 100 : 0;
      return { value, count, start, end: offset };
    })
    .filter((arc) => arc.count > 0);
  const gradient = arcs.length
    ? arcs
        .map((arc) => `${COLORS[arc.value]} ${arc.start}% ${arc.end}%`)
        .join(", ")
    : "rgba(255,255,255,0.08) 0% 100%";

  return (
    <section className="panel p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-400">
            Rating breakdown
          </h2>
          <p className="mt-1 text-[11px] text-silver-500">All scanned feedback, by star value</p>
        </div>
        <span className="rounded-full border border-white/10 px-2 py-1 text-[10.5px] text-silver-300">
          {total} ratings
        </span>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-6">
        <div
          className="relative h-36 w-36 shrink-0 rounded-full"
          style={{ background: `conic-gradient(${gradient})` }}
          role="img"
          aria-label={`Average rating ${average.toFixed(1)} out of 5 from ${total} ratings`}
        >
          <div className="absolute inset-[18%] flex flex-col items-center justify-center rounded-full bg-ink-950">
            <span className="text-2xl font-bold tracking-tight text-white">
              {total ? average.toFixed(1) : "—"}
            </span>
            <span className="flex items-center gap-0.5 text-[10px] text-amber-300">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" /> avg
            </span>
          </div>
        </div>
        <ul className="min-w-[9rem] flex-1 space-y-2">
          {STARS.map((value, index) => {
            const count = counts[index];
            const pct = total ? Math.round((count / total) * 100) : 0;
            return (
              <li key={value} className="flex items-center gap-2 text-[11.5px]">
                <span className="w-7 shrink-0 font-semibold text-silver-300">{value}★</span>
                <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <span
                    className="block h-full rounded-full"
                    style={{ width: `${pct}%`, backgroundColor: COLORS[value] }}
                  />
                </span>
                <span className={clsx("w-10 shrink-0 text-right", count ? "text-white" : "text-silver-600")}>
                  {count} · {pct}%
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
