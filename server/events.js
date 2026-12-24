import { randomBytes } from "node:crypto";
import { dbGet, dbGetAll, dbList, dbSet } from "./store.js";

/**
 * Analytics that cannot be lost.
 *
 * Netlify Blobs has no atomic increment, is eventually consistent, and its
 * `list()` result only contains `key` (no metadata). So every event is appended
 * as its own key with the dimensions encoded in the key itself:
 *
 *   ev/<restId>~<padded ms>~<type>~<rating>~<qrId|none>~<random>
 *
 * Listing keys is therefore enough to compute every counter, with zero value
 * reads. Only events that carry text need a value read (their review draft).
 */

const EVENT_PREFIX = "ev/";
const FEEDBACK_PREFIX = "fb/";
const SEP = "~";

export const EVENT_ROOT = EVENT_PREFIX;
export const FEEDBACK_ROOT = FEEDBACK_PREFIX;

export function blankStats() {
  return {
    scans: 0,
    selects: 0,
    pushes: 0,
    private: 0,
    clicks: 0,
    byRating: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
  };
}

export function applyEvent(stats, type, rating) {
  if (!stats) return;
  if (type === "scan") stats.scans += 1;
  else if (type === "select") stats.selects += 1;
  else if (type === "push") stats.pushes += 1;
  else if (type === "private") stats.private += 1;
  // A "button click" is the primary CTA: post-to-Google for 3-5 stars,
  // submit-feedback for 1-2 stars.
  if (type === "push" || type === "private") stats.clicks = (stats.clicks || 0) + 1;
  // The 1-5 breakdown counts the rating step once per visit, not every later
  // step (select/push also carry the rating for attribution).
  if (type === "rate" && rating && stats.byRating[String(rating)] != null) {
    stats.byRating[String(rating)] += 1;
  }
}

export function addStats(target, extra) {
  if (!extra) return target;
  target.scans += extra.scans || 0;
  target.selects += extra.selects || 0;
  target.pushes += extra.pushes || 0;
  target.private += extra.private || 0;
  target.clicks += extra.clicks || (extra.pushes || 0) + (extra.private || 0);
  for (const rating of ["1", "2", "3", "4", "5"]) {
    target.byRating[rating] =
      (target.byRating[rating] || 0) + (extra.byRating?.[rating] || 0);
  }
  return target;
}

const pad = (value) => String(value).padStart(15, "0");
const suffix = () => randomBytes(4).toString("hex");

function eventKey(restId, { ts, type, rating, qrId }) {
  const parts = [
    EVENT_PREFIX + restId,
    pad(ts),
    type,
    rating ? String(rating) : "0",
    qrId || "none",
    suffix(),
  ];
  return parts.join(SEP);
}

export async function recordEvent(
  restId,
  {
    type,
    rating = null,
    qrId = "",
    review = "",
    sessionId = "",
    deviceId = "",
    ip = "",
    userAgent = "",
    clicked = false,
    brandId = "",
    category = "",
    ts = Date.now(),
  }
) {
  const key = eventKey(restId, { ts, type, rating, qrId });
  // Every event keeps its attribution so the admin/owner entry tables can show
  // IP, device and the exact text that was picked. The key still carries the
  // dimensions used for counters, so summaries never need a value read.
  const value = {
    review: review || "",
    sessionId,
    deviceId,
    ip,
    userAgent,
    clicked: Boolean(clicked),
    brandId: brandId || "",
    category: category || "",
  };
  await dbSet(key, value);
  return key;
}

export async function recordFeedback(restId, entry) {
  const ts = Date.parse(entry.ts) || Date.now();
  const key = [
    FEEDBACK_PREFIX + restId,
    pad(ts),
    String(entry.rating ?? ""),
    entry.qrId || "none",
    suffix(),
  ].join(SEP);
  await dbSet(key, entry);
  return key;
}

function parseEventKey(key) {
  // ev/<restId>~<ts>~<type>~<rating>~<qrId>~<rand>
  const body = key.slice(EVENT_PREFIX.length);
  const parts = body.split(SEP);
  if (parts.length < 6) return null;
  const [restId, ts, type, rating, qrId] = parts;
  if (!restId || !type) return null;
  return {
    key,
    restId,
    ts: Number(ts) || 0,
    type,
    rating: rating && rating !== "0" ? Number(rating) : null,
    qrId: qrId === "none" ? "" : qrId,
    hasReview: type === "select" || type === "push",
  };
}

