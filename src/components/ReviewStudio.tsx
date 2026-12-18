import { useEffect, useMemo, useState } from "react";
import { QRCodeCanvas } from "qrcode.react";
import {
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  QrCode,
  Smartphone,
  Star,
} from "lucide-react";
import {
  buildReviewUrl,
  EMPTY_CONFIG,
  slugify,
  type ReviewConfig,
} from "../lib/review";
import { Reveal, Section, SectionHead } from "./ui";

const STORAGE_KEY = "silveri_review_config";
const QR_CANVAS_ID = "silveri-review-qr-canvas";
// Real page with the real flow (including the 1-2 star private feedback popup).
// Analytics/feedback for this slug are discarded server-side.
const DEMO_PATH = "/review/silveri-demo";
// `qr=demo` also acts as a one-time cache-buster for phones that cached the
// older page.
const DEMO_QR_URL =
  typeof window !== "undefined"
    ? `${window.location.origin}${DEMO_PATH}?qr=demo`
    : `https://silveri-connect.netlify.app${DEMO_PATH}?qr=demo`;

type CopyState = "idle" | "copied" | "error";

function readStored(): ReviewConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...EMPTY_CONFIG };
    const parsed = JSON.parse(raw) as Partial<ReviewConfig>;
    return {
      business: typeof parsed.business === "string" ? parsed.business : "",
      google: typeof parsed.google === "string" ? parsed.google : "",
      items: typeof parsed.items === "string" ? parsed.items : "",
    };
  } catch {
    return { ...EMPTY_CONFIG };
  }
}

async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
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

