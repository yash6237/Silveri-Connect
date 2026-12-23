import type { ReactNode } from "react";
import { Clock, MapPin, Navigation, UtensilsCrossed } from "lucide-react";
import { brandLink, type StoreInfo } from "../../../lib/app-api";
import { storePlace } from "../../../lib/store";
import { BusinessLogo } from "../BusinessLogo";

function mapsUrl(store: StoreInfo): string {
  if (store.id === "demo_business") return "";
  const { lat, lng } = store.geo ?? { lat: null, lng: null };
  const query =
    lat != null && lng != null
      ? `${lat},${lng}`
      : store.address
        ? [store.name, store.address, storePlace(store)].filter(Boolean).join(", ")
        : "";
  return query ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}` : "";
}

/**
 * The same header on every customer page: logo, name, cuisine, address, timing
 * and location. A detail the business has not filled in is left out.
 */
export function BusinessHeader({
  store,
  name,
  note = "",
  badge,
  actions,
  outletPurpose,
}: {
  store: StoreInfo;
  /** Preview pages may show a different name. */
  name?: string;
  /** Replaces the business details, used by previews. */
  note?: string;
  badge?: ReactNode;
  actions?: ReactNode;
  /** Shows a link back to the brand's outlet list for this page type. */
  outletPurpose?: "menu" | "queue";
}) {
  const title = name || store.name;
  const place = storePlace(store);
  const address = [store.address, place && !store.address?.includes(place) ? place : ""].filter(Boolean).join(", ");
  const maps = mapsUrl(store);
  const cuisine = store.type === "restaurant" ? store.cuisine : "";
  const row = "flex items-start gap-1.5 text-[12px] leading-relaxed text-silver-400";
  const icon = "mt-[3px] h-3.5 w-3.5 shrink-0 text-amber-400";

  return (
    <header data-business-header className="rounded-3xl border border-white/10 bg-ink-900/80 p-4 backdrop-blur-xl">
      <div className="flex items-start gap-3">
        <BusinessLogo
          logo={store.logo}
          name={title}
          className="h-14 w-14 shrink-0 rounded-2xl border border-white/10 bg-[radial-gradient(circle_at_32%_28%,#ffffff_0%,#f0ebe2_35%,#c1b8a8_70%,#75695a_100%)] text-[15px] font-bold text-ink-950"
        />
        <div className="min-w-0 flex-1">
          <h1 className="break-words font-display text-[18px] font-semibold leading-snug tracking-tight text-white">
            {title}
          </h1>
          {badge ? <div className="mt-1 flex flex-wrap items-center gap-1.5">{badge}</div> : null}
          {note ? <p className="mt-1 text-[12px] text-silver-500">{note}</p> : null}
        </div>
        {actions ? <div className="flex shrink-0 items-center gap-1.5">{actions}</div> : null}
      </div>
      {note ? null : (
        <div className="mt-3 space-y-1 empty:hidden">
          {cuisine ? (
            <p className={row}>
              <UtensilsCrossed className={icon} aria-hidden="true" />
              <span><span className="sr-only">Cuisine: </span>{cuisine}</span>
            </p>
          ) : null}
          {address ? (
            <p className={row}>
              <MapPin className={icon} aria-hidden="true" />
              <span className="min-w-0 break-words"><span className="sr-only">Address: </span>{address}</span>
            </p>
          ) : null}
          {store.hours ? (
            <p className={row}>
              <Clock className={icon} aria-hidden="true" />
              <span><span className="sr-only">Timing: </span>{store.hours}</span>
            </p>
          ) : null}
          {maps || (outletPurpose && store.brandId) ? (
            <p className="flex flex-wrap gap-x-4 text-[12px] font-semibold">
              {maps ? (
                <a
                  href={maps}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-[32px] items-center gap-1.5 text-amber-300 hover:text-amber-200"
                >
                  <Navigation className="h-3.5 w-3.5" aria-hidden="true" /> Location
                </a>
              ) : null}
              {outletPurpose && store.brandId ? (
                <a
                  href={brandLink(store.brandId, outletPurpose, store.storeCode)}
                  className="inline-flex min-h-[32px] items-center text-silver-500 hover:text-amber-300"
                >
                  Change outlet
                </a>
              ) : null}
            </p>
          ) : null}
        </div>
      )}
    </header>
  );
}
