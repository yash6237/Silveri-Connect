import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { singleProductLimits, type Product } from "../data";
import type { PublicPlan } from "../lib/public-plans";
import { NO_PRICES } from "../lib/plans";
import { PlanPrice, PointList } from "./PlanPrice";
import { Mockup } from "./Mockup";
import { Badge } from "./ui";

type ProductModalProps = {
  product: Product;
  /** The single-product plan from the catalogue, when it is sold. */
  plan?: PublicPlan;
  onClose: () => void;
};

export function ProductModal({ product, plan, onClose }: ProductModalProps) {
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
              <div className="mt-5">
                <PointList points={plan?.points ?? product.features} missing={singleProductLimits} />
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

            <div className="mt-5 rounded-xl border border-white/10 bg-white/[0.03] p-4">
              <PlanPrice
                plan={plan ?? { id: product.id, label: product.name, tier: "single", prices: NO_PRICES, description: "", points: [], products: [] }}
                onLeave={() => {
                  restoreFocusRef.current = false;
                  onClose();
                }}
              />
            </div>

            <p className="mt-3 text-center text-[10.5px] leading-relaxed text-silver-500">
              Your account starts after our team approves it. Need a dashboard? See the packages below.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
