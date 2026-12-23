import { MapPin, Pencil } from "lucide-react";
import { brandLink, type StoreInfo } from "../../lib/app-api";
import { storePlace } from "../../lib/store";
import clsx from "clsx";
import { BusinessLogo } from "./BusinessLogo";

const VERB: Record<"review" | "menu" | "queue", string> = {
  review: "You're reviewing",
  menu: "You're viewing the menu at",
  queue: "You're queuing at",
};

/**
 * Always-on store identity. A chain guest must never wonder which outlet they
 * are rating, so this line is rendered on every public page with a Change link
 * back to the brand's store finder.
 */
export function StoreIdentity({
  store,
  purpose,
  label,
  className,
  showChange = true,
}: {
  store: Pick<
    StoreInfo,
    | "brandId"
    | "brandName"
    | "name"
    | "logo"
    | "area"
    | "city"
    | "storeNumber"
    | "storeCode"
    | "address"
  > | null;
  purpose: "review" | "menu" | "queue";
  label?: string;
  className?: string;
  /** The review page deliberately has no store switcher per the client brief. */
  showChange?: boolean;
}) {
  if (!store) return null;
  const brand = store.brandName || store.name;
  const place = storePlace(store);
  const detail = label || store.name;
  const showDetail = Boolean(detail) && detail !== brand;
  const editable = Boolean(store.brandId);

  return (
    <div
      className={clsx(
        "mt-3 flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] px-3 py-2",
        className
      )}
    >
      <BusinessLogo
        logo={store.logo}
        name={brand}
        fallback={<MapPin className="h-3.5 w-3.5" aria-hidden="true" />}
        className="h-7 w-7 shrink-0 rounded-lg border border-amber-500/20 bg-amber-500/10 text-[10px] font-bold uppercase text-amber-300"
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-silver-500">
          {VERB[purpose]}
        </p>
        <p className="truncate text-[11.5px] font-medium text-silver-200">
          {brand}
          {showDetail ? (
            <>
              <span className="text-silver-500"> · </span>
              {detail}
            </>
          ) : null}
          {place ? (
            <>
              <span className="text-silver-500"> · </span>
              <span className="text-silver-400">{place}</span>
            </>
          ) : null}
          {store.storeCode ? (
            <span className="ml-1 font-mono text-[9.5px] text-silver-600">
              /{store.storeCode}
            </span>
          ) : null}
        </p>
      </div>
      {editable && showChange ? (
        <a
          href={brandLink(store.brandId, purpose, store.storeCode)}
          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold text-amber-300 transition hover:bg-amber-500/20"
        >
          <Pencil className="h-3 w-3" aria-hidden="true" /> Change
        </a>
      ) : null}
    </div>
  );
}
