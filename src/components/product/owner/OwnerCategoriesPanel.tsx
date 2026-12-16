import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw, Tag } from "lucide-react";
import clsx from "clsx";
import {
  getOwnerReviewCategories,
  type ReviewCategoryPayload,
} from "../../../lib/app-api";

export function OwnerCategoriesPanel({ credential }: { credential: string }) {
  const [data, setData] = useState<ReviewCategoryPayload | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setBusy(true);
    setError("");
    try {
      setData(await getOwnerReviewCategories(credential));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load review categories.");
    } finally {
      setBusy(false);
    }
  }, [credential]);

  useEffect(() => {
    void load();
  }, [load]);

  const typeLabel = data ? data.type.charAt(0).toUpperCase() + data.type.slice(1) : "—";
  const activeCount = data?.categories.filter((item) => item.active).length ?? 0;

  return (
    <section className="panel p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="flex items-center gap-2 text-[13px] font-semibold uppercase tracking-[0.14em] text-silver-300">
            <Tag className="h-4 w-4 text-amber-400" aria-hidden="true" /> Review categories
          </h2>
          <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">
            Topic chips shown to guests on your review page. &ldquo;{data?.all || "All"}&rdquo; is
            always available.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          disabled={busy}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/10 px-3 text-[11px] font-semibold text-silver-300 transition hover:text-white disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          Refresh
        </button>
      </div>

      {error ? (
        <p role="alert" className="mt-3 rounded-lg border border-red-500/25 bg-red-500/10 px-3 py-2 text-[11.5px] text-red-300">
          {error}
        </p>
      ) : null}

      {busy && !data ? (
        <p role="status" className="mt-4 text-[11.5px] text-silver-500">
          Loading categories…
        </p>
      ) : data ? (
        <>
          <p className="mt-3 text-[11.5px] text-silver-400">
            Business type: <span className="font-semibold text-white">{typeLabel}</span> · {activeCount} of{" "}
            {data.categories.length} topics active
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {data.categories.map((item) => (
              <li key={item.id}>
                <span
                  className={clsx(
                    "inline-flex min-h-[30px] items-center gap-1.5 rounded-full border px-3 text-[11.5px] font-semibold",
                    item.active
                      ? "border-amber-500/30 bg-amber-500/10 text-amber-200"
                      : "border-white/10 bg-white/[0.03] text-silver-500 line-through"
                  )}
                >
                  {item.label}
                  {item.custom ? <span className="text-[9px] uppercase tracking-wide">custom</span> : null}
                  {!item.active ? <span className="text-[9px] uppercase tracking-wide">hidden</span> : null}
                </span>
              </li>
            ))}
          </ul>
          {data.categories.length === 0 ? (
            <p className="mt-3 text-[11.5px] text-silver-500">
              No topic chips are configured for this business type yet.
            </p>
          ) : null}
          <p className="mt-4 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[10.5px] leading-relaxed text-silver-500">
            Categories are global for each business type and managed by the Silveri admin team. They
            are read-only here — contact support to add, rename, or hide a topic.
          </p>
        </>
      ) : null}
    </section>
  );
}
