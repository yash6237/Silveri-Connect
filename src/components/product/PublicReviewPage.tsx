import { useCallback, useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  Copy,
  ExternalLink,
  Filter,
  Loader2,
  MessageSquare,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  copyText,
  getPublicRestaurant,
  getReviewTexts,
  recordEvent,
  submitFeedback,
  type PublicRestaurant,
} from "../../lib/app-api";
import { getRating, RATINGS, type RatingValue } from "../../lib/review";
import { isFeatureDisabled } from "../../lib/entitlements";
import { rememberStore, storePlace } from "../../lib/store";
import { localBusinessJsonLd, usePageMeta } from "../../lib/meta";
import { ProductShell } from "./ProductShell";
import { BusinessLogo } from "./BusinessLogo";
import { StoreIdentity } from "./StoreIdentity";
import { RatingBadge } from "./RatingBadge";
import { RatingBreakdown } from "./RatingBreakdown";
import { ShareButton } from "./ShareButton";

type Step = "loading" | "error" | "flow";
type CopyState = "idle" | "copied";

function ThankYou({
  business,
  onClose,
  onEase,
}: {
  business: string;
  onClose: () => void;
  onEase: (easy: boolean) => void;
}) {
  const [answered, setAnswered] = useState<boolean | null>(null);
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-4 backdrop-blur-sm">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="thanks-title"
        className="w-full max-w-sm rounded-3xl border border-white/10 bg-ink-900 p-6 text-center shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)]"
      >
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-400/15 text-emerald-300">
          <Check className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 id="thanks-title" className="mt-3 text-[16px] font-semibold text-white">
          Thank you for your feedback!
        </h2>
        <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
          Your note went privately to {business}. It helps the team fix things for next time.
        </p>
        <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-3 text-left">
          {answered === null ? (
            <>
              <p className="text-[11px] font-medium text-silver-300">Was this easy to use?</p>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setAnswered(true);
                    onEase(true);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.08] px-3 text-[11.5px] font-semibold text-emerald-200 transition hover:bg-emerald-400/15"
                >
                  <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" /> Easy
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnswered(false);
                    onEase(false);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-[11.5px] font-semibold text-silver-300 transition hover:border-amber-400/30 hover:text-amber-200"
                >
                  <ThumbsDown className="h-3.5 w-3.5" aria-hidden="true" /> Not easy
                </button>
              </div>
            </>
          ) : (
            <p role="status" className="text-center text-[11px] text-silver-400">
              Thanks, noted.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-3 inline-flex min-h-[42px] w-full items-center justify-center rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          Done
        </button>
      </div>
    </div>
  );
}

