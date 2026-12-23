import { dbGet, dbSet } from "./store.js";

/**
 * Plans are a small admin-editable catalogue. Defaults ship in code so a new
 * install works instantly; the first admin read seeds them into storage, after
 * which rename / reprice / hide / delete / add behave like normal records.
 *
 * Plan ids stay stable once used by a subscription or a payment, which is why
 * editing a label never changes the id. The four shipped ids (`1m`, `2m`, `3m`,
 * `12m`) match the plans that already exist on older businesses.
 */
const PLAN_KEY = "plans/catalogue";
// Bumped when new default plans are shipped. Catalogues saved before this
// marker get the missing defaults merged in on read; once an admin saves the
// merged list, deletions stick instead of being resurrected forever.
const CATALOGUE_VERSION = 4;
export const MAX_PLANS = 60;
// Long Growth combo names ("... + Waiting Queue + Digital Reward") need more
// than 40 chars; truncating them made the pricing page end mid-word.
const MAX_LABEL = 64;
// Catalogues saved by the old 40-char cap carry a cut-off copy of the default
// label; that exact prefix is safe to restore without touching admin renames.
const LEGACY_MAX_LABEL = 40;
const MAX_MONTHS = 60;

/** Billing durations. A missing price means "not offered"; 0 never means free. */
export const PLAN_DURATIONS = { monthly: 1, quarterly: 3, halfYearly: 6, yearly: 12 };
const MAX_POINTS = 12;

/** What each product gives inside a package, with the owner dashboard. */
const PACKAGE_POINTS = {
  review: ["QR review page", "AI-assisted review drafts", "Owner review dashboard", "Scan and rating numbers"],
  menu: ["QR digital menu page", "Owner menu editor", "Mobile-friendly menu", "Menu scan numbers"],
  queue: ["Customer login and token", "Live queue position", "Staff queue console", "Daily token history"],
  rewards: ["Customer reward request", "Mobile OTP check", "Owner approval before points", "Points history"],
};
const SINGLE_POINTS = {
  review: ["User review page and QR", "Total, positive and negative reviews"],
  menu: ["User menu page and QR", "Menu scan numbers"],
  queue: ["User queue page and QR", "Today's token numbers"],
  rewards: ["User reward page and QR", "Reward request numbers"],
};
const SCALE_POINTS = [
  "Choose any product combination",
  "Custom limits for scans, staff logins, outlets and QR codes",
  "Custom branding",
  "Custom dashboard and reports",
  "Custom support and onboarding",
  "Many outlets or branches",
];

export const DEFAULT_PLANS = [
  // Legacy ids remain first so old subscriptions and payments keep resolving.
  { id: "1m", label: "Legacy 1 month", months: 1, price: 0, active: true, order: 0, tier: "custom" },
  { id: "2m", label: "Legacy 2 months", months: 2, price: 0, active: true, order: 1, tier: "custom" },
  { id: "3m", label: "Legacy 3 months", months: 3, price: 0, active: true, order: 2, tier: "custom" },
  { id: "12m", label: "Legacy 1 year", months: 12, price: 0, active: true, order: 3, tier: "custom" },
  { id: "starter-review", label: "Starter - QR Review", months: 1, price: 799, active: true, order: 4, tier: "starter", features: ["review"] },
  { id: "starter-menu", label: "Starter - Digital Menu", months: 1, price: 699, active: true, order: 5, tier: "starter", features: ["menu"] },
  { id: "starter-queue", label: "Starter - Waiting Queue", months: 1, price: 999, active: true, order: 6, tier: "starter", features: ["queue"] },
  { id: "starter-reward", label: "Starter - Digital Reward", months: 1, price: 899, active: true, order: 7, tier: "starter", features: ["rewards"] },
  { id: "growth-review-menu", label: "Growth - QR Review + Digital Menu", months: 1, price: 1299, active: true, order: 8, tier: "growth", features: ["review", "menu"] },
  { id: "growth-review-queue", label: "Growth - QR Review + Waiting Queue", months: 1, price: 1499, active: true, order: 9, tier: "growth", features: ["review", "queue"] },
  { id: "growth-review-reward", label: "Growth - QR Review + Digital Reward", months: 1, price: 1399, active: true, order: 10, tier: "growth", features: ["review", "rewards"] },
  { id: "growth-menu-queue", label: "Growth - Digital Menu + Waiting Queue", months: 1, price: 1399, active: true, order: 11, tier: "growth", features: ["menu", "queue"] },
  { id: "growth-menu-reward", label: "Growth - Digital Menu + Digital Reward", months: 1, price: 1299, active: true, order: 12, tier: "growth", features: ["menu", "rewards"] },
  { id: "growth-queue-reward", label: "Growth - Waiting Queue + Digital Reward", months: 1, price: 1599, active: true, order: 13, tier: "growth", features: ["queue", "rewards"] },
  { id: "growth-review-menu-queue", label: "Growth - QR Review + Digital Menu + Waiting Queue", months: 1, price: 1899, active: true, order: 14, tier: "growth", features: ["review", "menu", "queue"] },
  { id: "growth-review-menu-reward", label: "Growth - QR Review + Digital Menu + Digital Reward", months: 1, price: 1799, active: true, order: 15, tier: "growth", features: ["review", "menu", "rewards"] },
  { id: "growth-review-queue-reward", label: "Growth - QR Review + Waiting Queue + Digital Reward", months: 1, price: 1999, active: true, order: 16, tier: "growth", features: ["review", "queue", "rewards"] },
  { id: "growth-all", label: "Growth - All four products", months: 1, price: 2299, active: true, order: 17, tier: "growth", features: ["review", "menu", "queue", "rewards"] },
  { id: "scale-custom", label: "Scale - Custom", months: 1, price: 0, active: true, order: 18, tier: "scale", features: ["review", "menu", "queue", "rewards"] },
  // Single products without a dashboard.
  { id: "single-review", label: "QR Review", months: 1, price: 399, active: true, order: 19, tier: "single", features: ["review"], since: 3 },
  { id: "single-menu", label: "Digital Menu", months: 1, price: 349, active: true, order: 20, tier: "single", features: ["menu"], since: 3 },
  { id: "single-queue", label: "Waiting Queue", months: 1, price: 499, active: true, order: 21, tier: "single", features: ["queue"], since: 3 },
  { id: "single-reward", label: "Digital Rewards", months: 1, price: 449, active: true, order: 22, tier: "single", features: ["rewards"], since: 3 },
];

