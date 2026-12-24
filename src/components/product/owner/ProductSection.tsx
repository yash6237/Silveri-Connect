import type { ProductKey } from "../../../lib/entitlements";
import { PRODUCT_LABEL } from "../../../lib/entitlements";
import { HoverTabs } from "../../ui/HoverTabs";
import { ReviewTextsEditor } from "../admin/ReviewTextsEditor";
import { HistoryPanel } from "./HistoryPanel";
import { MenuManager } from "./MenuManager";
import { OwnerCategoriesPanel } from "./OwnerCategoriesPanel";
import { OwnerReviewsPanel } from "./OwnerReviewsPanel";
import { QueueConsole } from "./QueueConsole";
import { QueueUsers } from "./QueueUsers";
import { RewardConsole } from "./RewardConsole";
import { TabLinkCard } from "./TabLinkCard";

export type ProductTab =
  | "texts"
  | "texts-categories"
  | "review-feedback"
  | "review-activity"
  | "menu-categories"
  | "menu"
  | "menu-activity"
  | "queue"
  | "queue-users"
  | "queue-waiting"
  | "queue-activity"
  | "rewards"
  | "rewards-activity";

/** Child pages of every product: the owner sidebar, the in-page tabs and the super admin use this list. */
export const SECTIONS: Record<ProductKey, Array<{ id: ProductTab; label: string }>> = {
  review: [
    { id: "texts", label: "Review texts" },
    { id: "texts-categories", label: "Categories" },
    { id: "review-feedback", label: "User reviews" },
    { id: "review-activity", label: "Activity log" },
  ],
  menu: [
    { id: "menu-categories", label: "Category" },
    { id: "menu", label: "Menu items" },
    { id: "menu-activity", label: "Activity log" },
  ],
  queue: [
    { id: "queue", label: "Live queue" },
    { id: "queue-users", label: "Queue users" },
    { id: "queue-waiting", label: "Waiting list" },
    { id: "queue-activity", label: "Activity log" },
  ],
  rewards: [
    { id: "rewards", label: "User rewards" },
    { id: "rewards-activity", label: "Activity log" },
  ],
};
export const PRODUCTS = Object.keys(SECTIONS) as ProductKey[];

/** One product of one business: its link, its child tabs and the open page. */
export function ProductSection({
  product,
  tab,
  onTab,
  credential,
  storeRef,
  storeName,
}: {
  product: ProductKey;
  tab: ProductTab;
  onTab: (tab: ProductTab) => void;
  credential: string;
  storeRef: string;
  storeName: string;
}) {
  return (
    <>
      <TabLinkCard product={product} storeRef={storeRef} storeName={storeName} />
      <HoverTabs
        label={`${PRODUCT_LABEL[product]} sections`}
        options={SECTIONS[product]}
        value={tab}
        onChange={onTab}
      />
      {tab === "texts" ? (
        <ReviewTextsEditor scope="owner" credential={credential} />
      ) : tab === "texts-categories" ? (
        <OwnerCategoriesPanel credential={credential} />
      ) : tab === "review-feedback" ? (
        <OwnerReviewsPanel credential={credential} />
      ) : tab === "menu-categories" || tab === "menu" ? (
        <MenuManager
          credential={credential}
          view={tab === "menu" ? "items" : "categories"}
          onView={(view) => onTab(view === "items" ? "menu" : "menu-categories")}
        />
      ) : tab === "queue" ? (
        <QueueConsole credential={credential} />
      ) : tab === "queue-users" || tab === "queue-waiting" ? (
        <QueueUsers key={tab} credential={credential} waitingOnly={tab === "queue-waiting"} />
      ) : tab === "rewards" ? (
        <RewardConsole credential={credential} />
      ) : (
        <HistoryPanel key={tab} credential={credential} kindFilter={product === "rewards" ? "reward" : product} />
      )}
    </>
  );
}
