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
const CATALOGUE_VERSION = 2;
const MAX_PLANS = 24;
// Long Growth combo names ("... + Waiting Queue + Digital Reward") need more
// than 40 chars; truncating them made the pricing page end mid-word.
const MAX_LABEL = 64;
// Catalogues saved by the old 40-char cap carry a cut-off copy of the default
// label; that exact prefix is safe to restore without touching admin renames.
const LEGACY_MAX_LABEL = 40;
const MAX_MONTHS = 60;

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
];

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
  const tier = ["starter", "growth", "scale", "custom", "free"].includes(raw?.tier) ? raw.tier : (features && features.length === 1 ? "starter" : features && features.length > 1 ? "growth" : "custom");
  const limits = raw?.limits && typeof raw.limits === "object" && !Array.isArray(raw.limits) ? raw.limits : undefined;
  return {
    id,
    label,
    months: Number.isFinite(months) ? Math.min(MAX_MONTHS, Math.max(1, months)) : 1,
    price: Number.isFinite(price) ? Math.min(10000000, Math.max(0, price)) : 0,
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
  return DEFAULT_PLANS.map((item) => ({ ...item }));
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
    finalItems = normalizePlans([
      ...enriched,
      ...DEFAULT_PLANS.filter((plan) => !known.has(plan.id)).map((plan) => ({ ...plan })),
    ]);
  }
  return { ...value, items: finalItems };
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
    items: normalizePlans(items),
    updatedAt: new Date().toISOString(),
  };
  await dbSet(PLAN_KEY, next);
  return next;
}
