import { randomBytes } from "node:crypto";
import { dbDel, dbGet, dbList, dbSet } from "./store.js";
import { hashPassword, verifyPassword } from "./business.js";

/**
 * Staff admins and the super-admin approval queue.
 *
 * The super admin is still the env-password account (`ADMIN_PASSWORD`). Staff
 * admins get their own email/password record and see the exact same console —
 * the difference is enforced on the server: any write they make is queued here
 * until the super admin approves it.
 */

const ACCOUNT_PREFIX = "admin-account/";
const EMAIL_PREFIX = "admin-email/";
const APPROVAL_PREFIX = "admin-approval/";

export function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function publicAccount(doc) {
  if (!doc) return null;
  const { passHash: _passHash, ...rest } = doc;
  return rest;
}

export async function listAdminAccounts() {
  const keys = await dbList(ACCOUNT_PREFIX);
  const accounts = await Promise.all(keys.map((key) => dbGet(key)));
  return accounts
    .filter(Boolean)
    .map(publicAccount)
    .sort((a, b) => String(a.createdAt || "").localeCompare(String(b.createdAt || "")));
}

export async function getAdminAccount(id) {
  return publicAccount(await dbGet(`${ACCOUNT_PREFIX}${id}`));
}

export async function findAdminAccount(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const id = await dbGet(`${EMAIL_PREFIX}${normalized}`);
  if (!id) return null;
  return publicAccount(await dbGet(`${ACCOUNT_PREFIX}${id}`));
}

export async function findAdminAccountWithSecret(email) {
  const normalized = normalizeEmail(email);
  if (!normalized) return null;
  const id = await dbGet(`${EMAIL_PREFIX}${normalized}`);
  if (!id) return null;
  return dbGet(`${ACCOUNT_PREFIX}${id}`);
}

export async function verifyAdminCredentials(email, password) {
  const account = await findAdminAccountWithSecret(email);
  if (!account || account.status !== "active") return null;
  return verifyPassword(password, account.passHash) ? publicAccount(account) : null;
}

export async function createAdminAccount({ email, password, name, createdBy }) {
  const normalized = normalizeEmail(email);
  if (!normalized || !normalized.includes("@")) throw new Error("Enter a valid admin email.");
  if (String(password || "").length < 8) throw new Error("Admin password must be at least 8 characters.");
  const existing = await findAdminAccount(normalized);
  if (existing) throw new Error("An admin with this email already exists.");
  const id = `adm_${Date.now().toString(36)}_${randomBytes(5).toString("hex")}`;
  const account = {
    id,
    email: normalized,
    name: String(name || normalized.split("@")[0]).slice(0, 80),
    passHash: hashPassword(password),
    status: "active",
    createdBy: createdBy || "super_admin",
    createdAt: new Date().toISOString(),
    lastLoginAt: null,
  };
  await dbSet(`${ACCOUNT_PREFIX}${id}`, account);
  await dbSet(`${EMAIL_PREFIX}${normalized}`, id);
  return publicAccount(account);
}

export async function updateAdminAccount(id, patch) {
  const key = `${ACCOUNT_PREFIX}${id}`;
  const account = await dbGet(key);
  if (!account) return null;
  const status = patch?.status === "disabled" ? "disabled" : "active";
  const next = { ...account, status, updatedAt: new Date().toISOString() };
  await dbSet(key, next);
  return publicAccount(next);
}

export async function deleteAdminAccount(id) {
  const key = `${ACCOUNT_PREFIX}${id}`;
  const account = await dbGet(key);
  if (!account) return false;
  await dbDel(key);
  await dbDel(`${EMAIL_PREFIX}${normalizeEmail(account.email)}`);
  return true;
}

export async function touchAdminLogin(id) {
  const key = `${ACCOUNT_PREFIX}${id}`;
  const account = await dbGet(key);
  if (!account) return;
  await dbSet(key, { ...account, lastLoginAt: new Date().toISOString() });
}

/* ------------------------------- Approvals ------------------------------- */

export async function createApprovalRequest(request) {
  const id = `apr_${Date.now().toString(36)}_${randomBytes(5).toString("hex")}`;
  const approval = {
    id,
    status: "pending",
    method: String(request.method || "POST").toUpperCase(),
    path: String(request.path || ""),
    summary: request.summary || null,
    body: request.body && typeof request.body === "object" ? request.body : {},
    note: String(request.note || "").slice(0, 400),
    requestedBy: request.requestedBy || null,
    createdAt: new Date().toISOString(),
    resolvedAt: null,
    resolvedBy: null,
  };
  await dbSet(`${APPROVAL_PREFIX}${id}`, approval);
  return approval;
}

export async function listApprovalRequests() {
  const keys = await dbList(APPROVAL_PREFIX);
  const items = await Promise.all(keys.map((key) => dbGet(key)));
  return items
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
}

export async function getApprovalRequest(id) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(id || ""))) return null;
  return dbGet(`${APPROVAL_PREFIX}${id}`);
}

export async function resolveApprovalRequest(id, status, resolvedBy) {
  const approval = await getApprovalRequest(id);
  if (!approval || approval.status !== "pending") return null;
  const next = {
    ...approval,
    status: ["approved", "rejected", "failed"].includes(status) ? status : "rejected",
    resolvedAt: new Date().toISOString(),
    resolvedBy: resolvedBy || "super_admin",
  };
  await dbSet(`${APPROVAL_PREFIX}${id}`, next);
  return next;
}
