import { ExternalLink } from "lucide-react";
import { menuLink, publicLink, queueLink, rewardLink } from "../../../lib/app-api";
import type { ProductKey } from "../../../lib/entitlements";
import { LinkShareActions } from "../LinkShareActions";

const LINKS: Record<ProductKey, { label: string; name: string; share: string; url: (ref: string) => string }> = {
  review: { label: "User review page link", name: "review page", share: "Leave a review for", url: publicLink },
  menu: { label: "User menu link", name: "menu", share: "View the menu for", url: menuLink },
  queue: { label: "User queue page link", name: "waiting queue", share: "Join the waiting queue at", url: queueLink },
  rewards: { label: "User reward page link", name: "rewards", share: "Collect rewards at", url: rewardLink },
};

/** One link row, repeated identically on every product page. */
export function TabLinkCard({ product, storeRef, storeName }: { product: ProductKey; storeRef: string; storeName: string }) {
  const link = LINKS[product];
  const url = link.url(storeRef);
  return (
    <section
      data-tab-link
      className="flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
    >
      <div className="min-w-0">
        <p className="text-[12px] font-semibold text-white">{link.label}</p>
        <p className="mt-0.5 break-all text-[10.5px] text-silver-500">{url}</p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        <LinkShareActions url={url} title={`${storeName} ${link.name}`} text={`${link.share} ${storeName}`} copyLabel="Copy link" />
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-[11px] font-bold text-ink-950 transition hover:bg-amber-400"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" /> Open
        </a>
      </div>
    </section>
  );
}
