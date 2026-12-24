import { dbGetAll, mapLimit, dbList } from "./store.js";

/**
 * Visitors (a business's end customers) built from the append-only event log.
 *
 * A guest is identified by the browser device id stored in localStorage. When
 * no device id exists (older events, curl, privacy-hardened browsers) we fall
 * back to the IP + browser fingerprint so one row is still one person-ish and
 * not one row per event. Nothing here is written to the store: profiles are
 * recomputed on read, so retention is controlled by the read window.
 *
 * Privacy contract:
 * - admin receives device id, IP, browser and platform;
 * - owner receives name/phone (when a queue entry captured them), counts and
 *   dates only — never device, IP or raw browser data;
 * - public pages never call these functions.
 */

const DEFAULT_RETENTION_DAYS = 90;

export const VISITOR_RETENTION_DAYS = Math.min(
  365,
  Math.max(1, Number(process.env.VISITOR_RETENTION_DAYS) || DEFAULT_RETENTION_DAYS)
);

/** Reading every event value is a network round trip; cap the window. */
export const VISITOR_EVENT_CAP = 1200;

/** How far back queue customer names/phones are used for linking. */
export const QUEUE_LINK_DAYS = 30;

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.min(max, Math.max(min, Math.trunc(number)));
}

export function visitorPageParams(query) {
  const pageSize = clampInt(query.pageSize, 5, 100, 20);
  const page = clampInt(query.page, 1, 100000, 1);
  return { page, pageSize };
}

function shortHash(value) {
  let hash = 5381;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) + hash + value.charCodeAt(index)) | 0;
  }
  return (hash >>> 0).toString(36);
}

/** Stable, non-reversible-looking id for the UI that hides the raw device id. */
export function visitorId(restId, key) {
  return `vis_${shortHash(`${restId}|${key}`)}`;
}

export function visitorKeyOf(event) {
  const device = String(event.deviceId || "").trim();
  if (device) return `dev:${device}`;
  const ip = String(event.ip || "").trim();
  if (ip) return `ip:${ip}|${shortHash(String(event.userAgent || "").trim())}`;
  if (event.sessionId) return `ses:${event.sessionId}`;
  return `ev:${event.ts}:${event.type}`;
}

