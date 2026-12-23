import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { dbGet, dbList, dbSet } from "./store.js";

/**
 * Append-only activity log (KV), newest-first by key.
 *
 *   activity/<tsPad>~<id>~<module>~<actorRole>~<businessId>
 *
 * The last three parts let a filtered list skip rows without reading them, so
 * a quiet module or shop is never hidden by a busy one. Older entries stop at
 * <id>; they are read once to learn the same facts and stay fully listed.
 */
export const ACTIVITY_PREFIX = "activity/";
export const ACTIVITY_MODULES = ["review", "menu", "queue", "reward", "plan"];
export const ACTIVITY_ROLES = ["super_admin", "admin", "owner", "assistant", "customer", "system"];

const READ_BATCH = 40;
const actorContext = new AsyncLocalStorage();

/**
 * Who is making this request. Routes keep logging "admin" / "owner"; the
 * signed-in session decides whether that is really the super admin, a hired
 * admin or an assistant. An approved request keeps the admin who asked for it.
 */
export function runAsActor(actor, next) {
  if (actorContext.getStore()?.approved) return next();
  return actorContext.run(actor, next);
}

export function activityModule(type) {
  const value = String(type || "");
  if (/^review/.test(value)) return "review";
  if (/^(menu|order)/.test(value)) return "menu";
  if (/^queue/.test(value)) return "queue";
  if (/^reward/.test(value)) return "reward";
  if (/^(plan|custom_plan|subscription|renewal|expiry)/.test(value)) return "plan";
  return "other";
}

/** Older entries used other words for the same people. */
function normalRole(role) {
  if (role === "client") return "assistant";
  if (role === "visitor") return "customer";
  return ACTIVITY_ROLES.includes(role) ? role : "admin";
}

function pad(ts) { return String(ts).padStart(15, "0"); }
function id() { return randomBytes(4).toString("hex"); }

export async function logActivity({ type, businessId = "", actorId = "admin", actorRole = "admin", message = "", meta = {} }) {
  const ts = Date.now();
  const actor = ["admin", "owner"].includes(actorRole) ? actorContext.getStore() : null;
  const role = normalRole(actor?.role || actorRole);
  const biz = String(businessId || "");
  const kind = String(type || "info");
  const key = `${ACTIVITY_PREFIX}${pad(ts)}~${id()}~${activityModule(kind)}~${role}~${biz.replace(/[^\w-]/g, "")}`;
  const entry = {
    id: key.slice(ACTIVITY_PREFIX.length),
    type: kind,
    businessId: biz,
    actorId: String(actor?.id || actorId || "admin"),
    actorRole: role,
    message: String(message || "").slice(0, 240),
    meta: {
      ...(meta && typeof meta === "object" ? meta : {}),
      ...(actor?.approved ? { approvedBy: "super_admin" } : {}),
    },
    createdAt: new Date(ts).toISOString(),
  };
  await dbSet(key, entry);
  return entry;
}

/* Entries never change, so what an older key means is learned only once. */
const legacyFacts = new Map();

function factsFromKey(key) {
  const [ts, , module, role, businessId] = key.slice(ACTIVITY_PREFIX.length).split("~");
  if (!module) return legacyFacts.get(key) || null;
  return { module, role, businessId: businessId || "", day: new Date(Number(ts)).toISOString().slice(0, 10) };
}

async function readAll(keys, onRow) {
  for (let i = 0; i < keys.length; i += READ_BATCH) {
    // eslint-disable-next-line no-await-in-loop
    const values = await Promise.all(keys.slice(i, i + READ_BATCH).map((key) => dbGet(key)));
    values.forEach((value, index) => onRow(keys[i + index], value));
  }
}

async function newestKeys() {
  return (await dbList(ACTIVITY_PREFIX)).sort().reverse();
}

/**
 * Filtered page of the log. Filters run before the page is cut, so `total` and
 * every page are complete for that module / business / person.
 */
export async function queryActivity({
  module = "",
  businessIds = [],
  role = "",
  from = "",
  to = "",
  page = 1,
  pageSize = 25,
} = {}) {
  const keys = await newestKeys();
  await readAll(
    keys.filter((key) => !factsFromKey(key)),
    (key, value) => {
      if (!value) return;
      legacyFacts.set(key, {
        module: activityModule(value.type),
        role: normalRole(value.actorRole),
        businessId: String(value.businessId || ""),
        day: String(value.createdAt || "").slice(0, 10),
      });
    }
  );
  const wanted = new Set(businessIds);
  const matches = keys.filter((key) => {
    const facts = factsFromKey(key);
    if (!facts) return false;
    if (module && facts.module !== module) return false;
    if (role?.length && ![role].flat().includes(facts.role)) return false;
    if (wanted.size && !wanted.has(facts.businessId)) return false;
    if (from && facts.day < from) return false;
    if (to && facts.day > to) return false;
    return true;
  });
  const start = (Math.max(1, page) - 1) * pageSize;
  const rows = [];
  await readAll(matches.slice(start, start + pageSize), (_key, value) => {
    if (value) rows.push({ ...value, actorRole: normalRole(value.actorRole), changes: activityChanges(value) });
  });
  return { rows, total: matches.length };
}

/** Queue rows have always stored from/to, so they can show it retroactively. */
export function activityChanges(entry) {
  if (Array.isArray(entry?.meta?.changes)) return entry.meta.changes;
  const { from, to } = entry?.meta || {};
  return from && to ? [{ field: "Status", before: String(from), after: String(to) }] : [];
}

export async function listActivity(limit = 40) {
  return (await queryActivity({ pageSize: Math.max(1, limit) })).rows;
}

/** Owner-safe history: only one business and only public fields. */
export async function listBusinessActivity(businessId, { from = "", to = "", limit = 200, module = "", role = "" } = {}) {
  const pageSize = Math.min(300, Math.max(1, Number(limit) || 200));
  const { rows } = await queryActivity({ businessIds: [businessId], from, to, pageSize, module, role });
  return rows.map((value) => ({
    id: String(value.id || ""),
    type: String(value.type || "info"),
    message: String(value.message || ""),
    createdAt: String(value.createdAt || ""),
    actorRole: value.actorRole,
    changes: value.changes,
  }));
}
