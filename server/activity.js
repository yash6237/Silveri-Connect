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