export function browserOf(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "";
  if (/Edg\//.test(ua)) return "Edge";
  if (/OPR\/|Opera/.test(ua)) return "Opera";
  if (/SamsungBrowser\//.test(ua)) return "Samsung Internet";
  if (/Chrome\//.test(ua)) return "Chrome";
  if (/Firefox\//.test(ua)) return "Firefox";
  if (/Safari\//.test(ua)) return "Safari";
  return "Other";
}

export function platformOf(userAgent) {
  const ua = String(userAgent || "");
  if (!ua) return "";
  if (/Android/.test(ua)) return "Android";
  if (/iPhone|iPad|iPod/.test(ua)) return "iOS";
  if (/Windows/.test(ua)) return "Windows";
  if (/Mac OS X|Macintosh/.test(ua)) return "macOS";
  if (/Linux/.test(ua)) return "Linux";
  return "Other";
}

/**
 * Queue entries for the last `days` days, indexed by business and device id
 * so a queue guest's name and phone can be attached to their QR activity there. The
 * same device at another business may be another person, so it is never joined.
 */
export async function readQueueCustomers(businessIds, days = QUEUE_LINK_DAYS) {
  const byDevice = new Map();
  // Every entry read, for per-person queue counts (guests without a device too).
  byDevice.entries = [];
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  // Queue linking is a bonus: a hard global budget keeps the users page snappy
  // even when several outlets have been busy for weeks.
  let budget = 250;

  const lists = await mapLimit(businessIds, (businessId) => dbList(`queue/${businessId}/`));
  const wanted = [];
  for (const [index, businessId] of businessIds.entries()) {
    if (budget <= 0) break;
    const keys = lists[index];
    // Newest day first, then stop once the day folder is older than the cutoff.
    const sorted = keys
      .map((key) => ({
        key,
        day: key.slice(`queue/${businessId}/`.length, `queue/${businessId}/`.length + 10),
      }))
      .filter((row) => /^\d{4}-\d{2}-\d{2}$/.test(row.day))
      .sort((a, b) => b.day.localeCompare(a.day) || b.key.localeCompare(a.key));

    for (const row of sorted) {
      if (budget <= 0) break;
      const dayMs = Date.parse(`${row.day}T23:59:59+05:30`);
      if (Number.isFinite(dayMs) && dayMs < cutoff) break;
      budget -= 1;
      wanted.push({ key: row.key, businessId });
    }
  }

  const entries = await dbGetAll(wanted.map((row) => row.key));
  for (const [index, { businessId }] of wanted.entries()) {
    const entry = entries[index];
    if (entry) byDevice.entries.push({ ...entry, businessId });
    const device = String(entry?.deviceId || "").trim();
    if (!entry || !device) continue;
    const existing = byDevice.get(`${businessId}|${device}`);
    const stamp = Number(entry.joinedAtMs) || Date.parse(entry.joinedAt) || 0;
    const existingStamp = Number(existing?.joinedAtMs) || Date.parse(existing?.joinedAt) || 0;
    if (!existing || stamp > existingStamp) {
      byDevice.set(`${businessId}|${device}`, { ...entry, businessId });
    }
  }

  return byDevice;
}

function bump(map, key) {
  map[key] = (map[key] || 0) + 1;
}

/**
 * Fold hydrated events into one row per (business, visitor).
 * Expected event shape: `readEventEntries` output (ts, type, rating, qrId,
 * restId, deviceId, ip, userAgent, sessionId, review).
 */
export function buildVisitorProfiles(
  events,
  { businesses, queueByDevice, ordersByDevice } = {}
) {
  const businessById = new Map((businesses || []).map((business) => [business.id, business]));
  const profiles = new Map();

  for (const event of events) {
    const restId = event.restId;
    if (!restId) continue;
    const key = visitorKeyOf(event);
    const id = visitorId(restId, key);
    const ts = Number(event.ts) || 0;

    let visitor = profiles.get(id);
    if (!visitor) {
      visitor = {
        id,
        key,
        businessId: restId,
        firstSeenMs: ts,
        lastSeenMs: ts,
        scans: 0,
        selects: 0,
        reviews: 0,
        posted: 0,
        privateCount: 0,
        clicks: 0,
        qr: 0,
        direct: 0,
        ratings: {},
        lastRating: null,
        lastRatingMs: 0,
        lastReviewText: "",
        deviceId: "",
        ip: "",
        userAgent: "",
        sessions: new Set(),
        timeline: [],
      };
      profiles.set(id, visitor);
    }

    if (ts < visitor.firstSeenMs) visitor.firstSeenMs = ts;
    if (ts > visitor.lastSeenMs) visitor.lastSeenMs = ts;
    if (!visitor.deviceId && event.deviceId) visitor.deviceId = String(event.deviceId).trim();
    if (!visitor.ip && event.ip) visitor.ip = String(event.ip).trim();
    if (!visitor.userAgent && event.userAgent) visitor.userAgent = String(event.userAgent).trim();
    if (event.sessionId) visitor.sessions.add(String(event.sessionId));

    if (event.type === "scan") visitor.scans += 1;
    else if (event.type === "select") visitor.selects += 1;
    else if (event.type === "rate") visitor.reviews += 1;
    else if (event.type === "push") visitor.posted += 1;
    else if (event.type === "private") visitor.privateCount += 1;
    if (event.clicked) visitor.clicks += 1;

    if (event.qrId) visitor.qr += 1;
    else visitor.direct += 1;

    if (event.rating) {
      bump(visitor.ratings, String(event.rating));
      if (ts >= visitor.lastRatingMs) {
        visitor.lastRating = Number(event.rating);
        visitor.lastRatingMs = ts;
        if (event.review) visitor.lastReviewText = String(event.review);
      }
    }

    if (visitor.timeline.length < 80) {
      visitor.timeline.push({
        ts: new Date(ts).toISOString(),
        type: event.type,
        rating: event.rating ?? null,
        review: event.review ?? null,
        qrId: event.qrId || null,
        deviceId: visitor.deviceId || null,
        ip: visitor.ip || null,
        clicked: Boolean(event.clicked),
      });
    }
  }

  const rows = [];
  for (const visitor of profiles.values()) {
    const business = businessById.get(visitor.businessId) || {};
    const queue = visitor.deviceId ? queueByDevice?.get(`${visitor.businessId}|${visitor.deviceId}`) : null;
    const name = String(queue?.name || "").trim();
    const phone = String(queue?.phone || "").trim();
    rows.push({
      id: visitor.id,
      businessId: visitor.businessId,
      businessName: business.name || "Business",
      businessSlug: business.storeCode || business.slug || "",
      location: [business.area, business.city].filter(Boolean).join(", "),
      name,
      phone,
      email: "",
      deviceId: visitor.deviceId,
      ip: visitor.ip,
      browser: browserOf(visitor.userAgent),
      platform: platformOf(visitor.userAgent),
      firstSeen: new Date(visitor.firstSeenMs).toISOString(),
      lastSeen: new Date(visitor.lastSeenMs).toISOString(),
      lastSeenMs: visitor.lastSeenMs,
      scans: visitor.scans,
      selects: visitor.selects,
      reviews: visitor.reviews,
      posted: visitor.posted,
      privateCount: visitor.privateCount,
      clicks: visitor.clicks,
      sources: { qr: visitor.qr, direct: visitor.direct },
      ratings: visitor.ratings,
      rating: visitor.lastRating,
      reviewText: visitor.lastReviewText,
      sessions: visitor.sessions.size,
      orders: visitor.deviceId ? Number(ordersByDevice?.get(visitor.deviceId) || 0) : 0,
      known: Boolean(name || phone),
      timeline: visitor.timeline,
    });
  }

  return rows.sort((a, b) => b.lastSeenMs - a.lastSeenMs);
}

function inDateRange(ts, from, to) {
  const n = Number(ts || 0);
  if (!Number.isFinite(n) || n <= 0) return false;
  if (from) {
    const start = Date.parse(`${from}T00:00:00`);
    if (Number.isFinite(start) && n < start) return false;
  }
  if (to) {
    const end = Date.parse(`${to}T23:59:59.999`);
    if (Number.isFinite(end) && n > end) return false;
  }
  return true;
}

export function filterVisitors(rows, query = {}) {
  const search = String(query.search || "").trim().toLowerCase();
  const source = String(query.source || "all");
  const reviewed = String(query.reviewed || "all");
  const posted = String(query.posted || "all");
  const from = String(query.from || "").slice(0, 10);
  const to = String(query.to || "").slice(0, 10);

  return rows.filter((row) => {
    if ((from || to) && !inDateRange(row.lastSeenMs, from, to)) return false;
    if (source === "qr" && row.sources.qr === 0) return false;
    if (source === "direct" && row.sources.direct === 0) return false;
    if (reviewed === "yes" && row.reviews === 0) return false;
    if (reviewed === "no" && row.reviews > 0) return false;
    if (posted === "yes" && row.posted === 0) return false;
    if (posted === "no" && row.posted > 0) return false;
    if (search) {
      const haystack = [
        row.name,
        row.phone,
        row.deviceId,
        row.ip,
        row.businessName,
        row.location,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });
}

/** Owner-safe shape: no device id, IP, browser, platform or raw timeline ids. */
export function sanitizeVisitorForOwner(row) {
  const { deviceId, ip, browser, platform, key, timeline, ...safe } = row;
  void deviceId;
  void ip;
  void browser;
  void platform;
  void key;
  return {
    ...safe,
    timeline: (timeline || []).map(({ ts, type, rating, review, clicked }) => ({
      ts,
      type,
      rating,
      review,
      clicked,
    })),
  };
}
