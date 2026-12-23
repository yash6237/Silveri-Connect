import { LogOut } from "lucide-react";
import type { Restaurant } from "../../../lib/app-api";
import { PRODUCT_LABEL, type ProductKey } from "../../../lib/entitlements";
import { ConfirmProvider } from "../../ui/ConfirmDialog";
import { BusinessLogo } from "../BusinessLogo";
import { ProductShell } from "../ProductShell";
import { ProductCards } from "./InsightsPanel";
import { MenuManager } from "./MenuManager";
import { OwnerReviewsPanel } from "./OwnerReviewsPanel";
import { QueueUsers } from "./QueueUsers";
import { RewardConsole } from "./RewardConsole";
import { TabLinkCard } from "./TabLinkCard";

/**
 * Single product plan (no dashboard): one page with the basic numbers and the
 * list. The server refuses every edit; only calling a guest and deciding a
 * reward stay possible, because nobody else could do it for the business.
 */
export function SingleOwnerPage({
  credential,
  restaurant,
  product,
  onSignOut,
}: {
  credential: string;
  restaurant: Restaurant;
  product: ProductKey | undefined;
  onSignOut: () => void;
}) {
  const plan = restaurant.subscription;
  return (
    <ConfirmProvider>
      <ProductShell maxWidth="max-w-6xl" label={product ? PRODUCT_LABEL[product] : "Account"}>
        <div className="space-y-4">
          <header className="flex flex-wrap items-center gap-3">
            <BusinessLogo logo={restaurant.logo} name={restaurant.name} className="h-12 w-12 rounded-xl border border-white/10 bg-white/[0.04] text-[14px] font-bold text-silver-200" />
            <div className="min-w-0 flex-1">
              <h1 className="break-words font-display text-xl font-semibold text-white">{restaurant.name}</h1>
              <p className="text-[12px] text-silver-400">
                {plan?.planLabel || plan?.plan}
                {plan?.endDate ? ` · Ends on ${plan.endDate}` : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 px-3 text-[11.5px] font-semibold text-silver-300 hover:text-white"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" /> Sign out
            </button>
          </header>
          {product ? (
            <TabLinkCard product={product} storeRef={restaurant.storeCode || restaurant.slug || ""} storeName={restaurant.name} />
          ) : (
            <p className="text-[12.5px] text-silver-400">No product is active on this plan. Contact Silveri Connect.</p>
          )}
          {product === "review" ? (
            <>
              <ProductCards credential={credential} />
              <OwnerReviewsPanel credential={credential} />
            </>
          ) : null}
          {product === "menu" ? (
            <>
              <ProductCards credential={credential} />
              <MenuManager credential={credential} view="items" readOnly />
            </>
          ) : null}
          {product === "queue" ? <QueueUsers credential={credential} canAdd={false} /> : null}
          {product === "rewards" ? <RewardConsole credential={credential} /> : null}
        </div>
      </ProductShell>
    </ConfirmProvider>
  );
}
