import { dbGet, dbSet } from "./store.js";

/**
 * Review categories are per business type. Defaults ship in code so a brand-new
 * client sees sensible chips on day one; the first admin read seeds the type
 * into storage, after which rename / hide / delete / add all behave like normal
 * records. The public page only ever sees active labels.
 */
export const CATEGORY_TYPES = ["restaurant", "salon", "shop"];

export const ALL_CATEGORY = "All";

const DEFAULTS = {
  restaurant: [
    "Food",
    "Taste",
    "Service",
    "Staff Behaviour",
    "Ambience",
    "Hygiene",
    "Pricing",
  ],
  salon: ["Haircut", "Staff Behaviour", "Hygiene", "Service", "Pricing"],
  shop: ["Product", "Staff Behaviour", "Cleanliness", "Pricing", "Service"],
};

/**
 * Bumped when the shipped defaults grow. Older stored docs are merged with the
 * new labels on read (and persisted on the next admin visit), so established
 * clients get the extra topics without losing their custom edits.
 */
const DEFAULTS_VERSION = 2;

const MAX_ITEMS = 24;
const MAX_LABEL = 40;

export function categoryType(value) {
  return CATEGORY_TYPES.includes(value) ? value : "restaurant";
}

function slugId(label) {
  return (
    String(label || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "category"
  );
}

function cleanLabel(value) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_LABEL);
}

function defaultItems(type) {
  return (DEFAULTS[type] || DEFAULTS.restaurant).map((label, index) => ({
    id: slugId(label),
    label,
    order: index,
    active: true,
    custom: false,
  }));
}

function normalizeItem(raw, index) {
  const label = cleanLabel(raw?.label);
  if (!label) return null;
  const id = slugId(raw?.id || label);
  return {
    id,
    label,
    order: Number.isFinite(Number(raw?.order)) ? Number(raw.order) : index,
    active: raw?.active !== false,
    custom: Boolean(raw?.custom),
  };
}

function normalizeItems(items) {
  const seen = new Set();
  return (Array.isArray(items) ? items : [])
    .map(normalizeItem)
    .filter((item) => {
      if (!item) return false;
      if (seen.has(item.id)) return false;
      seen.add(item.id);
      return true;
    })
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label))
    .slice(0, MAX_ITEMS)
    .map((item, index) => ({ ...item, order: index }));
}

function docKey(type) {
  return `review_categories/${type}`;
}

/** Read the stored list for a type, or null when this type has never been edited. */
export async function readCategoryDoc(type) {
  const value = await dbGet(docKey(categoryType(type)));
  if (!value || !Array.isArray(value.items)) return null;
  return { ...value, items: normalizeItems(value.items) };
}

async function writeCategories(type, items) {
  const resolved = categoryType(type);
  const next = {
    type: resolved,
    items: normalizeItems(items),
    version: DEFAULTS_VERSION,
    updatedAt: new Date().toISOString(),
  };
  await dbSet(docKey(resolved), next);
  return next;
}

/** Stored items plus any default label the doc predates. */
function withNewDefaults(type, items) {
  const have = new Set(items.map((item) => item.label.toLowerCase()));
  const extra = defaultItems(type).filter((item) => !have.has(item.label.toLowerCase()));
  return normalizeItems([...items, ...extra]);
}

/** Effective list for a type. Never writes, so public reads stay cheap. */
export async function listCategories(type, { activeOnly = false } = {}) {
  const resolved = categoryType(type);
  const doc = await readCategoryDoc(resolved);
  let items = doc ? doc.items : defaultItems(resolved);
  if (doc && Number(doc.version || 1) < DEFAULTS_VERSION) {
    items = withNewDefaults(resolved, items);
  }
  return items.filter((item) => (activeOnly ? item.active : true));
}

/** Admin read: seeds defaults into storage the first time so edits are durable. */
export async function ensureCategories(type) {
  const resolved = categoryType(type);
  const doc = await readCategoryDoc(resolved);
  if (doc && Number(doc.version || 1) >= DEFAULTS_VERSION) return doc;
  if (doc) return writeCategories(resolved, withNewDefaults(resolved, doc.items));
  return writeCategories(resolved, defaultItems(resolved));
}

export async function addCategory(type, label) {
  const resolved = categoryType(type);
  const clean = cleanLabel(label);
  if (!clean) throw new Error("Enter a category name.");
  const doc = await ensureCategories(resolved);
  if (doc.items.some((item) => item.label.toLowerCase() === clean.toLowerCase())) {
    throw new Error("That category already exists.");
  }
  const next = [
    ...doc.items,
    {
      id: slugId(`${clean}-${doc.items.length + 1}`),
      label: clean,
      order: doc.items.length,
      active: true,
      custom: true,
    },
  ];
  return writeCategories(resolved, next);
}

export async function updateCategory(type, id, patch = {}) {
  const resolved = categoryType(type);
  const doc = await ensureCategories(resolved);
  let found = false;
  const next = doc.items.map((item) => {
    if (item.id !== id) return item;
    found = true;
    const label = patch.label === undefined ? item.label : cleanLabel(patch.label) || item.label;
    return {
      ...item,
      label,
      active: patch.active === undefined ? item.active : Boolean(patch.active),
    };
  });
  if (!found) throw new Error("Category not found.");
  if (next.some((item) => item.id !== id && item.label.toLowerCase() === cleanLabel(patch.label || "").toLowerCase() && patch.label)) {
    throw new Error("Another category already uses that name.");
  }
  return writeCategories(resolved, next);
}

export async function deleteCategory(type, id) {
  const resolved = categoryType(type);
  const doc = await ensureCategories(resolved);
  const next = doc.items.filter((item) => item.id !== id);
  if (next.length === doc.items.length) throw new Error("Category not found.");
  return writeCategories(resolved, next);
}

/** Public labels, with `All` first so the guest always has a neutral option. */
export async function publicCategoryLabels(type) {
  const items = await listCategories(type, { activeOnly: true });
  return [ALL_CATEGORY, ...items.map((item) => item.label)];
}

/** Category names used to validate what a public event claims. */
export async function knownCategory(type, label) {
  const clean = cleanLabel(label);
  if (!clean || clean === ALL_CATEGORY) return ALL_CATEGORY;
  const items = await listCategories(type, { activeOnly: true });
  return items.some((item) => item.label === clean) ? clean : ALL_CATEGORY;
}
