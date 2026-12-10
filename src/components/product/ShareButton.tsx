import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { Check, Link2, Share2 } from "lucide-react";

/**
 * Share a page the way a phone expects.
 *
 * A guest who is handed a link at the counter is the most likely person to pass
 * it on, so this uses the native share sheet when the browser has one and falls
 * back to copying the link with a visible confirmation. Nothing is sent
 * anywhere by the site itself.
 */
export function ShareButton({
  title,
  text,
  url,
  className,
  label = "Share",
}: {
  title: string;
  text?: string;
  url?: string;
  className?: string;
  label?: string;
}) {
  const [state, setState] = useState<"idle" | "copied">("idle");
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const share = async () => {
    const link = url ?? (typeof window === "undefined" ? "" : window.location.href);
    if (!link) return;

    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({ title, text, url: link });
        return;
      } catch (error) {
        // The guest closed the sheet on purpose — that is not a failure.
        if ((error as { name?: string })?.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(link);
    } catch {
      window.prompt("Copy this link", link);
      return;
    }
    setState("copied");
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setState("idle"), 1800);
  };

  return (
    <button
      type="button"
      onClick={() => void share()}
      aria-label={state === "copied" ? "Link copied" : `${label} this page`}
      className={clsx(
        "inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border px-2.5 text-[11px] font-semibold transition",
        state === "copied"
          ? "border-emerald-400/40 bg-emerald-400/10 text-emerald-300"
          : "border-white/10 bg-white/[0.03] text-silver-300 hover:border-white/25 hover:text-amber-300",
        className
      )}
    >
      {state === "copied" ? (
        <Check className="h-3 w-3" aria-hidden="true" />
      ) : typeof navigator !== "undefined" && typeof navigator.share === "function" ? (
        <Share2 className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Link2 className="h-3 w-3" aria-hidden="true" />
      )}
      {state === "copied" ? "Copied" : label}
    </button>
  );
}