/** Newest first. `prefix` defaults to every restaurant. */
export async function readEvents(prefix = EVENT_PREFIX) {
  const keys = await dbList(prefix);
  return keys
    .map(parseEventKey)
    .filter(Boolean)
    .sort((a, b) => b.ts - a.ts || (a.key < b.key ? 1 : -1));
}

/** Prefix that scopes a listing to a single restaurant's events. */
export function restEventPrefix(restId) {
  return `${EVENT_PREFIX}${restId}${SEP}`;
}

/* Dedicated scan log: one key per QR visit. The product and QR id live in the
 * value; the timestamp lives in the key so prefix listing stays cheap. */
const SCAN_PREFIX = "scan/";
export const SCAN_ROOT = SCAN_PREFIX;

function scanKey(businessId, ts, id) {
  return `${SCAN_PREFIX}${businessId}/${pad(ts)}${SEP}${id}`;
}

function parseScanKey(key) {
  if (!key.startsWith(SCAN_PREFIX)) return null;
  const body = key.slice(SCAN_PREFIX.length);
  const slash = body.indexOf("/");
  if (slash < 1) return null;
  const sep = body.indexOf(SEP, slash + 1);
  if (sep < 0) return null;
  const businessId = body.slice(0, slash);
  const ts = Number(body.slice(slash + 1, sep));
  if (!businessId || !Number.isFinite(ts)) return null;
  return { key, businessId, ts, id: body.slice(sep + 1) };
}

/** Scan prefix for one business, or every business when id is blank. */
export function scanPrefix(businessId = "") {
  return businessId ? `${SCAN_PREFIX}${businessId}/` : SCAN_PREFIX;
}

export async function recordScan(
  businessId,
  { qrId = "", product = "review", userAgent = "", sessionId = "", deviceId = "", ts = Date.now(), id = "" } = {}
) {
  if (!businessId) return null;
  // A caller-supplied id makes migrations idempotent (same source key → same
  // scan key), while live traffic keeps a random suffix.
  const safeId = String(id || "").replace(/[~]/g, "").slice(0, 40) || suffix();
  const key = scanKey(businessId, ts, safeId);
  await dbSet(key, {
    id: key.slice(key.lastIndexOf(SEP) + 1),
    businessId,
    qrId: String(qrId || "").slice(0, 80),
    product: ["review", "menu", "queue", "rewards"].includes(product) ? product : "review",
    userAgent: String(userAgent || "").slice(0, 300),
    sessionId: String(sessionId || "").slice(0, 80),
    deviceId: String(deviceId || "").slice(0, 80),
    ts: Number(ts) || Date.now(),
    createdAt: new Date(ts).toISOString(),
  });
  return key;
}

/** Cheap count from keys only; no value reads. */
export async function scanStats({ businessId = "", from = "", to = "" } = {}) {
  const keys = await dbList(scanPrefix(businessId));
  let total = 0;
  let firstTs = 0;
  let lastTs = 0;
  const byProduct = { review: 0, menu: 0, queue: 0, rewards: 0 };
  for (const key of keys) {
    const parsed = parseScanKey(key);
    if (!parsed) continue;
    const day = new Date(parsed.ts).toISOString().slice(0, 10);
    if (from && day < from) continue;
    if (to && day > to) continue;
    total += 1;
    firstTs = firstTs ? Math.min(firstTs, parsed.ts) : parsed.ts;
    lastTs = Math.max(lastTs, parsed.ts);
  }
  // Product breakdown needs values, but only for the capped window used by the
  // dashboard. Large exports use readScans instead.
  const window = keys.slice(-500);
  const values = await Promise.all(window.map((key) => dbGet(key)));
  for (const value of values) {
    if (!value) continue;
    if (byProduct[value.product] != null) byProduct[value.product] += 1;
  }
  return {
    total,
    byProduct,
    firstAt: firstTs ? new Date(firstTs).toISOString() : null,
    lastAt: lastTs ? new Date(lastTs).toISOString() : null,
  };
}