export function ReviewStudio() {
  const [config, setConfig] = useState<ReviewConfig>(readStored);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const hasBusiness = config.business.trim().length > 0;
  const reviewUrl = useMemo(() => {
    const url = buildReviewUrl(config);
    return hasBusiness ? url : DEMO_QR_URL;
  }, [config, hasBusiness]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      /* storage may be unavailable */
    }
  }, [config]);

  const update = (key: keyof ReviewConfig, value: string) => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const handleDownload = () => {
    const canvas = document.getElementById(QR_CANVAS_ID) as HTMLCanvasElement | null;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `${slugify(config.business)}-review-qr.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  const handleCopyLink = async () => {
    const ok = await copyText(reviewUrl);
    setCopyState(ok ? "copied" : "error");
    window.setTimeout(() => setCopyState("idle"), 2200);
  };

  const openPreview = () => {
    window.open(reviewUrl, "_blank", "noopener,noreferrer");
  };

  return (
    <Section id="review-studio" ariaLabel="QR review studio">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="QR review studio"
              title={
                <>
                  Make leaving a review{" "}
                  <span className="text-amber-300">the easy part.</span>
                </>
              }
              description="Owners print a QR in seconds. Guests scan, pick a star and post a ready-to-send review on Google — no app and no typing."
            />
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-silver-400">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
                <QrCode className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" /> Instant QR
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
                <Star className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" /> 1–5 star flow
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-3 py-1.5">
                <ExternalLink className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" /> Push to Google
              </span>
            </div>
          </div>
        </Reveal>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1fr_0.85fr]">
          {/* Owner form */}
          <Reveal className="h-full">
            <div className="panel h-full p-5 sm:p-6">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
                  <QrCode className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[13.5px] font-semibold text-white">Business owner setup</p>
                  <p className="text-[11px] text-silver-500">Fill this once, QR updates live.</p>
                </div>
              </div>

              <div className="mt-5 space-y-4">
                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Business name
                  </span>
                  <input
                    value={config.business}
                    onChange={(event) => update("business", event.target.value)}
                    placeholder="Café Silveri"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                </label>

                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Google review link
                  </span>
                  <input
                    value={config.google}
                    onChange={(event) => update("google", event.target.value)}
                    placeholder="https://g.page/r/…/review"
                    inputMode="url"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                  <span className="mt-1 block text-[10.5px] leading-relaxed text-silver-500">
                    Paste your Google “write a review” link. Blank? We fall back to a Google
                    search for your business.
                  </span>
                </label>

                <label className="block">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-silver-400">
                    Popular items <span className="text-silver-600">(optional)</span>
                  </span>
                  <input
                    value={config.items}
                    onChange={(event) => update("items", event.target.value)}
                    placeholder="butter chicken, cold coffee"
                    className="mt-1.5 min-h-[44px] w-full rounded-xl border border-white/10 bg-ink-950/70 px-3.5 text-sm text-white placeholder:text-silver-600 focus:border-amber-500/50 focus:outline-none"
                  />
                  <span className="mt-1 block text-[10.5px] leading-relaxed text-silver-500">
                    Added naturally into the review so it sounds like a real customer.
                  </span>
                </label>
              </div>

              <div className="mt-5 grid gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={handleDownload}
                  disabled={!hasBusiness}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-amber-500 px-3 text-[12px] font-bold text-ink-950 shadow-amber transition hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Download className="h-4 w-4" aria-hidden="true" /> Generate QR
                </button>
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/[0.12] bg-white/[0.03] px-3 text-[12px] font-semibold text-silver-200 transition hover:bg-white/[0.07]"
                >
                  {copyState === "copied" ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-400" aria-hidden="true" /> Link copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" /> Copy review link
                    </>
                  )}
                </button>
              </div>
            </div>
          </Reveal>

          {/* QR preview */}
          <Reveal delay={0.06} className="h-full">
            <div className="relative flex h-full flex-col items-center justify-center overflow-hidden rounded-3xl border border-amber-500/25 bg-gradient-to-br from-amber-500/[0.1] via-ink-800 to-ink-900 p-6 text-center">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[radial-gradient(circle,rgba(245,166,35,0.22),transparent_65%)]"
              />
              <span className="eyebrow relative">
                <span className="h-px w-6 bg-amber-500/80" aria-hidden="true" />
                Your review QR
              </span>

              <div className="relative mt-4 rounded-2xl border border-white/10 bg-white p-3 shadow-[0_24px_60px_-30px_rgba(0,0,0,0.9)]">
                <QRCodeCanvas
                  id={QR_CANVAS_ID}
                  value={reviewUrl}
                  size={1024}
                  level="M"
                  marginSize={2}
                  bgColor="#ffffff"
                  fgColor="#080604"
                  className="block"
                  style={{ width: 152, height: 152 }}
                />
              </div>
              <button
                type="button"
                onClick={() => window.open(DEMO_QR_URL, "_blank", "noopener,noreferrer")}
                className="relative mt-4 inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 text-[11px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                Generate QR preview
              </button>

              <p className="relative mt-4 max-w-[16rem] text-[12px] font-semibold text-white">
                {hasBusiness ? config.business.trim() : "Add your business name"}
              </p>
              <p className="relative mt-1 max-w-[17rem] text-[10.5px] leading-relaxed text-silver-500">
                Print this QR on your counter or table. Customers scan, rate and post — no app
                needed.
              </p>

              <button
                type="button"
                onClick={openPreview}
                className="relative mt-4 inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3.5 text-[11.5px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" /> Preview customer page
              </button>
            </div>
          </Reveal>
        </div>

        {/* How it works */}
        <Reveal delay={0.08}>
          <div className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              {
                step: "1",
                title: "Business owner generates QR",
                body: "Add your business name and Google link. Download the QR in one click.",
                icon: QrCode,
              },
              {
                step: "2",
                title: "Customer scans & rates",
                body: "They tap 1–5 stars. Each rating has a clear label like Poor or Excellent.",
                icon: Smartphone,
              },
              {
                step: "3",
                title: "Copy or push to Google",
                body: "The review is written for them. One tap copies it and opens Google.",
                icon: Star,
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.step}
                  className="rounded-2xl border border-white/10 bg-ink-800/50 p-4"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.04] text-amber-400">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-silver-500">
                      Step {item.step}
                    </span>
                  </div>
                  <p className="mt-2.5 text-[13px] font-semibold text-white">{item.title}</p>
                  <p className="mt-1 text-[11.5px] leading-relaxed text-silver-500">{item.body}</p>
                </div>
              );
            })}
          </div>
        </Reveal>

        <Reveal delay={0.12}>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-ink-800/40 px-4 py-3">
            <p className="text-[11.5px] text-silver-400">
              Want this wired to your Google Business Profile and review dashboard?
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href="/admin"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.03] px-3.5 text-[11.5px] font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
              >
                <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                Agency console
              </a>
              <a
                href="#start"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-3.5 text-[11.5px] font-bold text-ink-950 transition hover:bg-amber-400"
              >
                Get the full review suite
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
