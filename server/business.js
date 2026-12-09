import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { dbGet, dbList, dbSet } from "./store.js";

/**
 * Business documents and their schema migration.
 *
 * The first version of the app stored a restaurant as one flat document. The
 * multi-product version needs modules (review / menu / queue), owner
 * credentials and DB-backed review texts, so every read goes through
 * `normalizeBusiness()` and the document is written back once when it is still
 * on the old shape. Nothing collected earlier is removed: legacy `stats`,
 * `recent` and `feedback` fields are preserved as-is.
 */

export const SCHEMA_VERSION = 2;

export const BUSINESS_TYPES = ["restaurant", "salon", "shop"];

export function slugify(input) {
  const slug = String(input || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "business";
}

export async function uniqueSlug(name) {
  const base = slugify(name);
  let candidate = base;
  let n = 2;
  // eslint-disable-next-line no-await-in-loop
  while (await dbGet(`slug/${candidate}`)) {
    candidate = `${base}-${n}`;
    n += 1;
  }
  return candidate;
}

export function uniqueId(prefix) {
  return `${prefix}_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
}

function cleanText(value, max = 700) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export function sanitizeReviewTexts(input) {
  const out = {};
  for (const rating of ["1", "2", "3", "4", "5"]) {
    const source = Array.isArray(input?.[rating]) ? input[rating] : [];
    out[rating] = [
      ...new Set(
        source
          .map((item) => cleanText(item, 700))
          .filter((item) => item.length >= 8)
      ),
    ].slice(0, 10);
  }
  return out;
}

export function countReviewTexts(texts) {
  return ["1", "2", "3", "4", "5"].reduce(
    (sum, rating) => sum + (Array.isArray(texts?.[rating]) ? texts[rating].length : 0),
    0
  );
}

/**
 * Pure normalisation. Does not touch storage, so it is safe to use for API
 * responses even before the document has been migrated on disk.
 */
export function normalizeBusiness(raw, pool = null) {
  const doc = raw && typeof raw === "object" ? raw : {};
  const legacyTexts = pool?.byRating && typeof pool.byRating === "object" ? pool.byRating : null;
  const existingTexts =
    doc.review && typeof doc.review.texts === "object" ? doc.review.texts : null;
  const texts =
    existingTexts && countReviewTexts(existingTexts) > 0
      ? sanitizeReviewTexts(existingTexts)
      : legacyTexts
        ? sanitizeReviewTexts(legacyTexts)
        : { "1": [], "2": [], "3": [], "4": [], "5": [] };

  const ownerToken = doc.ownerToken || doc.owner?.token || "";
  const googleUrl = doc.googleUrl || doc.review?.googleUrl || "";

  return {
    ...doc,
    schemaVersion: SCHEMA_VERSION,
    type: BUSINESS_TYPES.includes(doc.type) ? doc.type : "restaurant",
    modules: {
      review: doc.modules?.review !== false,
      menu: doc.modules?.menu !== false,
      queue: doc.modules?.queue === true,
    },
    ownerToken,
    owner: {
      token: ownerToken,
      email: cleanText(doc.owner?.email, 160).toLowerCase(),
      passHash: doc.owner?.passHash || "",
    },
    googleUrl,
    review: {
      googleUrl,
      texts,
      poolSource: doc.review?.poolSource || pool?.source || null,
      textsUpdatedAt:
        doc.review?.textsUpdatedAt || pool?.generatedAt || doc.createdAt || null,
    },
    menu: {
      sections: Array.isArray(doc.menu?.sections) ? doc.menu.sections : [],
      updatedAt: doc.menu?.updatedAt || null,
    },
    queue: {
      open: doc.queue?.open !== false,
      counter: Number.isFinite(doc.queue?.counter) ? doc.queue.counter : 0,
      day: doc.queue?.day || null,
    },
    qrs: Array.isArray(doc.qrs)
      ? doc.qrs.map((qr) => ({
          ...qr,
          purpose: qr.purpose === "menu" ? "menu" : "review",
        }))
      : [],
  };
}

function needsMigration(raw, normalized) {
  if (!raw || raw.schemaVersion !== SCHEMA_VERSION) return true;
  if (!raw.modules || typeof raw.modules !== "object") return true;
  if (!raw.owner || typeof raw.owner !== "object") return true;
  if (!raw.review || typeof raw.review !== "object") return true;
  if (!raw.review.texts || countReviewTexts(raw.review.texts) === 0) return true;
  if (!raw.menu || !Array.isArray(raw.menu.sections)) return true;
  if (!Array.isArray(normalized.qrs)) return true;
  return false;
}

/** Read + lazily migrate one business. */
export async function getBusiness(id) {
  if (!id) return null;
  const raw = await dbGet(`rest/${id}`);
  if (!raw) return null;
  const pool = await dbGet(`pool/${id}`);
  const doc = normalizeBusiness(raw, pool);
  if (needsMigration(raw, doc)) {
    await dbSet(`rest/${id}`, doc);
  }
  return doc;
}

export async function saveBusiness(doc) {
  const next = normalizeBusiness(doc);
  await dbSet(`rest/${next.id}`, next);
  return next;
}

export async function listBusinesses() {
  const keys = await dbList("rest/");
  const out = [];
  for (const key of keys) {
    const id = key.slice("rest/".length);
    // eslint-disable-next-line no-await-in-loop
    const doc = await getBusiness(id);
    if (doc) out.push(doc);
  }
  return out;
}

export async function getBusinessBySlug(slug, fallbackId = "") {
  const id = (await dbGet(`slug/${slug}`)) || fallbackId;
  if (!id) return null;
  return getBusiness(id);
}

export async function getBusinessByOwnerToken(token) {
  if (!token) return null;
  const id = await dbGet(`owner/${token}`);
  if (!id) return null;
  return getBusiness(id);
}

export async function getBusinessByOwnerEmail(email) {
  if (!email) return null;
  const id = await dbGet(`owneremail/${email}`);
  if (!id) return null;
  return getBusiness(id);
}

/* ------------------------------------------------------------------ */
/* Owner credentials                                                   */
/* ------------------------------------------------------------------ */

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  if (!stored || typeof stored !== "string" || !stored.includes(":")) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  try {
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(String(password), salt, 64);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Review texts                                                        */
/* ------------------------------------------------------------------ */

export async function updateReviewTexts(id, texts, source = "manual") {
  const business = await getBusiness(id);
  if (!business) return null;
  const next = {
    ...business,
    review: {
      ...business.review,
      texts: sanitizeReviewTexts(texts),
      poolSource: source,
      textsUpdatedAt: new Date().toISOString(),
    },
  };
  return saveBusiness(next);
}

export async function seedReviewTexts(id, pool) {
  const business = await getBusiness(id);
  if (!business) return null;
  const next = {
    ...business,
    review: {
      ...business.review,
      texts: sanitizeReviewTexts(pool?.byRating || {}),
      poolSource: pool?.source || business.review.poolSource,
      textsUpdatedAt: new Date().toISOString(),
    },
  };
  return saveBusiness(next);
}

/* ------------------------------------------------------------------ */
/* Bulk migration                                                      */
/* ------------------------------------------------------------------ */

export async function migrateAllBusinesses() {
  const keys = await dbList("rest/");
  let migrated = 0;
  for (const key of keys) {
    const id = key.slice("rest/".length);
    const raw = await dbGet(`rest/${id}`);
    if (!raw) continue;
    const pool = await dbGet(`pool/${id}`);
    const doc = normalizeBusiness(raw, pool);
    if (needsMigration(raw, doc)) {
      // eslint-disable-next-line no-await-in-loop
      await dbSet(`rest/${id}`, doc);
      migrated += 1;
    }
  }
  return { total: keys.length, migrated };
}
