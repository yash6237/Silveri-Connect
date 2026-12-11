import { randomBytes } from "node:crypto";
import { dbDel, dbGet, dbList, dbSet } from "./store.js";

/**
 * Renewal requests are owner-initiated asks for the admin to renew a plan.
 * They are append-only documents under `renewal/<businessId>/<id>`; the admin
 * console lists the open ones and closes them when a plan is saved.
 */
const PREFIX = "renewal/";
const OPEN_DEDUPE_MS = 12 * 60 * 60 * 1000;

function requestId() {
  return `ren_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
}

function cleanNote(value) {
  return typeof value === "string" ? value.trim().slice(0, 200) : "";
}

function normalizeRequest(raw) {
  const doc = raw && typeof raw === "object" ? raw : {};
  const status = ["open", "done", "dismissed"].includes(doc.status) ? doc.status : "open";
  return {
    id: String(doc.id || ""),
    businessId: String(doc.businessId || ""),
    businessName: String(doc.businessName || ""),
    ownerEmail: String(doc.ownerEmail || ""),
    ownerPhone: String(doc.ownerPhone || ""),
    plan: String(doc.plan || ""),
    note: cleanNote(doc.note),
    status,
    requestedAt: String(doc.requestedAt || ""),
    closedAt: String(doc.closedAt || ""),
  };
}

export async function listRenewalRequests() {
  const keys = await dbList(PREFIX);
  const out = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (row) out.push(normalizeRequest(row));
  }
  out.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
  return out;
}

/** One open request per business per 12 hours keeps the admin list quiet. */
export async function createRenewalRequest(business, note = "") {
  const existing = (await listRenewalRequests()).find(
    (row) =>
      row.businessId === business.id &&
      row.status === "open" &&
      Date.now() - Date.parse(row.requestedAt) < OPEN_DEDUPE_MS
  );
  if (existing) return { request: existing, created: false };

  const entry = normalizeRequest({
    id: requestId(),
    businessId: business.id,
    businessName: business.name,
    ownerEmail: business.owner?.email || "",
    ownerPhone: business.phone || "",
    plan: business.subscription?.plan || "",
    note: cleanNote(note),
    status: "open",
    requestedAt: new Date().toISOString(),
  });
  await dbSet(`${PREFIX}${business.id}/${entry.id}`, entry);
  return { request: entry, created: true };
}

export async function closeRenewalRequests(businessId, status = "done") {
  const keys = await dbList(`${PREFIX}${businessId}/`);
  let closed = 0;
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (!row || row.status !== "open") continue;
    // eslint-disable-next-line no-await-in-loop
    await dbSet(key, { ...row, status, closedAt: new Date().toISOString() });
    closed += 1;
  }
  return closed;
}

export async function dismissRenewalRequest(businessId, id) {
  const key = `${PREFIX}${businessId}/${id}`;
  const row = await dbGet(key);
  if (!row) return null;
  const next = { ...row, status: "dismissed", closedAt: new Date().toISOString() };
  await dbSet(key, next);
  return normalizeRequest(next);
}

export async function removeRenewalRequests(businessId) {
  const keys = await dbList(`${PREFIX}${businessId}/`);
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    await dbDel(key);
  }
}
