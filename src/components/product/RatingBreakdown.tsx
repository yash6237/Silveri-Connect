import clsx from "clsx";
import { Star } from "lucide-react";
import type { StoreRating } from "../../lib/app-api";

/**
 * "4.6 from 128 ratings", broken down by star.
 *
 * A single average hides the shape of the opinions: 4.6 can be ninety 5★ and
 * twenty 3★. The bars show that honestly. A demo sample score has no real
 * distribution, so it shows the number with a note instead of five empty bars.
 */
export function RatingBreakdown({
  rating,
  className,
}: {
  rating?: StoreRating | null;
  className?: string;
}) {
  const count = rating?.count ?? 0;
  const avg = rating?.avg ?? null;
  if (!count || avg == null) return null;

  const demo = Boolean(rating?.demo);
  const rows = [5, 4, 3, 2, 1].map((star) => ({
    star,
    count: Number(rating?.byRating?.[String(star)] ?? 0),
  }));
  const realTotal = rows.reduce((sum, row) => sum + row.count, 0);
  const share = (n: number) => (realTotal > 0 ? Math.round((n / realTotal) * 100) : 0);

  return (
    <div
      className={clsx(
        "rounded-2xl border border-white/[0.08] bg-white/[0.02] p-3.5",
        className
      )}
    >
      <div className="flex items-center gap-3">
        <p className="font-display text-[26px] font-bold leading-none text-white">
          {avg.toFixed(1)}
        </p>
        <div className="min-w-0">
          <div className="flex items-center gap-0.5" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((star) => (
              <Star
                key={star}
                className="h-3 w-3"
                fill={star <= Math.round(avg) ? "currentColor" : "none"}
                stroke={star <= Math.round(avg) ? "currentColor" : "rgba(193,184,168,0.45)"}
                style={{ color: star <= Math.round(avg) ? "#f5a623" : undefined }}
              />
            ))}
          </div>
          <p className="mt-1 text-[10.5px] leading-relaxed text-silver-500">
            {count} rating{count === 1 ? "" : "s"}
            {demo ? " · sample score for this demo outlet" : " from guests on Silveri"}
          </p>
        </div>
      </div>

      {demo || realTotal === 0 ? (
        <p className="mt-2 text-[10px] leading-relaxed text-silver-600">
          {demo
            ? "The guest breakdown appears once real visitors start rating."
            : "No guest breakdown yet."}
        </p>
      ) : (
        <ul className="mt-3 space-y-1.5" aria-label="Ratings by star">
          {rows.map((row) => (
            <li key={row.star} className="flex items-center gap-2">
              <span className="w-3 shrink-0 text-right text-[10px] font-semibold text-silver-400">
                {row.star}
              </span>
              <Star className="h-2.5 w-2.5 shrink-0 text-amber-400/70" fill="currentColor" aria-hidden="true" />
              <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-amber-500 to-amber-300 transition-[width] duration-500"
                  style={{ width: `${share(row.count)}%` }}
                />
              </span>
              <span className="w-7 shrink-0 text-right font-mono text-[9.5px] text-silver-500">
                {row.count}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