/**
 * Starting prices for longer durations until the business owner sets the final
 * ones in Plans: 5%, 10% and 20% below paying monthly, ending in 9.
 */
const LONGER_DURATIONS = { quarterly: 0.95, halfYearly: 0.9, yearly: 0.8 };

/** Fills only blank prices; a price already set by an admin is never changed. */
function withStartingPrices(item) {
  const seed = DEFAULT_PLANS.find((plan) => slugId(plan.id) === item.id);
  if (!["single", "starter", "growth"].includes(seed?.tier)) return item;
  const monthly = item.prices.monthly || (seed.tier === "single" ? seed.price : null);
  if (!monthly) return item;
  const prices = { ...item.prices, monthly };
  for (const [key, rate] of Object.entries(LONGER_DURATIONS)) {
    prices[key] ??= Math.max(1, Math.round((monthly * PLAN_DURATIONS[key] * rate) / 10) * 10 - 1);
  }
  return { ...item, prices, months: 1, price: monthly };
}

function defaultPoints(plan) {
  if (plan.tier === "scale") return SCALE_POINTS;
  // A combination shows the points of each of its products on the website.
  if (plan.features?.length !== 1) return [];
  return (plan.tier === "single" ? SINGLE_POINTS : PACKAGE_POINTS)[plan.features[0]] || [];
}

function cleanPrice(value) {
  const price = Math.round(Number(value));
  return Number.isFinite(price) && price > 0 ? Math.min(10000000, price) : null;
}

/** Duration prices; catalogues saved before they existed derive them once. */
function planPrices(raw, months, price) {
  const out = { monthly: null, quarterly: null, halfYearly: null, yearly: null };
  if (raw && typeof raw === "object") {
    for (const key of Object.keys(out)) out[key] = cleanPrice(raw[key]);
    return out;
  }
  const key = Object.keys(PLAN_DURATIONS).find((name) => PLAN_DURATIONS[name] === months);
  if (key) out[key] = cleanPrice(price);
  return out;
}

function slugId(value) {
  return (
    String(value || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 24) || ""
  );
}

function cleanLabel(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LABEL);
}

