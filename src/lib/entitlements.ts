/**
 * One entitlement engine for the real client console and the admin-only
 * access previews. A PIN session can only narrow the business' bought
 * features; it can never add a product the business did not buy.
 *
 * The rules live in `entitlement-engine.mjs`, imported by the Node API too,
 * so a direct API call and a rendered tab can never disagree.
 */
import {
  businessView as engineBusinessView,
  can as engineCan,
  normaliseProduct as engineNormaliseProduct,
  scopeFromFeatures as engineScopeFromFeatures,
  visibleProducts as engineVisibleProducts,
  type EntitlementAction,
  type EntitlementBusiness,
  type EntitlementRole,
} from "./entitlement-engine.mjs";

export type { EntitlementAction, EntitlementBusiness, EntitlementRole };
export const can = engineCan;
export const visibleProducts = engineVisibleProducts;
export const normaliseProduct = engineNormaliseProduct;
export const businessView = engineBusinessView;
export const PRODUCT_KEYS = ["review", "menu", "queue", "rewards"] as const;
export type ProductKey = (typeof PRODUCT_KEYS)[number];
export type ClientScope = Record<ProductKey, boolean>;

export type ClientCombo = {
  id: string;
  label: string;
  products: ProductKey[];
  landing: string;
};

/** Exact Phase D ten. Internal aliases from Phase C are handled server-side. */
export const CLIENT_COMBOS: ClientCombo[] = [
  { id: "review", label: "QR Review", products: ["review"], landing: "Client QR Review dashboard" },
  { id: "menu", label: "Digital Menu", products: ["menu"], landing: "Client Digital Menu manager" },
  { id: "queue", label: "Waiting Queue", products: ["queue"], landing: "Client Waiting Queue console" },
  { id: "reward", label: "Digital Reward", products: ["rewards"], landing: "Client Digital Reward approvals" },
  { id: "review-menu", label: "QR Review + Digital Menu", products: ["review", "menu"], landing: "Client QR Review overview" },
  { id: "review-queue", label: "QR Review + Waiting Queue", products: ["review", "queue"], landing: "Client QR Review overview" },
  { id: "review-reward", label: "QR Review + Digital Reward", products: ["review", "rewards"], landing: "Client QR Review overview" },
  { id: "menu-reward", label: "Digital Menu + Digital Reward", products: ["menu", "rewards"], landing: "Client Digital Menu manager" },
  { id: "review-menu-queue", label: "QR Review + Digital Menu + Waiting Queue", products: ["review", "menu", "queue"], landing: "Client QR Review overview" },
  { id: "all", label: "All four products", products: ["review", "menu", "queue", "rewards"], landing: "Client dashboard home" },
];

export function clientComboById(id: string): ClientCombo | undefined {
  return CLIENT_COMBOS.find((combo) => combo.id === id);
}

export function scopeFromFeatures(
  features: string[],
  modules?: Partial<Record<ProductKey, boolean>>,
  pinScope?: string[] | null
): ClientScope {
  return engineScopeFromFeatures(features, modules, pinScope) as ClientScope;
}

/** Build the engine's business view from the scope the console already has. */
export function businessFromScope(scope: ClientScope): EntitlementBusiness {
  return {
    features: PRODUCT_KEYS.filter((key) => scope[key]),
    modules: scope as Record<string, boolean>,
  };
}

export const PRODUCT_LABEL: Record<ProductKey, string> = {
  review: "QR Review",
  menu: "Digital Menu",
  queue: "Waiting Queue",
  rewards: "Digital Reward",
};

export const TABS_BY_PRODUCT: Record<ProductKey, string[]> = {
  review: [
    "Custom review",
    "Review texts",
    "Categories",
    "User reviews",
    "Customer review",
  ],
  menu: ["Digital Menu"],
  queue: ["Waiting Queue", "Waiting list"],
  rewards: ["Digital Rewards", "Rewards overview"],
};

/** The exact dashboard tab labels a scope can see, in sidebar order. */
export function clientTabs(scope: ClientScope): string[] {
  return [
    "Dashboard",
    "My plan",
    ...PRODUCT_KEYS.flatMap((key) => (scope[key] ? TABS_BY_PRODUCT[key] : [])),
    "History",
    "My Profile",
  ];
}

export const USER_PAGES_BY_PRODUCT: Record<ProductKey, string[]> = {
  review: ["Review page", "Rate & review", "1–2★ private feedback"],
  menu: ["Digital Menu", "Categories & items"],
  queue: ["Waiting Queue", "Join & token", "My queue history"],
  rewards: ["Digital Reward", "Claim reward", "My wallet"],
};

/** The exact guest pages a combination unlocks after one customer sign-in. */
export function userPages(scope: ClientScope): string[] {
  return PRODUCT_KEYS.flatMap((key) => (scope[key] ? USER_PAGES_BY_PRODUCT[key] : []));
}

/** Public API errors that mean the business did not buy this product. */
export function isFeatureDisabled(message: string): boolean {
  return /does not have|not enabled/i.test(message || "");
}

/** Products that require a verified customer session before use. */
export function loginRequiredProducts(scope: ClientScope): string[] {
  return PRODUCT_KEYS.filter((key) => scope[key] && (key === "queue" || key === "rewards"));
}

/** Shared by the dashboard and the admin preview so the two never drift. */
export function clientCtas(scope: ClientScope): string[] {
  const ctas: string[] = [];
  if (scope.review) ctas.push("Open QR review page", "Copy review QR");
  if (scope.menu) ctas.push("Edit digital menu", "Copy menu QR");
  if (scope.queue) ctas.push("Open waiting queue console", "Copy queue QR");
  if (scope.rewards) ctas.push("Approve reward claims");
  return ctas;
}

/** Read scope from a short-lived PIN token without trusting URL payloads. */
export function pinScopeFromToken(token: string): string[] | null {
  if (!token || token.indexOf(".") < 0 || typeof atob === "undefined") return null;
  try {
    const body = token.split(".")[0];
    const padded = body.replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(
      decodeURIComponent(
        Array.from(atob(padded.padEnd(Math.ceil(padded.length / 4) * 4, "=")))
          .map((char) => `%${char.charCodeAt(0).toString(16).padStart(2, "0")}`)
          .join("")
      )
    );
    if (payload?.sessionKind !== "pin" || !Array.isArray(payload.scopeProducts)) return null;
    return payload.scopeProducts.map(String);
  } catch {
    return null;
  }
}
