import { useEffect, useMemo, useState } from "react";
import clsx from "clsx";
import { ArrowRight, Check, Plus, X } from "lucide-react";
import { coreProducts, type Category, type Product } from "../data";
import { Mockup } from "./Mockup";
import { ProductModal } from "./ProductModal";
import { Badge, Reveal, Section, SectionHead } from "./ui";

/**
 * The public site shows the four tools the client actually sells on the
 * landing page: AI review, digital QR menu, digital rewards and waiting queue.
 */
const landingCategories: Category[] = ["Reviews", "Menu & Orders", "Loyalty", "Queue & Booking"];
const categories = landingCategories;
const products = coreProducts;

type Filter = "All" | Category;

const stackKey = "silveri_stack";

function readStack(): string[] {
  try {
    const raw = sessionStorage.getItem(stackKey);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id): id is string => typeof id === "string");
  } catch {
    return [];
  }
}

export function Products() {
  const [filter, setFilter] = useState<Filter>("All");
  const [stack, setStack] = useState<string[]>(readStack);
  const [preview, setPreview] = useState<Product | null>(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(stackKey, JSON.stringify(stack));
      window.dispatchEvent(new Event("silveri:stack"));
    } catch {}
  }, [stack]);

  const visible = useMemo(
    () => (filter === "All" ? products : products.filter((p) => p.category === filter)),
    [filter]
  );

  const toggle = (id: string) => {
    setStack((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  return (
    <Section id="products" ariaLabel="All Silveri Connect products">
      <div className="container-x">
        <Reveal>
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <SectionHead
              eyebrow="Four tools, one toolkit"
              title={
                <>
                  Everything a local business needs,{" "}
                  <span className="text-silver-400">in one place.</span>
                </>
              }
              description="AI reviews, digital QR menus, digital rewards and a waiting queue — start with one and add the rest without a rebuild."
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

        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((product, index) => {
            const Icon = product.icon;
            const selected = stack.includes(product.id);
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

                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {product.features.map((feature) => (
                      <li
                        key={feature}
                        className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/[0.03] px-2 py-1 text-[10.5px] text-silver-400"
                      >
                        <Check className="h-2.5 w-2.5 text-emerald-400" aria-hidden="true" />
                        {feature}
                      </li>
                    ))}
                  </ul>

                  <div className="mt-auto flex items-end justify-between gap-3 pt-5">
                    <div>
                      <div className="text-[9.5px] uppercase tracking-[0.16em] text-silver-500">
                        Pricing
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-white">
                        {product.price}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggle(product.id)}
                      aria-pressed={selected}
                      aria-label={
                        selected
                          ? `Added to your stack: ${product.name}. Click to remove`
                          : `Add to stack: ${product.name}`
                      }
                      className={clsx(
                        "inline-flex min-h-[44px] items-center gap-1.5 rounded-lg border px-3 text-[11.5px] font-semibold transition",
                        selected
                          ? "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
                          : "border-white/[0.12] bg-white/[0.03] text-silver-300 hover:border-amber-500/30 hover:text-amber-300"
                      )}
                    >
                      {selected ? (
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {selected ? "Added" : "Add to stack"}
                    </button>
                  </div>
                </article>
              </Reveal>
            );
          })}
        </div>
      </div>

      {stack.length > 0 ? (
        <div className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-40 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[26rem]">
          <div className="glass flex w-full items-center gap-3 rounded-2xl border border-amber-500/20 px-3 py-2.5 shadow-glow">
            <div
              aria-live="polite"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-amber-500 font-display text-base font-bold text-ink-950"
            >
              {stack.length}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-[9.5px] uppercase tracking-[0.16em] text-silver-500">
                <span>Your stack</span>
                <span className="h-1 w-1 rounded-full bg-emerald-400" aria-hidden="true" />
                <span className="text-emerald-300">Ready</span>
              </div>
              <div className="no-scrollbar mt-1 flex gap-1.5 overflow-x-auto">
                {stack.map((id) => {
                  const item = products.find((product) => product.id === id);
                  if (!item) return null;
                  return (
                    <span
                      key={id}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-white/10 bg-white/[0.04] py-1 pl-2 pr-1 text-[10px] text-silver-300"
                    >
                      {item.name}
                      <button
                        type="button"
                        onClick={() => toggle(id)}
                        aria-label={`Remove ${item.name} from your stack`}
                        className="grid h-4 w-4 place-items-center rounded text-silver-500 transition hover:text-white"
                      >
                        <X className="h-2.5 w-2.5" aria-hidden="true" />
                      </button>
                    </span>
                  );
                })}
              </div>
            </div>
            <a
              href="#start"
              onClick={() => window.dispatchEvent(new Event("silveri:stack"))}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
            >
              Start now
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      ) : null}

      {preview ? (
        <ProductModal
          product={preview}
          selected={stack.includes(preview.id)}
          onClose={() => setPreview(null)}
          onToggle={toggle}
        />
      ) : null}
    </Section>
  );
}
