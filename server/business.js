import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { dbGet, dbList, dbSet } from "./store.js";
import { cleanLogoUrl } from "./media-url.js";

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

export const SCHEMA_VERSION = 3;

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

function cleanNumber(value, max = 120) {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= max ? Math.round(n) : 0;
}

function optionalNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/** Whole days left on a `YYYY-MM-DD` plan end date (negative once past). */
function planDaysLeft(endDate) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(endDate)) return null;
  const end = Date.parse(`${endDate}T23:59:59Z`);
  if (!Number.isFinite(end)) return null;
  return Math.ceil((end - Date.now()) / 86400000);
}

/**
 * Sample score for a demo store: `{ avg: 1..5, count: 1..999 }`.
 * Anything malformed becomes null, so a bad patch can never invent a score.
 */
export function normalizeDemoRating(value) {
  if (!value || typeof value !== "object") return null;
  const avg = Number(value.avg);
  const count = Number(value.count);
  if (!Number.isFinite(avg) || avg < 1 || avg > 5) return null;
  if (!Number.isFinite(count) || count < 1 || count > 999) return null;
  return { avg: Math.round(avg * 10) / 10, count: Math.round(count) };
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
  const brandName = cleanText(doc.brandName, 120) || cleanText(doc.name, 120);
  const brandId = cleanText(doc.brandId, 64) || slugify(brandName);
  const slug = cleanText(doc.slug, 64) || slugify(doc.name);
  const type = BUSINESS_TYPES.includes(doc.type) ? doc.type : "restaurant";
  const plan = /^[a-z0-9][a-z0-9_-]{0,23}$/.test(String(doc.subscription?.plan || ""))
    ? doc.subscription.plan
    : "";
  const planId = cleanText(doc.subscription?.planId || plan, 24) || plan;
  const amount = Number(doc.subscription?.amount);
  const startDate = cleanText(doc.subscription?.startDate, 10);
  const endDate = cleanText(doc.subscription?.endDate, 10);
  const daysLeft = planDaysLeft(endDate);
  const subStatus = plan ? (daysLeft !== null && daysLeft < 0 ? "expired" : "active") : "none";
  const modules = {
    review: doc.modules?.review !== false,
    menu: doc.modules?.menu !== false,
    queue: doc.modules?.queue === true,
    rewards: doc.modules?.rewards === true,
  };
  // Plan features are stored as a small string array. Older documents have no
  // array, so derive the four product flags from the module switches instead of
  // inventing a new paid entitlement silently.
  const allowedFeatures = ["review", "menu", "queue", "rewards"];
  const features = Array.isArray(doc.features)
    ? Array.from(
        new Set(
          doc.features
            .map((value) => cleanText(value, 40).toLowerCase())
            .filter((value) => allowedFeatures.includes(value))
        )
      ).slice(0, 12)
    : allowedFeatures.filter((key) => modules[key]);

  return {
    ...doc,
    schemaVersion: SCHEMA_VERSION,
    type,
    slug,
    // Brand → store layer. A single-store business is simply a brand with one
    // store, so nothing breaks for existing records.
    brandId,
    brandName,
    storeCode: cleanText(doc.storeCode, 64) || slug,
    storeNumber: cleanText(doc.storeNumber, 24),
    city: cleanText(doc.city, 80),
    area: cleanText(doc.area, 100),
    phone: cleanText(doc.phone, 20),
    whatsapp: cleanText(doc.whatsapp, 20),
    hours: cleanText(doc.hours, 120),
    cuisine: cleanText(doc.cuisine, 120),
    logo: cleanLogoUrl(doc.logo),
    avgServiceMin: cleanNumber(doc.avgServiceMin, 120),
    ownerName: cleanText(doc.ownerName, 120),
    category: cleanText(doc.category, 40) || type,
    // Services offered, e.g. ["Haircut", "Facial"]. Purely descriptive metadata
    // for the client profile; order is preserved as the admin entered it.
    services: Array.isArray(doc.services)
      ? Array.from(
          new Set(
            doc.services
              .map((value) => cleanText(value, 40))
              .filter(Boolean)
          )
        ).slice(0, 12)
      : [],
    // Status lifecycle: pending/approved/rejected/active/disabled/expired.
    status: ["pending","approved","rejected","active","disabled","expired"].includes(doc.status) ? doc.status : "active",
    subscription: {
      plan,
      planId,
      planLabel: cleanText(doc.subscription?.planLabel, 64),
      // Duration and list price at the time of sale; later catalogue edits never change them.
      ...(["monthly", "quarterly", "halfYearly", "yearly"].includes(doc.subscription?.duration)
        ? { duration: doc.subscription.duration }
        : {}),
      ...(Number(doc.subscription?.listPrice) > 0 ? { listPrice: Number(doc.subscription.listPrice) } : {}),
      amount: Number.isFinite(amount) && amount >= 0 ? Math.round(amount) : 0,
      startDate,
      endDate,
      // Derived on every read, so a plan locks itself the day after it ends
      // without needing a cron job.
      daysLeft,
      // Plan family (starter/growth/scale/free/custom), normalised by the
      // migration and by admin plan edits. Old docs simply have no tier.
      tier: ["single", "starter", "growth", "scale", "free", "custom"].includes(doc.subscription?.tier)
        ? doc.subscription.tier
        : "",
      status: subStatus,
    },
    // A sample score that is only ever shown when the store has no real stars
    // yet, and always with a Sample tag. Nothing here is presented as guest
    // opinion; it exists so a seeded chain can show what a ranked list looks like.
    demoRating: normalizeDemoRating(doc.demoRating),
    geo: {
      lat: optionalNumber(doc.geo?.lat),
      lng: optionalNumber(doc.geo?.lng),
    },
    modules,
    features,
    enabledProducts: features,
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
      // Old blobs stored `/api/media/...`; emit the binary-safe v2 path on every
      // read so existing logos, menu photos and thumbnails stop using the
      // corrupted immutable cache entries.
      sections: Array.isArray(doc.menu?.sections)
        ? doc.menu.sections.map((section) => ({
            ...section,
            items: Array.isArray(section?.items)
              ? section.items.map((item) =>
                  item && typeof item === "object"
                    ? { ...item, image: cleanLogoUrl(item.image) || null }
                    : item
                )
              : [],
          }))
        : [],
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
          purpose:
            qr.purpose === "menu" ? "menu" : qr.purpose === "queue" ? "queue" : "review",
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
  if (!Array.isArray(raw.services)) return true;
  if (!Array.isArray(normalized.qrs)) return true;
  if (!Array.isArray(raw.features)) return true;
  if (raw.status !== normalized.status) return true;
  if (raw.subscription?.status !== normalized.subscription.status) return true;
  if (raw.subscription?.planId !== normalized.subscription.planId) return true;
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
  // Links may carry either the business slug or the stable store code
  // (`mcd-koramangala-412`), so both resolve to the same store.
  const id =
    (await dbGet(`slug/${slug}`)) ||
    (await dbGet(`storecode/${slug}`)) ||
    fallbackId;
  if (!id) return null;
  return getBusiness(id);
}

export async function getBusinessByOwnerToken(token) {
  if (!token) return null;
  const id = await dbGet(`owner/${token}`);
  if (id) return getBusiness(id);
  // Newly created stores may not be indexed yet (eventual consistency on
  // Netlify Blobs), so fall back to a scan before saying the link is invalid.
  const all = await listBusinesses();
  return all.find((doc) => doc.owner?.token === token || doc.ownerToken === token) || null;
}

export async function getBusinessByOwnerEmail(email) {
  if (!email) return null;
  const id = await dbGet(`owneremail/${email}`);
  if (id) return getBusiness(id);
  // A business created seconds ago may not be indexed yet; scan so the owner
  // can log in immediately after the admin adds them.
  const all = await listBusinesses();
  return all.find((doc) => doc.owner?.email === email) || null;
}

/** Every business an owner email can manage (chain stores share one login). */
export async function listOwnerBusinesses(email) {
  if (!email) return [];
  const extra = await dbGet(`ownerstores/${email}`);
  const ids = Array.isArray(extra) ? extra.slice(0, 200) : [];
  const primary = await dbGet(`owneremail/${email}`);
  if (primary && !ids.includes(primary)) ids.unshift(primary);
  if (ids.length === 0) {
    // Index not visible yet (fresh store) — scan instead of returning "wrong
    // password" to a legitimate owner.
    const all = await listBusinesses();
    return all.filter((doc) => doc.owner?.email === email);
  }
  const out = [];
  for (const id of ids) {
    // eslint-disable-next-line no-await-in-loop
    const doc = await getBusiness(id);
    if (doc && doc.owner?.email === email) out.push(doc);
  }
  return out;
}

export async function addOwnerStore(email, id) {
  if (!email || !id) return;
  const current = await dbGet(`ownerstores/${email}`);
  const ids = Array.isArray(current) ? current : [];
  if (!ids.includes(id)) {
    ids.push(id);
    await dbSet(`ownerstores/${email}`, ids.slice(0, 200));
  }
}

/** Fields safe to show on a public page. Never includes owner credentials. */
export function publicStore(doc) {
  if (!doc) return null;
  return {
    id: doc.id,
    slug: doc.slug,
    name: doc.name,
    brandId: doc.brandId,
    brandName: doc.brandName,
    storeCode: doc.storeCode,
    storeNumber: doc.storeNumber,
    city: doc.city,
    area: doc.area,
    address: doc.address,
    phone: doc.phone,
    whatsapp: doc.whatsapp,
    hours: doc.hours,
    cuisine: doc.cuisine,
    logo: doc.logo,
    avgServiceMin: doc.avgServiceMin,
    geo: doc.geo,
    modules: doc.modules,
    queueOpen: doc.queue?.open !== false,
  };
}

export async function ensureBrand(brandId, name) {
  const id = slugify(brandId || name);
  if (!id) return null;
  const existing = await dbGet(`brand/${id}`);
  if (existing) {
    if (name && existing.name !== name) {
      const next = { ...existing, name, updatedAt: new Date().toISOString() };
      await dbSet(`brand/${id}`, next);
      return next;
    }
    return existing;
  }
  const now = new Date().toISOString();
  const brand = { id, name: cleanText(name, 120) || id, createdAt: now, updatedAt: now };
  await dbSet(`brand/${id}`, brand);
  return brand;
}

export async function getBrand(brandId) {
  if (!brandId) return null;
  return dbGet(`brand/${slugify(brandId)}`);
}

export async function listBrandStores(brandId) {
  const id = slugify(brandId);
  if (!id) return [];
  const all = await listBusinesses();
  return all
    .filter((doc) => doc.brandId === id)
    .sort((a, b) => String(a.name).localeCompare(String(b.name)) || String(a.storeNumber).localeCompare(String(b.storeNumber)));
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
