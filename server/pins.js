import { randomBytes, randomInt, scryptSync, timingSafeEqual } from "node:crypto";
import { dbDel, dbGet, dbList, dbSet } from "./store.js";

/** Short staff-device login codes. Never store the plaintext PIN. */
const PREFIX = "pin/";
const MAX_PINS = 200;
const DEFAULT_TTL_DAYS = 30;

export const PIN_SCOPES = {
  review: ["review"],
  menu: ["menu"],
  queue: ["queue"],
  reward: ["rewards"],
  "review-menu": ["review", "menu"],
  "review-queue": ["review", "queue"],
  "review-reward": ["review", "rewards"],
  "menu-reward": ["menu", "rewards"],
  "review-menu-queue": ["review", "menu", "queue"],
  all: ["review", "menu", "queue", "rewards"],
  // Internal aliases for combos sold in Phase C but absent from the exact
  // Phase D ten. They stay out of the public scope picker.
  "menu-queue": ["menu", "queue"],
  "queue-reward": ["queue", "rewards"],
};

function cleanId(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 40);
}

function hashPin(pin) {
  const salt = randomBytes(12).toString("hex");
  const derived = scryptSync(String(pin), salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

function verifyPin(pin, stored) {
  const parts = String(stored || "").split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") return false;
  let expected;
  try {
    expected = Buffer.from(parts[2], "hex");
    const actual = scryptSync(String(pin), parts[1], expected.length);
    return expected.length === actual.length && timingSafeEqual(expected, actual);
  } catch {
    return false;
  }
}

function normalize(raw) {
  if (!raw || typeof raw !== "object") return null;
  const scope = cleanId(raw.scope);
  if (!PIN_SCOPES[scope]) return null;
  return {
    id: cleanId(raw.id),
    businessId: String(raw.businessId || ""),
    scope,
    products: PIN_SCOPES[scope],
    label: String(raw.label || "").slice(0, 80),
    pinHash: String(raw.pinHash || ""),
    expiresAt: raw.expiresAt ? Number(raw.expiresAt) : null,
    failedAttempts: Number(raw.failedAttempts) || 0,
    lockedUntil: Number(raw.lockedUntil) || 0,
    lastUsedAt: raw.lastUsedAt ? String(raw.lastUsedAt) : "",
    createdAt: String(raw.createdAt || ""),
    revokedAt: raw.revokedAt ? String(raw.revokedAt) : "",
    // Bumped on revoke/rotate/restore so tokens issued earlier stop working
    // even if the code is later restored.
    sessionVersion: Number(raw.sessionVersion) || 0,
  };
}

function publicView(entry) {
  if (!entry) return null;
  const { pinHash, ...safe } = entry;
  return { ...safe, active: !entry.revokedAt && (!entry.expiresAt || entry.expiresAt > Date.now()) };
}

function makePin() {
  return String(randomInt(0, 10000)).padStart(4, "0");
}

export async function createPin(input) {
  const businessId = String(input?.businessId || "");
  const scope = cleanId(input?.scope);
  if (!businessId || !PIN_SCOPES[scope]) {
    throw Object.assign(new Error("Choose a valid business and combination."), { status: 400 });
  }
  const pin = input?.pin ? String(input.pin) : makePin();
  if (!/^\d{4}$/.test(pin)) {
    throw Object.assign(new Error("The assistant code must be exactly 4 digits."), { status: 400 });
  }
  const id = `pin_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const days = input?.expiryDays;
  const parsedDays = days === null ? null : Number(days);
  const ttlDays =
    days === null
      ? null
      : Number.isFinite(parsedDays) && parsedDays > 0
        ? Math.min(365, parsedDays)
        : DEFAULT_TTL_DAYS;
  const entry = normalize({
    id,
    businessId,
    scope,
    label: input?.label,
    pinHash: hashPin(pin),
    expiresAt: ttlDays === null ? null : Date.now() + ttlDays * 86400000,
    createdAt: new Date().toISOString(),
  });
  await dbSet(`${PREFIX}${id}`, entry);
  return { entry: publicView(entry), pin };
}

export async function rotatePin(id, input) {
  const raw = await dbGet(`${PREFIX}${cleanId(id)}`);
  if (!raw) throw Object.assign(new Error("Assistant code not found."), { status: 404 });
  const pin = input?.pin ? String(input.pin) : makePin();
  if (!/^\d{4}$/.test(pin)) {
    throw Object.assign(new Error("The assistant code must be exactly 4 digits."), { status: 400 });
  }
  if (
    input?.expiryDays !== undefined &&
    input.expiryDays !== null &&
    (!Number.isFinite(Number(input.expiryDays)) || Number(input.expiryDays) <= 0)
  ) {
    throw Object.assign(new Error("Expiry must be a positive number of days, or null."), { status: 400 });
  }
  const next = {
    ...raw,
    pinHash: hashPin(pin),
    failedAttempts: 0,
    lockedUntil: 0,
    sessionVersion: (Number(raw.sessionVersion) || 0) + 1,
    ...(input?.expiryDays !== undefined
      ? { expiresAt: input.expiryDays === null ? null : Date.now() + Number(input.expiryDays) * 86400000 }
      : {}),
  };
  await dbSet(`${PREFIX}${raw.id}`, next);
  return { entry: publicView(normalize(next)), pin };
}

/** Give the same code more time. The code, its sessions and its scope stay as
 *  they are; days are added to the current end date while it is still running. */
export async function extendPin(id, input) {
  const key = `${PREFIX}${cleanId(id)}`;
  const raw = normalize(await dbGet(key));
  const fail = (message, status = 400) => Object.assign(new Error(message), { status });
  if (!raw) throw fail("Assistant code not found.", 404);
  if (raw.revokedAt) throw fail("This code was revoked. Cancel the revoke first, then extend it.", 409);
  let expiresAt = null;
  if (input?.until) {
    // End of the chosen day in India, so the date shown is a full working day.
    expiresAt = /^\d{4}-\d{2}-\d{2}$/.test(String(input.until))
      ? Date.parse(`${input.until}T23:59:59+05:30`)
      : NaN;
    if (!(expiresAt > Date.now())) throw fail("Choose a date from today onwards.");
  } else if (input?.days !== null) {
    const days = Number(input?.days);
    if (!Number.isInteger(days) || days < 1 || days > 365) throw fail("Choose 1 to 365 days.");
    expiresAt = Math.max(Date.now(), raw.expiresAt || 0) + days * 86400000;
  }
  const next = { ...raw, expiresAt };
  await dbSet(key, next);
  return { entry: publicView(next), previousExpiresAt: raw.expiresAt };
}

export async function revokePin(id) {
  const key = `${PREFIX}${cleanId(id)}`;
  const raw = await dbGet(key);
  if (!raw) throw Object.assign(new Error("Assistant code not found."), { status: 404 });
  const next = {
    ...raw,
    revokedAt: new Date().toISOString(),
    sessionVersion: (Number(raw.sessionVersion) || 0) + 1,
  };
  await dbSet(key, next);
  return publicView(normalize(next));
}

/** Cancel a revoke: the code works for new logins again. Old sessions stay
 *  invalid because the session version was bumped when it was revoked. */
export async function restorePin(id) {
  const key = `${PREFIX}${cleanId(id)}`;
  const raw = await dbGet(key);
  if (!raw) throw Object.assign(new Error("Assistant code not found."), { status: 404 });
  const current = normalize(raw);
  if (!current) throw Object.assign(new Error("Assistant code not found."), { status: 404 });
  if (!current.revokedAt) return publicView(current);
  const next = {
    ...raw,
    revokedAt: "",
    failedAttempts: 0,
    lockedUntil: 0,
    sessionVersion: (Number(raw.sessionVersion) || 0) + 1,
  };
  await dbSet(key, next);
  return publicView(normalize(next));
}

/** Re-check a stored PIN session on every owner API call. */
export async function checkPinSession(id, businessId, version = 0) {
  const raw = normalize(await dbGet(`${PREFIX}${cleanId(id)}`));
  if (!raw) return { error: "This assistant code no longer exists.", status: 401 };
  if (raw.businessId !== String(businessId || "")) {
    return { error: "This assistant code does not match this business.", status: 401 };
  }
  if (raw.revokedAt) return { error: "This assistant code was revoked.", status: 401 };
  if (raw.expiresAt && raw.expiresAt <= Date.now()) {
    return { error: "This assistant code has expired.", status: 401 };
  }
  if ((Number(raw.sessionVersion) || 0) !== (Number(version) || 0)) {
    return { error: "This assistant code was changed. Sign in again.", status: 401 };
  }
  return { entry: publicView(raw) };
}

export async function listPins(businessId) {
  const ids = await dbList(PREFIX);
  const wanted = businessId ? String(businessId) : "";
  const rows = [];
  for (const key of ids) {
    const entry = normalize(await dbGet(key));
    if (entry && (!wanted || entry.businessId === wanted)) rows.push(publicView(entry));
  }
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, MAX_PINS);
}

/** Verify by code id + PIN. Lockout is per code id and IP. */
export async function checkPin(id, pin, ip = "unknown") {
  const key = `${PREFIX}${cleanId(id)}`;
  const raw = normalize(await dbGet(key));
  if (!raw || raw.revokedAt) return { error: "This assistant code is not active.", status: 401 };
  if (raw.expiresAt && raw.expiresAt <= Date.now()) {
    return { error: "This assistant code has expired.", status: 401 };
  }
  if (raw.lockedUntil > Date.now()) {
    return { error: "Too many failed attempts. Try again in 15 minutes.", status: 429 };
  }
  if (!/^\d{4}$/.test(String(pin || ""))) {
    return { error: "Enter the 4-digit assistant code.", status: 400 };
  }
  if (!verifyPin(pin, raw.pinHash)) {
    const failedAttempts = raw.failedAttempts + 1;
    const lockedUntil = failedAttempts >= 5 ? Date.now() + 15 * 60000 : 0;
    await dbSet(key, { ...raw, failedAttempts, lockedUntil, lastAttemptIp: String(ip).slice(0, 64) });
    if (lockedUntil) return { error: "Too many failed attempts. Try again in 15 minutes.", status: 429 };
    return { error: "Wrong assistant code.", status: 401 };
  }
  await dbSet(key, { ...raw, failedAttempts: 0, lockedUntil: 0, lastUsedAt: new Date().toISOString() });
  return { entry: raw };
}
