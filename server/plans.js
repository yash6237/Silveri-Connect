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
const MAX_PLANS = 16;
const MAX_LABEL = 40;
const MAX_MONTHS = 60;

export const DEFAULT_PLANS = [
  { id: "1m", label: "1 month", months: 1, price: 0, active: true, order: 0 },
  { id: "2m", label: "2 months", months: 2, price: 0, active: true, order: 1 },
  { id: "3m", label: "3 months", months: 3, price: 0, active: true, order: 2 },
  { id: "12m", label: "1 year", months: 12, price: 0, active: true, order: 3 },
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
  const allowed = ["review","menu","queue","rewards"];
  const features = Array.isArray(raw?.features)
    ? Array.from(new Set(raw.features.map((v)=>slugId(v)).filter((v)=>allowed.includes(v))))
    : null;
  return {
    id,
    label,
    months: Number.isFinite(months) ? Math.min(MAX_MONTHS, Math.max(1, months)) : 1,
    price: Number.isFinite(price) ? Math.min(10000000, Math.max(0, price)) : 0,
    active: raw?.active !== false,
    order: Number.isFinite(Number(raw?.order)) ? Number(raw.order) : index,
    features,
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
  return { ...value, items: normalizePlans(value.items) };
}

/** Admin read: seeds defaults on the first call so edits are durable. */
export async function ensurePlans() {
  const doc = await readPlanDoc();
  if (doc) return doc;
  return savePlans(defaultPlans(), {});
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
    items: normalizePlans(items),
    updatedAt: new Date().toISOString(),
  };
  await dbSet(PLAN_KEY, next);
  return next;
}
