import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Loader2 } from "lucide-react";
import clsx from "clsx";
import { openClientConsole, type Restaurant } from "../../../lib/app-api";
import { PRODUCT_LABEL, scopeFromFeatures, type ProductKey } from "../../../lib/entitlements";
import { BusinessLogo } from "../BusinessLogo";
import { CustomersPanel } from "../owner/CustomersPanel";
import { HistoryPanel } from "../owner/HistoryPanel";
import { InsightsPanel } from "../owner/InsightsPanel";
import { PRODUCTS, ProductSection, SECTIONS, type ProductTab } from "../owner/ProductSection";

type Page = "numbers" | ProductKey | "customers" | "history";

/**
 * The super admin inside one client's console. It renders the owner's own
 * pages, so whatever a client can do here is always the same for both.
 */
export function ManageBusiness({
  token,
  business,
  product,
  onBack,
}: {
  token: string;
  business: Restaurant;
  /** Opened from one product's page: only that product can be managed. Empty means all of them. */
  product?: ProductKey;
  onBack: () => void;
}) {
  const products = useMemo(() => {
    const features = (business as unknown as { features?: string[] }).features;
    const scope = scopeFromFeatures(Array.isArray(features) ? features : [], business.modules);
    return PRODUCTS.filter((key) => scope[key] && (!product || key === product));
  }, [business, product]);
  const first = product ?? "numbers";
  const [page, setPage] = useState<Page>(first);
  const [tab, setTab] = useState<ProductTab>(SECTIONS[first === "numbers" ? "review" : first][0].id);
  const [credential, setCredential] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    setCredential("");
    setError("");
    openClientConsole(token, business.id)
      .then((data) => current && setCredential(data.token))
      .catch((err) => current && setError(err instanceof Error ? err.message : "Could not open this business."));
    return () => {
      current = false;
    };
  }, [token, business.id]);

  const pages: Array<{ id: Page; label: string }> = [
    ...(product ? [] : [{ id: "numbers" as const, label: "Dashboard" }]),
    ...products.map((key) => ({ id: key, label: PRODUCT_LABEL[key] })),
    ...(products.includes("review") ? [{ id: "customers" as const, label: "Customer review" }] : []),
    ...(product ? [] : [{ id: "history" as const, label: "Client history" }]),
  ];
  const open = (next: Page) => {
    setPage(next);
    if (next in SECTIONS) setTab(SECTIONS[next as ProductKey][0].id);
  };

  return (
    <div className="mt-5 space-y-4">
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-ink-900/60 p-3.5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-300 transition hover:border-white/30 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" /> Back to list
        </button>
        <BusinessLogo
          logo={business.logo}
          name={business.name}
          className="h-9 w-9 shrink-0 rounded-lg border border-white/10 bg-white/[0.04] text-[10px] font-bold uppercase text-silver-200"
        />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[14px] font-semibold text-white">
            {business.name}
            {product ? ` · ${PRODUCT_LABEL[product]}` : ""}
          </h2>
          <p className="text-[11px] text-silver-500">
            You are working as super admin. Changes go live for this client and are saved in the activity log.
          </p>
        </div>
      </div>

      {pages.length > 1 ? (
      <div className="flex flex-wrap gap-1.5" role="group" aria-label={`Pages of ${business.name}`}>
        {pages.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-pressed={page === item.id}
            onClick={() => open(item.id)}
            className={clsx(
              "inline-flex min-h-[36px] items-center rounded-lg border px-3 text-[11.5px] font-semibold transition",
              page === item.id
                ? "border-amber-400/40 bg-amber-400/10 text-amber-200"
                : "border-white/10 text-silver-400 hover:border-white/30 hover:text-white"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      ) : null}

      {product && !products.length ? (
        <p className="rounded-xl border border-dashed border-white/15 px-3.5 py-3 text-[12px] text-silver-400">
          {business.name} does not have {PRODUCT_LABEL[product]} in its plan.
        </p>
      ) : error ? (
        <p role="alert" className="rounded-xl border border-red-500/25 bg-red-500/10 px-3.5 py-2.5 text-[12px] text-red-300">
          {error}
        </p>
      ) : !credential ? (
        <p className="flex items-center gap-2 py-6 text-[12px] text-silver-400">
          <Loader2 className="h-4 w-4 animate-spin text-amber-400" aria-hidden="true" /> Opening {business.name}…
        </p>
      ) : page === "numbers" ? (
        <InsightsPanel credential={credential} from="" to="" />
      ) : page === "customers" ? (
        <CustomersPanel credential={credential} />
      ) : page === "history" ? (
        <HistoryPanel key="history" credential={credential} />
      ) : (
        <div key={page} className="space-y-4">
          <ProductSection
            product={page}
            tab={tab}
            onTab={setTab}
            credential={credential}
            storeRef={business.storeCode || business.slug || ""}
            storeName={business.name}
          />
        </div>
      )}
    </div>
  );
}