function normalizePlan(raw, index) {
  const label = cleanLabel(raw?.label);
  if (!label) return null;
  const id = slugId(raw?.id || label) || `plan-${index + 1}`;
  const months = Math.round(Number(raw?.months));
  const price = Math.round(Number(raw?.price));
  const allowed = ["review", "menu", "queue", "rewards"];
  const features = Array.isArray(raw?.features)
    ? Array.from(new Set(raw.features.map((v) => slugId(v)).filter((v) => allowed.includes(v))))
    : null;
  const tier = ["single", "starter", "growth", "scale", "custom", "free"].includes(raw?.tier) ? raw.tier : (features && features.length === 1 ? "starter" : features && features.length > 1 ? "growth" : "custom");
  const limits = raw?.limits && typeof raw.limits === "object" && !Array.isArray(raw.limits) ? raw.limits : undefined;
  const safeMonths = Number.isFinite(months) ? Math.min(MAX_MONTHS, Math.max(1, months)) : 1;
  const safePrice = Number.isFinite(price) ? Math.min(10000000, Math.max(0, price)) : 0;
  const prices = planPrices(raw?.prices, safeMonths, safePrice);
  // `months` + `price` stay for older code: they mirror the shortest duration sold.
  const first = raw?.prices ? Object.keys(PLAN_DURATIONS).find((key) => prices[key]) : "";
  return {
    id,
    label,
    months: first ? PLAN_DURATIONS[first] : safeMonths,
    price: first ? prices[first] : raw?.prices && Object.values(PLAN_DURATIONS).includes(safeMonths) ? 0 : safePrice,
    prices,
    ...(typeof raw?.description === "string"
      ? { description: raw.description.replace(/\s+/g, " ").trim().slice(0, 240) }
      : {}),
    ...(Array.isArray(raw?.points)
      ? {
          points: raw.points
            .map((point) => String(point || "").replace(/\s+/g, " ").trim().slice(0, 120))
            .filter(Boolean)
            .slice(0, MAX_POINTS),
        }
      : {}),
    active: raw?.active !== false,
    order: Number.isFinite(Number(raw?.order)) ? Number(raw.order) : index,
    features,
    tier,
    ...(limits ? { limits } : {}),
    ...(raw?.custom && typeof raw.custom === "object" && !Array.isArray(raw.custom) ? { custom: raw.custom } : {}),
  };
}

function normalizePlans(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : [])
    .map(normalizePlan)
    .filter((item) => {
      if (!item) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
    .slice(0, MAX_PLANS)
    .map((item, index) => ({ ...item, order: index }));
}

function defaultPlans() {
  return withContent(normalizePlans(DEFAULT_PLANS).map(withStartingPrices));
}

/** Plans saved before descriptions and points existed show the shipped points. */
function withContent(items) {
  return items.map((item) => ({ ...item, description: item.description ?? "", points: item.points ?? defaultPoints(item) }));
}

/** Stored catalogue, or null when it has never been edited. */
export async function readPlanDoc() {
  const value = await dbGet(PLAN_KEY);
  if (!value || !Array.isArray(value.items)) return null;
  const items = normalizePlans(value.items);
  // Safe migration: keep stored ids, labels, prices and months, but enrich old
  // records that predate tier/products with matching catalogue definitions.
  const defaults = new Map(DEFAULT_PLANS.map((plan) => [plan.id, plan]));
  const enriched = items.map((item) => {
    const seed = defaults.get(item.id);
    if (!seed) return item;
    return {
      ...item,
      label: item.label === seed.label.slice(0, LEGACY_MAX_LABEL) ? seed.label : item.label,
      tier: item.tier && item.tier !== "custom" ? item.tier : seed.tier,
      features: item.features || seed.features || null,
    };
  });
  // Older sites saved a catalogue with only the four legacy plans. Merge in
  // the Starter/Growth/Scale plans added later so live pricing is current
  // without an admin having to visit the plans page first. Existing plans (and
  // their admin-edited labels/prices) always win over defaults.
  let finalItems = enriched;
  if (Number(value.version || 0) < CATALOGUE_VERSION) {
    const known = new Set(enriched.map((item) => item.id));
    const version = Number(value.version || 0);
    finalItems = normalizePlans([
      ...enriched,
      // From version 2 on, a missing older default was deleted by an admin; only
      // plans shipped after the stored version are added.
      ...DEFAULT_PLANS.filter((plan) => !known.has(plan.id) && (version < 2 || (plan.since || 2) > version)),
    ]).map(withStartingPrices);
  }
  return { ...value, items: withContent(finalItems) };
}

/** Admin read: seeds defaults on the first call so edits are durable. */
export async function ensurePlans() {
  const doc = await readPlanDoc();
  if (doc) {
    // Persist the merged catalogue once, so later admin deletions are final.
    if (Number(doc.version || 0) < CATALOGUE_VERSION) return savePlans(doc.items);
    return doc;
  }
  return savePlans(defaultPlans());
}

/** Effective list. Never writes, so public/owner reads stay cheap. */
export async function listPlans({ activeOnly = false } = {}) {
  const doc = await readPlanDoc();
  const items = doc ? doc.items : defaultPlans();
  return items.filter((item) => (activeOnly ? item.active : true));
}

/** Look up one plan by id; inactive plans still resolve so old data keeps working. */
export async function findPlan(id) {
  const wanted = slugId(id);
  if (!wanted) return null;
  const items = await listPlans();
  return items.find((item) => item.id === wanted) || null;
}

export async function savePlans(items) {
  const next = {
    version: CATALOGUE_VERSION,
    items: withContent(normalizePlans(items)),
    updatedAt: new Date().toISOString(),
  };
  await dbSet(PLAN_KEY, next);
  return next;
}

/** Price and months of one duration, or null when the plan does not sell it. */
export function planDuration(plan, duration) {
  const months = PLAN_DURATIONS[duration];
  const price = plan?.prices?.[duration];
  return months && price ? { duration, months, price } : null;
}
