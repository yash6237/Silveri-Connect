import { useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  Check,
  Copy,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import {
  buildReview,
  getRating,
  RATINGS,
  resolveGoogleUrl,
  type RatingValue,
  type ReviewConfig,
} from "../lib/review";

type CopyState = "idle" | "copied" | "error";

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to legacy path */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

export function ReviewFlow({ config }: { config: ReviewConfig }) {
  const [rating, setRating] = useState<RatingValue | 0>(0);
  const [hover, setHover] = useState(0);
  const [variant, setVariant] = useState(0);
  const [text, setText] = useState("");
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [privateOpen, setPrivateOpen] = useState(false);
  const [privateText, setPrivateText] = useState("");
  const [privateCopy, setPrivateCopy] = useState<CopyState>("idle");
  const reviewRef = useRef<HTMLTextAreaElement>(null);
  const timer = useRef<number | null>(null);

  const business = config.business.trim() || "this business";
  const googleUrl = useMemo(() => resolveGoogleUrl(config), [config]);
  const meta = rating ? getRating(rating) : null;
  const active = hover || rating;
  const isLow = rating > 0 && rating <= 2;

  useEffect(() => {
    if (!rating) {
      setText("");
      return;
    }
    setText(buildReview(rating, config, variant));
  }, [rating, variant, config]);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const flash = (setter: (s: CopyState) => void, state: CopyState) => {
    setter(state);
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setter("idle"), 2200);
  };

  const handleCopy = async () => {
    const ok = await copyToClipboard(text);
    flash(setCopyState, ok ? "copied" : "error");
  };

  const handlePushGoogle = async () => {
    await copyToClipboard(text);
    flash(setCopyState, "copied");
    window.open(googleUrl, "_blank", "noopener,noreferrer");
  };

  const handlePrivateCopy = async () => {
    const body = privateText.trim();
    if (!body) return;
    const ok = await copyToClipboard(body);
    flash(setPrivateCopy, ok ? "copied" : "error");
  };

  const selectRating = (value: RatingValue) => {
    setRating(value);
    setVariant(0);
    setPrivateOpen(false);
    setPrivateText("");
    window.setTimeout(() => reviewRef.current?.focus(), 120);
  };

  return (
    <div className="w-full">
      {/* Header */}
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[11px] font-bold text-ink-950 shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.35)]">
          {business.slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <p className="truncate text-[15px] font-semibold text-white">{business}</p>
          <p className="text-[11.5px] text-silver-500">Share your experience</p>
        </div>
        <span className="ml-auto inline-flex items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verified
        </span>
      </div>

      {/* Star picker */}
      <fieldset className="mt-5">
        <legend className="text-[12.5px] font-medium text-silver-300">
          How was your experience?
        </legend>
        <div
          className="mt-2.5 flex items-center justify-between gap-1.5"
          onMouseLeave={() => setHover(0)}
        >
          {RATINGS.map((item) => {
            const filled = active >= item.value;
            return (
              <button
                key={item.value}
                type="button"
                aria-label={`${item.value} star${item.value > 1 ? "s" : ""} — ${item.label}`}
                aria-pressed={rating === item.value}
                onClick={() => selectRating(item.value)}
                onMouseEnter={() => setHover(item.value)}
                onFocus={() => setHover(item.value)}
                className={clsx(
                  "group flex min-h-[54px] flex-1 flex-col items-center justify-center gap-1 rounded-xl border transition duration-150",
                  rating === item.value
                    ? "border-amber-500/50 bg-amber-500/[0.12]"
                    : "border-white/10 bg-white/[0.03] hover:border-amber-500/30 hover:bg-white/[0.06]"
                )}
              >
                <Star
                  className={clsx(
                    "h-5 w-5 transition",
                    filled ? "fill-amber-400 text-amber-400" : "text-silver-600"
                  )}
                  aria-hidden="true"
                />
                <span
                  className={clsx(
                    "text-[9px] font-semibold uppercase tracking-wide",
                    filled ? "text-amber-200" : "text-silver-600"
                  )}
                >
                  {item.value}
                </span>
              </button>
            );
          })}
        </div>
        <p
          aria-live="polite"
          className={clsx(
            "mt-2 min-h-[20px] text-[12px] font-medium",
            meta ? meta.tone : "text-silver-500"
          )}
        >
          {meta ? (
            <>
              {meta.emoji} {meta.label} — <span className="text-silver-400">{meta.tagline}</span>
            </>
          ) : hover ? (
            <>
              {getRating(hover).emoji} {getRating(hover).label}
            </>
          ) : (
            "Tap a star to rate"
          )}
        </p>
      </fieldset>

      {/* Review draft */}
      {rating > 0 ? (
        <div className="mt-4 space-y-3">
          <div className="rounded-xl border border-white/10 bg-ink-950/60 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
                Your review draft
              </span>
              <button
                type="button"
                onClick={() => setVariant((v) => v + 1)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-[10.5px] font-semibold text-silver-400 transition hover:text-amber-300"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" /> New wording
              </button>
            </div>
            <textarea
              ref={reviewRef}
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={4}
              aria-label="Review text — you can edit before copying"
              className="w-full resize-none rounded-lg border border-white/10 bg-ink-900/80 px-3 py-2.5 text-[12.5px] leading-relaxed text-silver-100 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
            />
            <p className="mt-1.5 text-right text-[10px] text-silver-600">
              {text.trim().length} characters
            </p>
          </div>

          {/* Primary actions */}
          <div className="grid gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.04] px-4 text-[12.5px] font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07]"
            >
              {copyState === "copied" ? (
                <>
                  <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" /> Copied!
                </>
              ) : copyState === "error" ? (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" /> Copy failed
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" /> Copy review
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handlePushGoogle}
              className={clsx(
                "inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl px-4 text-[12.5px] font-bold transition",
                isLow
                  ? "border border-white/[0.12] bg-white/[0.04] text-silver-200 hover:bg-white/[0.07]"
                  : "bg-amber-500 text-ink-950 shadow-amber hover:bg-amber-400"
              )}
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" /> Push to Google Review
            </button>
          </div>

          {!isLow ? (
            <p className="text-center text-[10.5px] leading-relaxed text-silver-500">
              We copy your review and open Google — just paste and post. Takes 10 seconds.
            </p>
          ) : (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] p-3">
              <p className="text-[11.5px] leading-relaxed text-amber-100/90">
                Sorry it wasn&apos;t perfect. You can tell {business} privately so they can fix it —
                or still post publicly on Google if you prefer.
              </p>
              <button
                type="button"
                onClick={() => setPrivateOpen((v) => !v)}
                className="mt-2 inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-amber-300 transition hover:text-amber-200"
              >
                <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                {privateOpen ? "Hide private feedback" : "Send private feedback instead"}
              </button>

              {privateOpen ? (
                <div className="mt-2.5 space-y-2">
                  <textarea
                    value={privateText}
                    onChange={(event) => setPrivateText(event.target.value)}
                    rows={3}
                    placeholder="Tell the owner what went wrong…"
                    aria-label="Private feedback for the business owner"
                    className="w-full resize-none rounded-lg border border-white/10 bg-ink-900/80 px-3 py-2.5 text-[12.5px] leading-relaxed text-silver-100 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={handlePrivateCopy}
                    disabled={!privateText.trim()}
                    className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-[12px] font-semibold text-amber-200 transition hover:bg-amber-500/15 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {privateCopy === "copied" ? (
                      <>
                        <Check className="h-3.5 w-3.5" aria-hidden="true" /> Copied — send it to the owner
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy private feedback
                      </>
                    )}
                  </button>
                </div>
              ) : null}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
