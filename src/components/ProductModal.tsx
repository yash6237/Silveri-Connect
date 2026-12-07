import { useEffect, useRef } from "react";
import { ArrowRight, Check, Plus, X } from "lucide-react";
import type { Product } from "../data";
import { Mockup } from "./Mockup";
import { Badge } from "./ui";

type ProductModalProps = {
  product: Product;
  selected: boolean;
  onClose: () => void;
  onToggle: (id: string) => void;
};

export function ProductModal({ product, selected, onClose, onToggle }: ProductModalProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const previousRef = useRef<HTMLElement | null>(null);
  const restoreFocusRef = useRef(true);
  const onCloseRef = useRef(onClose);
  const Icon = product.icon;

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    previousRef.current = document.activeElement as HTMLElement | null;
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = panelRef.current;
      if (!panel) return;
      const focusable = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
      ).filter((element) => element.getClientRects().length > 0);
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = originalOverflow;
      if (restoreFocusRef.current) previousRef.current?.focus();
    };
  }, []);

  return (
    <div
      className="fixed inset-0 z-[80] grid place-items-center overflow-y-auto bg-ink-950/80 p-4 backdrop-blur-sm"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`preview-title-${product.id}`}
        aria-describedby={`preview-desc-${product.id}`}
        className="relative max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-white/10 bg-ink-900 shadow-[0_40px_120px_-30px_rgba(0,0,0,0.95)]"
      >
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close product preview"
          className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-xl border border-white/10 bg-ink-950/80 text-silver-300 transition hover:bg-white/[0.08] hover:text-white"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>

        <div className="grid md:grid-cols-[1.05fr_0.95fr]">
          <div className="relative overflow-hidden border-b border-white/10 bg-[radial-gradient(circle_at_35%_20%,rgba(245,166,35,0.14),transparent_55%),linear-gradient(160deg,#17110c,#080604)] p-5 sm:p-7 md:border-b-0 md:border-r">
            <div className="relative">
              <Mockup kind={product.mockup} className="h-64 sm:h-80" />
              <div className="mt-4 flex flex-wrap gap-1.5">
                {product.features.map((feature) => (
                  <span
                    key={feature}
                    className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] px-2 py-1 text-[10.5px] text-silver-300"
                  >
                    <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                    {feature}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="grid h-10 w-10 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span className="text-[10.5px] font-semibold uppercase tracking-[0.16em] text-silver-500">
                {product.category}
              </span>
              {product.badge ? <Badge tone={product.badgeTone ?? "silver"}>{product.badge}</Badge> : null}
            </div>

            <h2
              id={`preview-title-${product.id}`}
              className="mt-4 text-2xl font-semibold leading-tight text-white sm:text-[1.7rem]"
            >
              {product.name}
            </h2>
            <p className="mt-2 text-sm font-medium leading-snug text-silver-200">
              {product.tagline}
            </p>
            <p
              id={`preview-desc-${product.id}`}
              className="mt-3 text-[13.5px] leading-relaxed text-silver-400"
            >
              {product.description}
            </p>

            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
              <div className="text-[9.5px] uppercase tracking-[0.16em] text-silver-500">
                Pricing
              </div>
              <div className="mt-1 text-lg font-semibold text-white">{product.price}</div>
            </div>

            <div className="mt-5 space-y-2.5">
              <button
                type="button"
                onClick={() => onToggle(product.id)}
                aria-pressed={selected}
                className={
                  selected
                    ? "inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-emerald-400/30 bg-emerald-400/10 text-sm font-semibold text-emerald-300"
                    : "inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] text-sm font-semibold text-silver-200 transition hover:border-amber-500/30 hover:text-amber-300"
                }
              >
                {selected ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Plus className="h-4 w-4" aria-hidden="true" />
                )}
                {selected ? "Added to your stack" : "Add to your stack"}
              </button>

              <a
                href="#start"
                onClick={() => {
                  restoreFocusRef.current = false;
                  window.dispatchEvent(new Event("silveri:stack"));
                  onClose();
                }}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-ink-950 shadow-amber transition hover:bg-amber-400"
              >
                Start free with this tool
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <p className="mt-3 text-center text-[10.5px] leading-relaxed text-silver-500">
              No app needed for your customers. Setup in minutes.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
