import { randomBytes } from "node:crypto";
import { dbGet, dbList, dbSet } from "./store.js";

/**
 * Append-only activity log (KV). Stored as activity/<tsPad>~<id> so listing is
 * newest-first by key without reading values for ordering. Values stay small.
 */
export const ACTIVITY_PREFIX = "activity/";

function pad(ts) { return String(ts).padStart(15, "0"); }
function id() { return randomBytes(4).toString("hex"); }

export async function logActivity({ type, businessId = "", actorId = "admin", actorRole = "admin", message = "", meta = {} }) {
  const ts = Date.now();
  const key = `${ACTIVITY_PREFIX}${pad(ts)}~${id()}`;
  const entry = {
    id: key.slice(ACTIVITY_PREFIX.length),
    type: String(type || "info"),
    businessId: String(businessId || ""),
    actorId: String(actorId || "admin"),
    actorRole: String(actorRole || "admin"),
    message: String(message || "").slice(0, 240),
    meta: meta && typeof meta === "object" ? meta : {},
    createdAt: new Date(ts).toISOString(),
  };
  await dbSet(key, entry);
  return entry;
}

export async function listActivity(limit = 40) {
  const keys = (await dbList(ACTIVITY_PREFIX)).sort().reverse().slice(0, Math.max(1, limit));
  const rows = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (value) rows.push(value);
  }
  return rows;
}

/**
 * Owner-safe history: only one business, only public fields, and the newest
 * matching rows. Filtering after a global `listActivity(limit)` would let a
 * busy shop hide a quiet shop's events, so read keys newest-first instead.
 */
export async function listBusinessActivity(businessId, { from = "", to = "", limit = 200 } = {}) {
  const keys = (await dbList(ACTIVITY_PREFIX)).sort().reverse();
  const rows = [];
  const max = Math.min(300, Math.max(1, Number(limit) || 200));
  for (const key of keys) {
    if (rows.length >= max) break;
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (!value || value.businessId !== businessId) continue;
    const day = String(value.createdAt || "").slice(0, 10);
    if (from && day < from) continue;
    if (to && day > to) continue;
    rows.push({
      id: value.id || key.slice(ACTIVITY_PREFIX.length),
      type: String(value.type || "info"),
      message: String(value.message || ""),
      createdAt: String(value.createdAt || ""),
    });
  }
  return rows;
}
