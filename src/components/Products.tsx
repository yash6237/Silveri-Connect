import { useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowRight } from "lucide-react";
import { categories, coreProducts, singleProductLimits, type Category, type Product } from "../data";
import { planOffers } from "../lib/plans";
import { usePublicPlans, type PublicPlan } from "../lib/public-plans";
import { inr, PointList } from "./PlanPrice";
import { Mockup } from "./Mockup";
import { ProductModal } from "./ProductModal";
import { Badge, Reveal, Section, SectionHead } from "./ui";

/**
 * The public site shows the four tools the client actually sells on the
 * landing page: AI review, digital QR menu, digital rewards and waiting queue.
 */
const products = coreProducts;
const fromPrice = (plan: PublicPlan) => {
  const offer = planOffers(plan)[0];
  return offer ? `${inr(offer.price)} / ${offer.label.toLowerCase()}` : "Price on request";
};

type Filter = "All" | Category;

export function Products() {
  const [filter, setFilter] = useState<Filter>("All");
  const [preview, setPreview] = useState<Product | null>(null);

  const { plans } = usePublicPlans();
  const singles = plans.filter((plan) => plan.tier === "single");
  const planOf = (product: Product) => singles.find((plan) => plan.products.length === 1 && plan.products[0] === product.feature);
  // A product type added by the admin has no pages yet: a card and an enquiry only.
  const extra = singles.filter((plan) => plan.products.length === 0);

  const visible = useMemo(
    () => (filter === "All" ? products : products.filter((p) => p.category === filter)),
    [filter]
  );

  return (
    <Section id="products" ariaLabel="All Silveri Connect products">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Four tools, one toolkit"
              title="Single product, without dashboard"
              description="Your customers get the page and the QR. You get a simple page with the basic numbers."
            />
            <p className="shrink-0 text-sm text-silver-500">
              <span className="font-semibold text-white">{visible.length}</span> of{" "}
              {products.length} tools shown
            </p>
          </div>
        </Reveal>

        <Reveal delay={0.05}>
          <div className="no-scrollbar mt-8 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Filter products by category">
            {(["All", ...categories] as Filter[]).map((item) => {
              const active = filter === item;
              return (
                <button
                  key={item}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setFilter(item)}
                  className={clsx(
                    "min-h-[44px] shrink-0 rounded-full border px-3.5 text-[12.5px] font-semibold transition",
                    active
                      ? "border-amber-500/40 bg-amber-500 text-ink-950"
                      : "border-white/10 bg-white/[0.03] text-silver-300 hover:border-white/20 hover:bg-white/[0.06]"
                  )}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </Reveal>

        <div className="mt-7 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {visible.map((product, index) => {
            const Icon = product.icon;
            return (
              <Reveal key={product.id} delay={index * 0.03} className="h-full">
                <article
                  id={`product-${product.id}`}
                  className="group flex h-full scroll-mt-28 flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-5 transition duration-300 hover:-translate-y-1 hover:border-white/20 hover:bg-ink-800/80"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04] text-amber-400">
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <div>
                        <h3 className="text-[15px] font-semibold leading-tight text-white">
                          <button
                            type="button"
                            onClick={() => setPreview(product)}
                            aria-haspopup="dialog"
                            className="text-left transition hover:text-amber-200"
                          >
                            {product.name}
                          </button>
                        </h3>
                        <p className="mt-0.5 text-[10.5px] uppercase tracking-[0.14em] text-silver-500">
                          {product.category}
                        </p>
                      </div>
                    </div>
                    {product.badge ? (
                      <Badge tone={product.badgeTone ?? "silver"}>{product.badge}</Badge>
                    ) : null}
                  </div>

                  <div className="relative mt-4">
                    <Mockup kind={product.mockup} className="h-40" />
                    <button
                      type="button"
                      onClick={() => setPreview(product)}
                      aria-haspopup="dialog"
                      className="group/preview absolute inset-0 grid place-items-center rounded-2xl bg-ink-950/0 transition duration-200 hover:bg-ink-950/45 focus-visible:bg-ink-950/45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
                    >
                      <span className="pointer-events-none rounded-full border border-white/15 bg-ink-950/80 px-3 py-1.5 text-[10.5px] font-semibold text-white opacity-0 transition group-hover/preview:opacity-100 group-focus-visible/preview:opacity-100">
                        Quick preview
                      </span>
                      <span className="sr-only">Open {product.name} preview</span>
                    </button>
                  </div>

                  <p className="mt-4 text-[13.5px] font-medium leading-snug text-silver-200">
                    {product.tagline}
                  </p>
                  <p className="mt-1.5 text-[12.5px] leading-relaxed text-silver-500">
                    {product.description}
                  </p>

                  <div className="mt-4">
                    <PointList points={planOf(product)?.points ?? product.features} missing={singleProductLimits} />
                  </div>

                  <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.16em] text-silver-500">
                        Pricing
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-white">
                        {planOf(product) ? fromPrice(planOf(product)!) : "Price on request"}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreview(product)}
                      aria-haspopup="dialog"
                      aria-label={`Buy now: ${product.name}`}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 text-[11.5px] font-semibold text-amber-200 transition hover:bg-amber-500/20"
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      Buy now
                    </button>
                  </div>
                </article>
              </Reveal>
            );
          })}
          {filter === "All"
            ? extra.map((plan) => (
                <article key={plan.id} className="flex h-full flex-col rounded-2xl border border-white/10 bg-ink-800/50 p-5">
                  <h3 className="text-[15px] font-semibold text-white">{plan.label}</h3>
                  {plan.description ? <p className="mt-2 text-[13px] leading-relaxed text-silver-400">{plan.description}</p> : null}
                  <div className="mt-4"><PointList points={plan.points} /></div>
                  <a href="/#start" className="mt-auto inline-flex min-h-[44px] items-center pt-5 text-[12.5px] font-semibold text-amber-200 hover:text-amber-100">
                    Contact us
                  </a>
                </article>
              ))
            : null}
        </div>
      </div>

      {preview ? (
        <ProductModal product={preview} plan={planOf(preview)} onClose={() => setPreview(null)} />
      ) : null}
    </Section>
  );
}
