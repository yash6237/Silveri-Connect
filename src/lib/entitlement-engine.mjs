/**
 * The single entitlement engine. Plain ESM so the Node API and the Vite
 * client import the exact same rules — no duplicated product maps.
 *
 * `business` is a plain view: { features, modules, pinScope, tier, status }.
 * `role` is one of owner | client | customer | public.
 * `action` is view | operate | write | manage. "operate" is the daily work on
 * a customer request: call or close a queue token, approve or reject a reward.
 */
export const PRODUCT_KEYS = ["review", "menu", "queue", "rewards"];

export function normaliseProduct(product) {
  const key = String(product || "").toLowerCase();
  if (key === "reward" || key === "loyalty") return "rewards";
  return key;
}

export function scopeFromFeatures(features, modules, pinScope) {
  const list = Array.isArray(features) ? features : [];
  const scope = {};
  for (const key of PRODUCT_KEYS) {
    const moduleOn = key === "rewards" ? Boolean(modules?.rewards) : Boolean(modules?.[key]);
    const bought = list.length > 0 ? list.includes(key) : moduleOn;
    scope[key] = bought && (!Array.isArray(pinScope) || pinScope.includes(key));
  }
  return scope;
}

export function businessView(business = {}, _role = "owner") {
  return {
    features: business.features,
    modules: business.modules,
    pinScope: business.pinScope,
    tier: business.tier || business.subscription?.tier || "",
    status: business.status || "",
  };
}

function isFree(view) {
  return view.tier === "free" || view.status === "free";
}

/** A single product is sold without a dashboard: its owner can only look. */
export function isSingleProduct(business = {}) {
  return businessView(business).tier === "single";
}

/** Products a role may see. Free/public are view-only on explicitly allowed pages. */
export function visibleProducts(business = {}, role = "owner") {
  const view = businessView(business, role);
  const scope = scopeFromFeatures(view.features, view.modules, view.pinScope);
  const bought = PRODUCT_KEYS.filter((key) => scope[key]);
  if (isFree(view) || role === "public") {
    return bought.filter((key) => key === "review" || key === "menu");
  }
  return bought;
}

/** The one check used by the API middleware, dashboard tabs and guest pages. */
export function can(business = {}, role = "owner", product = "", action = "view") {
  const key = normaliseProduct(product);
  if (!PRODUCT_KEYS.includes(key)) return false;
  if (!visibleProducts(business, role).includes(key)) return false;
  if (action === "view") return true;
  if (role === "public" || isFree(businessView(business, role))) return false;
  const staff = role === "owner" || role === "client";
  if (action === "operate") return staff;
  if (staff && isSingleProduct(business)) return false;
  if (action === "manage") return role === "owner" || role === "client";
  if (action === "write") return role === "owner" || role === "client" || role === "customer";
  return false;
}
