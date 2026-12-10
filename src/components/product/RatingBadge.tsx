import { Star } from "lucide-react";
import clsx from "clsx";
import type { StoreRating } from "../../lib/app-api";

/**
 * The one place the public sees a store's score.
 *
 * A store nobody has rated says "No ratings yet" instead of showing 0 stars —
 * an empty score is not a bad score, and pretending otherwise would be a lie.
 *
 * A demo store may carry a sample score while it has no real stars. That one is
 * tagged "Demo" right on the badge, so a sample number can never be mistaken
 * for what real guests said.
 */
export function RatingBadge({
  rating,
  size = "sm",
  className,
}: {
  rating?: StoreRating | null;
  size?: "sm" | "md";
  className?: string;
}) {
  const count = rating?.count ?? 0;
  const avg = rating?.avg ?? null;
  const demo = Boolean(rating?.demo);

  if (!count || avg == null) {
    return (
      <span
        className={clsx(
          "inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.02] font-semibold text-silver-500",
          size === "md" ? "px-2.5 py-1 text-[10.5px]" : "px-2 py-0.5 text-[9.5px]",
          className
        )}
      >
        <Star className={size === "md" ? "h-3 w-3" : "h-2.5 w-2.5"} aria-hidden="true" />
        No ratings yet
      </span>
    );
  }

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 font-bold text-amber-300",
        size === "md" ? "px-2.5 py-1 text-[11px]" : "px-2 py-0.5 text-[9.5px]",
        className
      )}
      title={
        demo
          ? `${avg} out of 5 — sample score for this demo outlet, not guest reviews`
          : `${avg} out of 5 from ${count} review${count === 1 ? "" : "s"} on Silveri`
      }
    >
      <Star
        className={clsx("text-amber-400", size === "md" ? "h-3 w-3" : "h-2.5 w-2.5")}
        fill="currentColor"
        aria-hidden="true"
      />
      {avg.toFixed(1)}
      <span className="font-semibold text-amber-300/70">({count})</span>
      {demo ? (
        <span className="rounded bg-amber-400/20 px-1 text-[8.5px] font-bold uppercase tracking-[0.08em] text-amber-200">
          Demo
        </span>
      ) : null}
    </span>
  );
}
