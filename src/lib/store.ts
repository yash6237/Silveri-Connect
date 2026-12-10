import type { StoreInfo } from "./app-api";

/**
 * Store memory + location helpers.
 *
 * A chain customer usually scans the QR at the counter, so the page already
 * knows the store. The memory is for the other path: someone opens
 * `/b/<brand>` (a poster/website link) and the page should remember which
 * outlet they visited last instead of making them pick from 100 rows.
 */

const LAST_KEY = "silveri_last_store:";
const TTL_MS = 30 * 24 * 60 * 60 * 1000;

export type LastStore = {
  brandId: string;
  storeCode: string;
  slug: string;
  id: string;
  name: string;
  brandName: string;
  area: string;
  city: string;
  seenAt: number;
};

function isDemo(store: { slug?: string; storeCode?: string; brandId?: string }): boolean {
  return (
    store.slug === "silveri-demo" ||
    store.storeCode === "demo" ||
    store.brandId === "silveri-demo"
  );
}

function readKey(key: string): LastStore | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastStore>;
    if (!parsed || typeof parsed.storeCode !== "string" || typeof parsed.slug !== "string") {
      return null;
    }
    if (!parsed.seenAt || Date.now() - parsed.seenAt > TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return parsed as LastStore;
  } catch {
    return null;
  }
}

/** Remember the store the guest is actually using (skips the demo store). */
export function rememberStore(store: StoreInfo): void {
  if (!store || isDemo(store)) return;
  const value: LastStore = {
    brandId: store.brandId || "",
    storeCode: store.storeCode || store.slug,
    slug: store.slug,
    id: store.id,
    name: store.name,
    brandName: store.brandName || store.name,
    area: store.area || "",
    city: store.city || "",
    seenAt: Date.now(),
  };
  try {
    localStorage.setItem(`${LAST_KEY}${value.brandId || "any"}`, JSON.stringify(value));
    localStorage.setItem(`${LAST_KEY}any`, JSON.stringify(value));
  } catch {
    /* private mode — the page still works, it just forgets */
  }
}

/** Last store for a brand, or the last store anywhere when brandId is empty. */
export function getLastStore(brandId = ""): LastStore | null {
  return readKey(`${LAST_KEY}${brandId || "any"}`) || (brandId ? readKey(`${LAST_KEY}any`) : null);
}

export function forgetLastStore(brandId = ""): void {
  try {
    localStorage.removeItem(`${LAST_KEY}${brandId || "any"}`);
  } catch {
    /* ignore */
  }
}

/** "Koramangala · Bengaluru" — never repeats the brand name. */
export function storePlace(store: {
  area?: string;
  city?: string;
  storeNumber?: string;
  address?: string;
}): string {
  const bits = [store.area || "", store.city || ""].filter(Boolean);
  if (bits.length > 0) return bits.join(" · ");
  if (store.storeNumber) return `Store ${store.storeNumber}`;
  return store.address || "";
}

/** Human label for the store row, e.g. "Koramangala · Bengaluru". */
export function storeLabel(store: StoreInfo): string {
  const place = storePlace(store);
  if (place) return place;
  return store.name;
}

export function distanceKm(
  from: { lat: number; lng: number },
  to: { lat?: number | null; lng?: number | null }
): number | null {
  if (typeof to.lat !== "number" || typeof to.lng !== "number") return null;
  const R = 6371;
  const dLat = ((to.lat - from.lat) * Math.PI) / 180;
  const dLng = ((to.lng - from.lng) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((from.lat * Math.PI) / 180) *
      Math.cos((to.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function formatDistance(km: number): string {
  if (km < 1) return `${Math.max(50, Math.round(km * 1000))} m`;
  return `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

/** Ask only when the browser already allows it, or after a tap. */
export async function locationPermission(): Promise<"granted" | "prompt" | "denied"> {
  try {
    if (typeof navigator === "undefined" || !navigator.geolocation) return "denied";
    if (navigator.permissions?.query) {
      const status = await navigator.permissions.query({ name: "geolocation" as PermissionName });
      return status.state as "granted" | "prompt" | "denied";
    }
    return "prompt";
  } catch {
    return "prompt";
  }
}

export function requestLocation(timeoutMs = 6000): Promise<{ lat: number; lng: number } | null> {
  return new Promise((resolve) => {
    try {
      if (typeof navigator === "undefined" || !navigator.geolocation) {
        resolve(null);
        return;
      }
      let settled = false;
      const done = (value: { lat: number; lng: number } | null) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };
      window.setTimeout(() => done(null), timeoutMs + 500);
      navigator.geolocation.getCurrentPosition(
        (position) => done({ lat: position.coords.latitude, lng: position.coords.longitude }),
        () => done(null),
        { enableHighAccuracy: false, timeout: timeoutMs, maximumAge: 5 * 60 * 1000 }
      );
    } catch {
      resolve(null);
    }
  });
}