/** Newest-first scan rows, capped. Admin keeps raw fields; owner strips them. */
export async function readScans({ businessId = "", from = "", to = "", limit = 100 } = {}) {
  const keys = (await dbList(scanPrefix(businessId)))
    .map(parseScanKey)
    .filter(Boolean)
    .filter((item) => {
      const day = new Date(item.ts).toISOString().slice(0, 10);
      return (!from || day >= from) && (!to || day <= to);
    })
    .sort((a, b) => b.ts - a.ts)
    .slice(0, Math.min(Math.max(1, limit), 500));
  const values = await Promise.all(keys.map((key) => dbGet(key.key)));
  return keys.map((key, index) => ({ ...(values[index] || {}), ...key }));
}

/** Single pass over an already-listed event array. */
export function summarize(events) {
  const totals = blankStats();
  const byRest = new Map();
  const byQr = new Map();

  for (const event of events) {
    applyEvent(totals, event.type, event.rating);

    let restStats = byRest.get(event.restId);
    if (!restStats) {
      restStats = blankStats();
      byRest.set(event.restId, restStats);
    }
    applyEvent(restStats, event.type, event.rating);

    const qrKey = `${event.restId}|${event.qrId}`;
    let qrStats = byQr.get(qrKey);
    if (!qrStats) {
      qrStats = blankStats();
      byQr.set(qrKey, qrStats);
    }
    applyEvent(qrStats, event.type, event.rating);
  }

  return { totals, byRest, byQr };
}

export function qrStatsFrom(byQr, restId, qrId) {
  return byQr.get(`${restId}|${qrId}`) ?? blankStats();
}

/** Number of feedback texts, up to `limit`. Counts keys, reads no text. */
export async function countFeedback(restId, limit) {
  return Math.min(limit, (await dbList(`${FEEDBACK_PREFIX}${restId}${SEP}`)).length);
}

/** Feedback text, newest first. */
export async function readFeedback(restId, limit = 40) {
  const prefix = `${FEEDBACK_PREFIX}${restId}${SEP}`;
  const keys = await dbList(prefix);
  keys.sort((a, b) => {
    const ta = Number(a.split(SEP)[1]) || 0;
    const tb = Number(b.split(SEP)[1]) || 0;
    return tb - ta;
  });

  const items = [];
  for (const value of await dbGetAll(keys.slice(0, limit))) {
    if (value) items.push(value);
  }
  return items;
}

/**
 * Attach the stored review text to the events that carry one, capped so a busy
 * dashboard never fans out into hundreds of reads.
 */
export async function hydrateReviews(events, limit = 24) {
  const wanted = events.filter((event) => event.hasReview).slice(0, limit);
  const values = new Map();
  (await dbGetAll(wanted.map((event) => event.key))).forEach((value, index) => values.set(wanted[index], value));
  return events.map((event) => ({ ...event, review: values.get(event)?.review ?? null, ...values.get(event) }));
}

/**
 * Hydrate every event in a capped window with its stored value (IP, device,
 * picked text, button click). Used by the admin/owner entry tables where a
 * complete row matters more than saving reads.
 */
export async function readEventEntries(events, limit = 300) {
  const window = events.slice(0, limit);
  const values = new Array(window.length).fill(null);
  // Blob reads are network calls; batch them so a 300-row table does not turn
  // into 300 sequential round trips.
  const size = 40;
  for (let start = 0; start < window.length; start += size) {
    const slice = window.slice(start, start + size);
    // eslint-disable-next-line no-await-in-loop
    const batch = await Promise.all(slice.map((event) => dbGet(event.key)));
    for (let i = 0; i < slice.length; i += 1) values[start + i] = batch[i];
  }
  return window.map((event, index) => {
    const value = values[index];
    return {
      ...event,
      review: value?.review ?? null,
      sessionId: value?.sessionId ?? null,
      deviceId: value?.deviceId ?? null,
      ip: value?.ip ?? null,
      ipHash: value?.ipHash ?? null,
      userAgent: value?.userAgent ?? null,
      clicked: Boolean(value?.clicked),
      category: value?.category ?? "",
    };
  });
}
