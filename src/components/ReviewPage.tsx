import { useEffect, useState } from "react";
import { Star } from "lucide-react";
import { isReviewRoute, parseReviewConfig, type ReviewConfig } from "../lib/review";
import { ReviewFlow } from "./ReviewFlow";

function Brand() {
  return (
    <a href="/" className="group flex items-center gap-2.5" aria-label="Silveri Connect home">
      <span className="relative grid h-9 w-9 place-items-center rounded-xl bg-ink-800 ring-1 ring-white/10">
        <span className="h-5 w-5 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.45)]" />
        <span className="absolute h-3 w-8 -rotate-[24deg] rounded-[50%] border border-amber-500/80" />
      </span>
      <span className="flex flex-col leading-none">
        <span className="font-display text-[14px] font-semibold tracking-tight text-white">
          Silveri <span className="text-silver-400">Connect</span>
        </span>
        <span className="mt-1 text-[9px] font-medium uppercase tracking-[0.22em] text-silver-500">
          Reviews
        </span>
      </span>
    </a>
  );
}

export function ReviewPage({ initialHash }: { initialHash: string }) {
  const [config, setConfig] = useState<ReviewConfig>(() => parseReviewConfig(initialHash));

  useEffect(() => {
    const onHash = () => setConfig(parseReviewConfig(window.location.hash));
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-ink-950">
      {/* ambient background */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(245,166,35,0.14),transparent_60%),radial-gradient(ellipse_70%_55%_at_85%_110%,rgba(234,228,216,0.06),transparent_65%),linear-gradient(180deg,#100c08_0%,#0b0805_50%,#080604_100%)]" />
        <div className="absolute inset-0 bg-grid opacity-60" />
      </div>

      <header className="relative z-10 mx-auto w-full max-w-lg px-5 pt-5">
        <div className="flex items-center justify-between">
          <Brand />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[10px] font-semibold text-silver-400">
            <Star className="h-3 w-3 fill-amber-400 text-amber-400" aria-hidden="true" /> Review
          </span>
        </div>
      </header>

      <main className="relative z-10 flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <div className="rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-6">
            <ReviewFlow config={config} />
          </div>

          <p className="mt-4 text-center text-[10.5px] leading-relaxed text-silver-600">
            Powered by <span className="font-semibold text-silver-400">Silveri Connect</span> ·
            No app needed · Your review is copied, you just paste it on Google.
          </p>

          <div className="mt-3 text-center">
            <a
              href="/"
              className="inline-flex min-h-[38px] items-center rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
            >
              Business owner? Create your own review QR →
            </a>
          </div>
        </div>
      </main>
    </div>
  );
}

/** Small helper used by App to decide which screen to render. */
export function shouldShowReviewPage(hash: string): boolean {
  return isReviewRoute(hash);
}