export function PublicReviewPage({
  slug,
  qrId,
  restaurantId,
  storeCode = "",
}: {
  slug: string;
  qrId: string;
  restaurantId: string;
  storeCode?: string;
}) {
  const [step, setStep] = useState<Step>("loading");
  const [data, setData] = useState<PublicRestaurant | null>(null);
  const [error, setError] = useState("");
  const [rating, setRating] = useState<RatingValue | 0>(0);
  const [selected, setSelected] = useState(-1);
  const [copyState, setCopyState] = useState<CopyState>("idle");
  const [toast, setToast] = useState("");
  const [sending, setSending] = useState(false);
  const [thankYou, setThankYou] = useState(false);
  // One submission per visit from the same device. The owner console counts
  // scans separately, so a repeat scan still counts as a visit — it just does
  // not show the form again until the flag is cleared (next visit / new QR).
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);

  const submittedKey = (businessId: string) => `silveri_submitted_${businessId}`;
  const markSubmitted = (businessId: string) => {
    try {
      window.localStorage.setItem(submittedKey(businessId), new Date().toISOString());
    } catch {
      /* storage may be unavailable; the in-memory flag still blocks the form */
    }
    setAlreadySubmitted(true);
  };
  const [actionError, setActionError] = useState("");
  const [lowOpen, setLowOpen] = useState(false);
  const [customText, setCustomText] = useState("");
  const [category, setCategory] = useState("All");
  // Topic drafts are fetched the first time a chip is tapped and then cached,
  // so flip-flopping between Food/Service/All is instant.
  const [categoryPools, setCategoryPools] = useState<Record<string, Record<string, string[]>>>({});
  const [categoryLoading, setCategoryLoading] = useState("");

  const load = useCallback(async () => {
    setStep("loading");
    setError("");
    try {
      const result = await getPublicRestaurant(slug, restaurantId, storeCode);
      setData(result);
      rememberStore(result.restaurant);
      try {
        setAlreadySubmitted(Boolean(window.localStorage.getItem(submittedKey(result.restaurant.id))));
      } catch {
        setAlreadySubmitted(false);
      }
      setStep("flow");
      void recordEvent({
        slug,
        restaurantId: restaurantId || result.restaurant.id,
        brandId: result.restaurant.brandId,
        qrId,
        type: "scan",
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "This review page is unavailable.");
      setStep("error");
    }
  }, [slug, qrId, restaurantId, storeCode]);

  useEffect(() => {
    void load();
  }, [load]);

  // Bring in topic-specific drafts only when needed.
  useEffect(() => {
    if (!data || category === "All" || categoryPools[category]) return;
    let alive = true;
    setCategoryLoading(category);
    getReviewTexts(
      slug,
      category,
      restaurantId || data.restaurant.id,
      storeCode || data.restaurant.storeCode || ""
    )
      .then((result) => {
        if (!alive) return;
        setCategoryPools((prev) => ({ ...prev, [result.category]: result.pool }));
      })
      .catch(() => {
        // Network hiccup: keep the neutral pool so the guest can still post.
      })
      .finally(() => {
        if (alive) setCategoryLoading("");
      });
    return () => {
      alive = false;
    };
  }, [category, categoryPools, data, slug, restaurantId, storeCode]);

  // A new filter means a new set of drafts; drop the old selection so the
  // picked text never belongs to a different topic. A manually typed review is
  // the guest's own words, so it is left alone.
  useEffect(() => {
    setSelected(-1);
    setCopyState("idle");
  }, [category]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const preview = useMemo(() => {
    if (slug !== "silveri-demo" || typeof window === "undefined") return null;
    const params = new URLSearchParams(window.location.search);
    return {
      name: (params.get("b") || "").trim(),
      google: (params.get("g") || "").trim(),
    };
  }, [slug]);
  const business = preview?.name || data?.restaurant.name || "this business";
  // Name the exact outlet in the thank-you, not just the chain — "PVG College
  // Cafe · Pune" is unambiguous, "PVG College Cafe" is not.
  const businessWithPlace = useMemo(() => {
    if (!data) return business;
    const bits = [
      data.restaurant.brandName || data.restaurant.name || business,
      storePlace(data.restaurant),
    ]
      .map((bit) => (bit || "").trim())
      .filter(Boolean);
    return [...new Set(bits)].join(" · ");
  }, [business, data]);
  const googleUrl = preview?.google || data?.restaurant.googleUrl || "";
  const lowRating = rating === 1 || rating === 2;
  const categories = data?.restaurant.reviewCategories?.length
    ? data.restaurant.reviewCategories
    : ["All"];

  const businessPlace = data ? storePlace(data.restaurant) : "";
  const storePath = data
    ? `/r/${encodeURIComponent(data.restaurant.storeCode || data.restaurant.slug)}`
    : `/review/${encodeURIComponent(slug)}`;

  usePageMeta({
    title: data
      ? `${business}${businessPlace ? `, ${businessPlace}` : ""} — reviews | Silveri Connect`
      : "Reviews | Silveri Connect",
    description: data
      ? `${data.restaurant.name}${businessPlace ? ` in ${businessPlace}` : ""} — ${
          data.restaurant.rating?.label ?? "no ratings yet"
        }. Rate your visit in one tap, see the menu or join the queue.`
      : undefined,
    path: storePath,
    jsonLd: data
      ? localBusinessJsonLd({
          name: data.restaurant.name,
          url: storePath,
          address: data.restaurant.address,
          phone: data.restaurant.phone,
          rating: data.restaurant.rating,
        })
      : undefined,
    noindex: Boolean(preview),
  });

  const drafts = useMemo(() => {
    if (!data || !rating) return [];
    const key = String(rating);
    return categoryPools[category]?.[key] ?? data.pool[key] ?? [];
  }, [data, rating, category, categoryPools]);

  const selectedText = customText.trim() || (selected >= 0 ? drafts[selected] ?? "" : "");
  const meta = rating ? getRating(rating) : null;

  const pickRating = (value: RatingValue) => {
    setRating(value);
    setSelected(-1);
    setCustomText("");
    setCopyState("idle");
    setActionError("");
    // 1-2 stars open the private feedback popup right away, so the guest does
    // not have to guess that there is something below the fold.
    if (value <= 2) setLowOpen(true);
    void recordEvent({
      slug,
      restaurantId: restaurantId || data?.restaurant.id || "",
      brandId: data?.restaurant.brandId || "",
      qrId,
      type: "rate",
      rating: value,
      category,
    });
  };

  const resetRating = () => {
    setRating(0);
    setSelected(-1);
    setCustomText("");
    setLowOpen(false);
    setCopyState("idle");
    setActionError("");
  };

  const pickDraft = (index: number) => {
    if (!rating) return;
    setSelected(index);
    setCustomText("");
    setCopyState("idle");
    setActionError("");
    void recordEvent({
      slug,
      restaurantId: restaurantId || data?.restaurant.id || "",
      brandId: data?.restaurant.brandId || "",
      qrId,
      type: "select",
      rating,
      review: drafts[index] ?? "",
      category,
    });
  };

  const submitLowRating = async () => {
    if (!selectedText || !rating) return;
    setSending(true);
    setActionError("");
    try {
      await submitFeedback({
        slug,
        restaurantId: restaurantId || data?.restaurant.id || "",
        qrId,
        rating,
        message: selectedText,
        category,
      });
      setLowOpen(false);
      setThankYou(true);
      markSubmitted(data?.restaurant.id || "");
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Could not send feedback. Try again.");
    } finally {
      setSending(false);
    }
  };

  const postReview = async () => {
    if (!selectedText || !rating) return;
    const copied = await copyText(selectedText);
    setCopyState(copied ? "copied" : "idle");
    setToast(copied ? "Review copied – just paste it" : "Copy failed — select the text manually");
    markSubmitted(data?.restaurant.id || "");
    void recordEvent({
      slug,
      restaurantId: restaurantId || data?.restaurant.id || "",
      brandId: data?.restaurant.brandId || "",
      qrId,
      type: "push",
      rating,
      review: selectedText,
      clicked: true,
      category,
    });
    if (copied && googleUrl) {
      window.setTimeout(() => {
        window.location.href = googleUrl;
      }, 1100);
    }
  };

  if (step !== "flow" || !data) {
    return (
      <ProductShell maxWidth="max-w-md" label="Reviews">
        <div className="mx-auto w-full max-w-md">
          {step === "loading" ? (
            <div className="rounded-3xl border border-white/10 bg-ink-900/70 p-8 text-center">
              <Loader2 className="mx-auto h-7 w-7 animate-spin text-amber-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-white">Preparing your review options…</p>
              <p className="mt-1 text-[11.5px] text-silver-500">
                Loading fresh, original options for this business.
              </p>
            </div>
          ) : (
            <div className="rounded-3xl border border-red-500/25 bg-red-500/[0.07] p-6 text-center">
              <AlertTriangle className="mx-auto h-6 w-6 text-red-400" aria-hidden="true" />
              <p className="mt-3 text-[13px] font-semibold text-red-300">
                {isFeatureDisabled(error) ? "Feature unavailable" : "Page unavailable"}
              </p>
              <p className="mt-1.5 text-[12px] leading-relaxed text-silver-400">
                {error || "This QR code may be old or the business was removed."}
              </p>
              {isFeatureDisabled(error) ? (
                <p className="mt-2 text-[12px] font-medium text-amber-200">Ask the business to enable it.</p>
              ) : null}
              <div className="mt-4 flex justify-center gap-2">
                {!isFeatureDisabled(error) ? (
                <button
                  type="button"
                  onClick={() => void load()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3.5 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retry
                </button>
                ) : null}
                <a
                  href="/"
                  className="inline-flex min-h-[40px] items-center rounded-lg bg-amber-500 px-3.5 text-[12px] font-bold text-ink-950 transition hover:bg-amber-400"
                >
                  Home
                </a>
              </div>
            </div>
          )}
        </div>
      </ProductShell>
    );
  }

  return (
    <ProductShell maxWidth="max-w-md" label="Reviews">
      <div className="mx-auto w-full max-w-md">
        {/* Business header */}
        <div className="flex items-center gap-3">
          <BusinessLogo
            logo={data.restaurant.logo}
            name={business}
            className="h-11 w-11 shrink-0 rounded-full bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[11px] font-bold text-ink-950 shadow-[inset_-3px_-4px_8px_rgba(0,0,0,0.35)]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <p className="truncate text-[15px] font-semibold text-white">{business}</p>
              {preview ? null : <RatingBadge rating={data.restaurant.rating} />}
            </div>
            <p className="truncate text-[11.5px] text-silver-500">
              {preview?.name
                ? "Preview · nothing is saved"
                : data.restaurant.address || "Share your experience"}
            </p>
          </div>
          <span className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/25 bg-emerald-400/10 px-2 py-1 text-[10px] font-semibold text-emerald-300">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" /> Verified
          </span>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Refresh"
            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-silver-400 transition-transform duration-150 hover:text-amber-300 active:scale-90"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <StoreIdentity
          store={data.restaurant}
          purpose="review"
          label={data.restaurant.name}
          showChange={false}
        />

        {/* Topic filter — the guest can ask for drafts about one thing only.
            "All" is the neutral default, so the page never looks empty. */}
        <div className="mt-3" role="group" aria-label="Filter reviews by topic">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
              <Filter className="h-3 w-3 text-amber-400" aria-hidden="true" />
              Filter
            </span>
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={category === item}
                onClick={() => setCategory(item)}
                className={clsx(
                  "min-h-[30px] rounded-full border px-2.5 text-[10.5px] font-semibold transition",
                  category === item
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-200"
                    : "border-white/10 bg-white/[0.03] text-silver-400 hover:border-white/25 hover:text-white"
                )}
              >
                {item}
              </button>
            ))}
            {categoryLoading === category ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-silver-500">
                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" /> Loading
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[10px] leading-relaxed text-silver-600">
            All is the default. Pick a topic (Food, Service, Hygiene …) to get reviews about
            just that.
          </p>
        </div>

        {preview ? null : (
          <div className="mt-3">
            <RatingBreakdown rating={data.restaurant.rating} />
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
              <p className="text-[10px] leading-relaxed text-silver-600">
                One link per outlet. Send it to whoever needs to review or find this store.
              </p>
              <ShareButton
                title={`${business}${businessPlace ? ` · ${businessPlace}` : ""}`}
                text={`Rate your visit, open the menu or join the queue at ${business}.`}
              />
            </div>
          </div>
        )}

        <div className="mt-4 rounded-3xl border border-white/10 bg-ink-900/80 p-5 shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)] backdrop-blur-xl">
          {alreadySubmitted ? (
            <div className="rounded-2xl border border-emerald-400/25 bg-emerald-400/[0.07] p-4 text-center">
              <p className="text-[13px] font-semibold text-emerald-200">Review already submitted</p>
              <p className="mt-1 text-[11.5px] leading-relaxed text-silver-300">
                This device has already submitted a review for this visit. One review per visit keeps
                ratings fair — scan again on your next visit to review again.
              </p>
            </div>
          ) : (
            <>
          {/* Step 1: rating */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
              <span className="grid h-4 w-4 place-items-center rounded-full bg-amber-500 text-[9px] font-bold text-ink-950">
                1
              </span>
              Rate your visit
            </span>
            {rating ? (
              <button
                type="button"
                onClick={resetRating}
                className="text-[10.5px] font-semibold text-silver-500 hover:text-amber-300"
              >
                Reset
              </button>
            ) : null}
          </div>

          <fieldset className="mt-2.5">
            <legend className="sr-only">How was your experience?</legend>
            <div className="flex items-center justify-between gap-1.5">
              {RATINGS.map((item) => {
                const filled = rating >= item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    aria-label={`${item.value} star${item.value > 1 ? "s" : ""} — ${item.label}`}
                    aria-pressed={rating === item.value}
                    onClick={() => pickRating(item.value)}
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
              ) : (
                "Tap a star to rate"
              )}
            </p>
          </fieldset>

          {/* Step 2: pick a text — every rating has its own DB-backed set */}
          {rating ? (
            <div className="mt-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  <span className="grid h-4 w-4 place-items-center rounded-full bg-amber-500 text-[9px] font-bold text-ink-950">
                    2
                  </span>
                  {lowRating ? "Pick what went wrong" : "Pick a review that sounds like you"}
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] text-silver-600">
                  <Sparkles className="h-3 w-3 text-amber-400" aria-hidden="true" />
                  {category === "All"
                    ? data.poolSource === "ai"
                      ? "AI written"
                      : "Curated"
                    : `${category} picks`}
                </span>
              </div>

              {categoryLoading === category && !categoryPools[category] ? (
                <p className="mt-2 flex items-center gap-1.5 rounded-xl border border-white/[0.08] bg-ink-950/50 p-3 text-[12px] text-silver-400">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" aria-hidden="true" />
                  Loading {category} reviews…
                </p>
              ) : drafts.length === 0 ? (
                <p className="mt-2 rounded-xl border border-white/[0.08] bg-ink-950/50 p-3 text-[12px] text-silver-400">
                  No options available for this rating yet. Please tell the staff directly.
                </p>
              ) : (
                <ul className="mt-2 max-h-[320px] space-y-1.5 overflow-y-auto pr-0.5">
                  {drafts.map((draft, index) => {
                    const active = selected === index && !customText;
                    return (
                      <li key={`${rating}-${index}`}>
                        <button
                          type="button"
                          onClick={() => pickDraft(index)}
                          aria-pressed={active}
                          className={clsx(
                            "flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition",
                            active
                              ? "border-amber-500/50 bg-amber-500/[0.09]"
                              : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
                          )}
                        >
                          <span
                            className={clsx(
                              "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                              active
                                ? "border-amber-400 bg-amber-400 text-ink-950"
                                : "border-white/25 text-transparent"
                            )}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span className="text-[11.5px] leading-relaxed text-silver-200">{draft}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {/* Step 3: action */}
          {rating ? (
            <div className="mt-4">
              <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                <span className="grid h-4 w-4 place-items-center rounded-full bg-amber-500 text-[9px] font-bold text-ink-950">
                  3
                </span>
                {lowRating ? "Share it your way" : "Post it"}
              </span>

              <div className="mt-2.5 space-y-2">
                {lowRating ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (selectedText) void submitLowRating();
                      else setLowOpen(true);
                    }}
                    disabled={sending}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {sending ? (
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    ) : (
                      <MessageSquare className="h-4 w-4" aria-hidden="true" />
                    )}
                    {sending
                      ? "Sending…"
                      : selectedText
                        ? "Send feedback privately"
                        : "Tell the business what went wrong"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void postReview()}
                    disabled={!selectedText}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {copyState === "copied" ? (
                      <Check className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    )}
                    {copyState === "copied" ? "Copied — opening Google…" : "Post Your Review"}
                  </button>
                )}

                {lowRating ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void postReview()}
                      disabled={!selectedText}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-[11.5px] font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {copyState === "copied" ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      ) : (
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copyState === "copied" ? "Copied — opening Google…" : "Post on Google anyway"}
                    </button>
                    <p className="text-center text-[10px] leading-relaxed text-silver-600">
                      Private note and a public Google review are both your choice. Your rating is
                      already counted either way.
                    </p>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!selectedText) return;
                        const ok = await copyText(selectedText);
                        if (ok) {
                          setCopyState("copied");
                          setToast("Review copied – just paste it");
                        }
                      }}
                      disabled={!selectedText}
                      className="inline-flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-xl border border-white/[0.12] bg-white/[0.04] px-3 text-[11.5px] font-semibold text-silver-200 transition hover:border-white/20 hover:bg-white/[0.07] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {copyState === "copied" ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" /> Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy only
                        </>
                      )}
                    </button>
                    <p className="text-center text-[10px] leading-relaxed text-silver-600">
                      We copy your review and open Google — just paste and post.
                    </p>
                  </>
                )}
              </div>

              {actionError ? (
                <p role="alert" className="mt-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300">
                  {actionError}
                </p>
              ) : null}
            </div>
          ) : null}
            </>
          )}
        </div>

        <p className="mt-4 text-center text-[10.5px] leading-relaxed text-silver-600">
          Powered by <span className="font-semibold text-silver-400">Silveri Connect</span> · No app
          needed
        </p>
        <p className="mx-auto mt-1.5 max-w-xs text-center text-[9.5px] leading-relaxed text-silver-700">
          We store a random device ID and IP address for 90 days to count scans and stop fake
          reviews. See the Privacy Policy at silvericonnect.in.
        </p>
        <div className="mt-2 text-center">
          <a
            href="/"
            className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-silver-500 transition hover:text-amber-300"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> Business owner? Get your own
            review QR
          </a>
        </div>
      </div>

      {toast ? (
        <div
          role="status"
          className="fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
        >
          <div className="flex items-center gap-2 rounded-xl border border-emerald-400/25 bg-ink-900/95 px-4 py-2.5 text-[12px] font-semibold text-emerald-200 shadow-lg backdrop-blur">
            <Check className="h-4 w-4" aria-hidden="true" />
            {toast}
          </div>
        </div>
      ) : null}

      {lowOpen && lowRating ? (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-black/75 p-3 backdrop-blur-sm"
          onClick={() => setLowOpen(false)}
        >
          <div className="flex min-h-full items-center justify-center">
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="private-title"
              onClick={(event) => event.stopPropagation()}
              className="my-4 w-full max-w-md rounded-3xl border border-white/10 bg-ink-900 p-5 text-left shadow-[0_40px_120px_-40px_rgba(0,0,0,0.95)]"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                    <MessageSquare className="h-3 w-3" aria-hidden="true" /> Private feedback
                  </span>
                  <h2 id="private-title" className="mt-2 text-[16px] font-semibold text-white">
                    What went wrong?
                  </h2>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-silver-400">
                    Send a {rating}-star note to {business} privately. If you would rather post
                    publicly, close this and use &quot;Post on Google anyway&quot;.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLowOpen(false)}
                  aria-label="Close private feedback"
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-silver-400 transition hover:bg-white/[0.08] hover:text-white"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {drafts.length > 0 ? (
                <ul className="mt-3 max-h-[34vh] space-y-1.5 overflow-y-auto pr-0.5">
                  {drafts.map((draft, index) => {
                    const active = !customText && selected === index;
                    return (
                      <li key={`modal-${rating}-${index}`}>
                        <button
                          type="button"
                          onClick={() => pickDraft(index)}
                          aria-pressed={active}
                          className={clsx(
                            "flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-left transition",
                            active
                              ? "border-amber-500/50 bg-amber-500/[0.09]"
                              : "border-white/[0.08] bg-white/[0.02] hover:border-white/20 hover:bg-white/[0.05]"
                          )}
                        >
                          <span
                            className={clsx(
                              "mt-0.5 grid h-4 w-4 shrink-0 place-items-center rounded-full border",
                              active
                                ? "border-amber-400 bg-amber-400 text-ink-950"
                                : "border-white/25 text-transparent"
                            )}
                          >
                            <Check className="h-3 w-3" aria-hidden="true" />
                          </span>
                          <span className="text-[11.5px] leading-relaxed text-silver-200">
                            {draft}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : null}

              <label className="mt-3 block">
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-500">
                  Or say it in your own words
                </span>
                <textarea
                  value={customText}
                  onChange={(event) => setCustomText(event.target.value)}
                  rows={3}
                  maxLength={600}
                  placeholder="Staff was rude, order took too long…"
                  className="mt-1.5 w-full resize-none rounded-xl border border-white/10 bg-ink-950/70 px-3 py-2.5 text-[12px] leading-relaxed text-silver-100 placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                />
              </label>

              {actionError ? (
                <p
                  role="alert"
                  className="mt-2 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 py-1.5 text-[11px] text-red-300"
                >
                  {actionError}
                </p>
              ) : null}

              <button
                type="button"
                onClick={() => void submitLowRating()}
                disabled={!selectedText || sending}
                className="mt-3 inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-[12.5px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {sending ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <MessageSquare className="h-4 w-4" aria-hidden="true" />
                )}
                {sending ? "Sending…" : "Send feedback privately"}
              </button>
              <p className="mt-2 text-center text-[10px] leading-relaxed text-silver-600">
                Sent only to this business to store and act on. No account needed and it never goes
                public.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLowOpen(false);
                  void postReview();
                }}
                disabled={!selectedText}
                className="mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg px-3 text-[11px] font-semibold text-silver-400 transition hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                Post this publicly on Google instead
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {thankYou ? (
        <ThankYou
          business={businessWithPlace}
          onClose={() => setThankYou(false)}
          onEase={(easy) =>
            void recordEvent({
              slug,
              restaurantId: restaurantId || data?.restaurant.id || "",
              brandId: data?.restaurant.brandId || "",
              qrId,
              type: "ease",
              rating: easy ? 5 : 1,
            })
          }
        />
      ) : null}

      <button
        type="button"
        onClick={() => setToast("")}
        className="sr-only"
        aria-label="Dismiss notification"
      >
        <X className="h-4 w-4" />
      </button>
    </ProductShell>
  );
}
