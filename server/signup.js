import { createHash, randomBytes } from "node:crypto";
import { hashPassword } from "./business.js";
import { dbDel, dbGet, dbGetAll, dbList, dbSet } from "./store.js";

/**
 * Signup approval + password reset tokens.
 *
 * The client asked for: signup → admin gets a confirmation mail → only after
 * admin approves can the client log in. Signups stay approvable for 24 hours so
 * the admin can act even if they do not check the console immediately; reset
 * links remain short-lived at 15 minutes. There is no paid mail provider
 * configured yet, so every "mail" here is a draft the admin copies out —
 * exactly like the renewal mail. The moment a provider key exists the same
 * records can be mailed automatically.
 */

function ttlMinutes(name, fallback = 15) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 && value <= 1440 ? Math.floor(value) : fallback;
}
// Env vars let ops tighten both windows without a code change;
// signupExpiryLabel() reports the real value everywhere it is shown.
const TOKEN_TTL_MS = ttlMinutes("TOKEN_TTL_MINUTES", 1440) * 60 * 1000;
const RESET_TTL_MS = ttlMinutes("RESET_TOKEN_TTL_MINUTES") * 60 * 1000;
const SIGNUP_MAX = 200;
const RESET_MAX = 200;

function nowMs() {
  return Date.now();
}

function makeToken() {
  return randomBytes(18).toString("base64url");
}

function cleanEmail(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .slice(0, 160);
}

function cleanText(value, max = 120) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function cleanSelection(value) {
  const raw = String(value || "").trim().toLowerCase();
  const aliases = {
    "ai-review": "review",
    "smart-review": "review",
    "qr-menu": "menu",
    loyalty: "rewards",
    tapqueue: "queue",
  };
  const mapped = aliases[raw] || raw;
  const allowed = new Set([
    "review",
    "menu",
    "queue",
    "reward",
    "rewards",
    "combo-a",
    "combo-b",
    "review-menu",
    "review-queue",
    "review-reward",
    "menu-queue",
    "menu-reward",
    "queue-reward",
    "review-menu-queue",
    "review-menu-reward",
    "review-queue-reward",
    "all",
    "starter",
    "growth",
    "scale",
  ]);
  return allowed.has(mapped) ? mapped : "";
}

function selectionToModules(selection, type) {
  const sel = cleanSelection(selection);
  const base = { review: false, menu: false, queue: false, rewards: false };
  const on = (...ids) => {
    const result = { ...base };
    for (const id of ids) {
      if (id === "review") result.review = true;
      if (id === "menu") result.menu = true;
      if (id === "queue") result.queue = true;
      if (id === "reward" || id === "rewards") result.rewards = true;
    }
    return result;
  };
  const single = (id, label) => ({ ...on(id), plan: "starter", label });
  const combo = (ids, label) => ({ ...on(...ids), plan: "growth", label });

  if (sel === "review") return single("review", "QR Review");
  if (sel === "menu") return single("menu", "Digital Menu");
  if (sel === "queue") return single("queue", "Waiting Queue");
  if (sel === "reward" || sel === "rewards") return single("reward", "Digital Reward");
  // Legacy starter combos stay mapped exactly as before.
  if (sel === "combo-a") return combo(["review", "menu"], "Combo A (QR Review + Digital Menu)");
  if (sel === "combo-b") return combo(["review", "queue"], "Combo B (QR Review + Waiting Queue)");
  if (sel === "review-menu") return combo(["review", "menu"], "QR Review + Digital Menu");
  if (sel === "review-queue") return combo(["review", "queue"], "QR Review + Waiting Queue");
  if (sel === "review-reward") return combo(["review", "reward"], "QR Review + Digital Reward");
  if (sel === "menu-queue") return combo(["menu", "queue"], "Digital Menu + Waiting Queue");
  if (sel === "menu-reward") return combo(["menu", "reward"], "Digital Menu + Digital Reward");
  if (sel === "queue-reward") return combo(["queue", "reward"], "Waiting Queue + Digital Reward");
  if (sel === "review-menu-queue") return combo(["review", "menu", "queue"], "QR Review + Digital Menu + Waiting Queue");
  if (sel === "review-menu-reward") return combo(["review", "menu", "reward"], "QR Review + Digital Menu + Digital Reward");
  if (sel === "review-queue-reward") return combo(["review", "queue", "reward"], "QR Review + Waiting Queue + Digital Reward");
  if (sel === "all" || sel === "growth" || sel === "scale") {
    return { ...on("review", "menu", "queue", "reward"), plan: sel === "scale" ? "scale" : "growth", label: "All products" };
  }
  return { ...on("menu", ...(type === "salon" ? ["queue"] : [])), plan: "starter", label: "Starter (default)" };
}
function normalizeEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const type = ["restaurant", "salon", "shop"].includes(raw.type) ? raw.type : "restaurant";
  const selectedProduct = cleanSelection(raw.selectedProduct) || "";
  const selectedPlan =
    cleanSelection(raw.selectedPlan) ||
    (selectedProduct ? selectionToModules(selectedProduct, type).plan : "");
  return {
    id: String(raw.id || ""),
    email: cleanEmail(raw.email),
    ownerName: cleanText(raw.ownerName, 80),
    businessName: cleanText(raw.businessName, 120),
    phone: cleanText(raw.phone, 20),
    city: cleanText(raw.city, 80),
    type,
    message: cleanText(raw.message, 400),
    selectedPlan,
    selectedProduct,
    // The catalogue plan, duration and price at the time of sign-up.
    purchase: raw.purchase?.planId ? raw.purchase : null,
    status: ["pending", "approved", "rejected", "expired"].includes(raw.status) ? raw.status : "pending",
    createdAt: String(raw.createdAt || ""),
    decidedAt: raw.decidedAt ? String(raw.decidedAt) : "",
    expiresAt: Number(raw.expiresAt) || 0,
    token: String(raw.token || ""),
    businessId: String(raw.businessId || ""),
    seenAt: raw.seenAt ? String(raw.seenAt) : "",
    // Requests made before email confirmation existed never ask for it.
    emailRequired: raw.emailRequired === true,
    emailConfirmedAt: raw.emailConfirmedAt ? String(raw.emailConfirmedAt) : "",
    emailError: raw.emailError ? String(raw.emailError).slice(0, 200) : "",
  };
}

/** Pending signups stay unread only until an admin opens the approvals list. */
export async function markAllSignupsSeen() {
  const ids = (await dbList("signup/")).filter((key) => !key.startsWith("signup/email/"));
  const now = new Date().toISOString();
  let count = 0;
  for (const key of ids) {
    // eslint-disable-next-line no-await-in-loop
    const raw = await dbGet(key);
    const entry = normalizeEntry(raw);
    if (!entry || entry.status !== "pending" || entry.seenAt) continue;
    // eslint-disable-next-line no-await-in-loop
    await dbSet(key, { ...raw, seenAt: now });
    count += 1;
  }
  return count;
}

export function signupSelection(entry) {
  if (entry?.purchase) {
    const { planId, planLabel, features } = entry.purchase;
    return { ...Object.fromEntries(features.map((id) => [id, true])), plan: planId, label: planLabel };
  }
  return selectionToModules(
    entry?.selectedProduct || entry?.selectedPlan,
    entry?.type || "restaurant"
  );
}

function expiryLabel(ms) {
  const minutes = Math.round(ms / 60000);
  if (minutes < 60) return `${minutes} minute${minutes === 1 ? "" : "s"}`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  const hoursText = `${hours} hour${hours === 1 ? "" : "s"}`;
  return rest ? `${hoursText} ${rest} minute${rest === 1 ? "" : "s"}` : hoursText;
}

export function signupExpiryLabel() {
  return expiryLabel(TOKEN_TTL_MS);
}

export function resetExpiryLabel() {
  return expiryLabel(RESET_TTL_MS);
}

export async function createSignupRequest(input) {
  const email = cleanEmail(input?.email);
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw Object.assign(new Error("Please enter a valid email."), { status: 400 });
  }
  const businessName = cleanText(input?.businessName, 120);
  if (businessName.length < 2) {
    throw Object.assign(new Error("Business name is required."), { status: 400 });
  }
  const password = String(input?.password || "");
  if (password.length < 6) {
    throw Object.assign(new Error("Password must be at least 6 characters."), { status: 400 });
  }

  // One open request per email: re-submitting refreshes the same request instead
  // of piling up duplicates in the admin console.
  const existing = await dbGet(`signup/email/${email}`);
  if (existing) {
    const current = normalizeEntry(await dbGet(`signup/${existing}`));
    if (current && current.status === "pending") {
      throw Object.assign(
        new Error("This email already has a pending request. Please wait for admin approval."),
        { status: 409 }
      );
    }
  }

  const id = `sig_${nowMs().toString(36)}${randomBytes(3).toString("hex")}`;
  const entry = normalizeEntry({
    id,
    email,
    ownerName: input?.ownerName,
    businessName,
    phone: input?.phone,
    city: input?.city,
    type: input?.type,
    message: input?.message,
    selectedPlan: input?.selectedPlan,
    selectedProduct: input?.selectedProduct,
    purchase: input?.purchase,
    status: "pending",
    createdAt: new Date().toISOString(),
    expiresAt: nowMs() + TOKEN_TTL_MS,
    token: makeToken(),
  });

  // Store the password hash separately so the raw password is never persisted.
  await dbSet(`signup/${id}`, { ...entry, passHash: hashPassword(password) });
  await dbSet(`signup/email/${email}`, id);

  const keys = await dbList("signup/");
  if (keys.length > SIGNUP_MAX) {
    const all = await Promise.all(keys.map(async (key) => normalizeEntry(await dbGet(key))));
    const stale = all
      .filter((item) => item && item.id !== id && item.status !== "pending")
      .sort((a, b) => String(a.decidedAt || a.createdAt).localeCompare(String(b.decidedAt || b.createdAt)))
      .slice(0, keys.length - SIGNUP_MAX);
    for (const item of stale) {
      if (!item) continue;
      await dbDel(`signup/${item.id}`);
      await dbDel(`signup/email/${item.email}`);
    }
  }

  return entry;
}

export async function listSignups() {
  const keys = await dbList("signup/");
  const ids = await dbGetAll(keys.filter((key) => key.startsWith("signup/email/")));
  const rows = [];
  for (const raw of await dbGetAll(ids.map((id) => `signup/${id}`))) {
    const entry = normalizeEntry(raw);
    if (entry) {
      if (entry.status === "pending" && entry.expiresAt && entry.expiresAt < nowMs()) {
        entry.status = "expired";
      }
      rows.push(entry);
    }
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return rows;
}

export async function getSignup(id) {
  const entry = normalizeEntry(await dbGet(`signup/${id}`));
  if (entry && entry.status === "pending" && entry.expiresAt && entry.expiresAt < nowMs()) {
    entry.status = "expired";
  }
  return entry;
}

export async function approveSignup(id) {
  const raw = await dbGet(`signup/${id}`);
  const entry = normalizeEntry(raw);
  if (!entry) throw Object.assign(new Error("Signup request not found."), { status: 404 });
  if (entry.status === "approved") return { ...entry, alreadyApproved: true };
  if (entry.status === "rejected") {
    throw Object.assign(new Error("This request was rejected."), { status: 409 });
  }
  // Expiry is computed on read, so an unapproved request past its approval
  // window must not sneak through if the admin clicks Approve late.
  const fresh = await getSignup(id);
  if (fresh?.status === "expired") {
    throw Object.assign(
      new Error(
        `This approval link expired after ${signupExpiryLabel()}. Ask the client to sign up again.`
      ),
      { status: 409 }
    );
  }
  const next = {
    ...raw,
    status: "approved",
    decidedAt: new Date().toISOString(),
  };
  await dbSet(`signup/${id}`, next);
  return normalizeEntry(next);
}

export async function rejectSignup(id) {
  const raw = await dbGet(`signup/${id}`);
  const entry = normalizeEntry(raw);
  if (!entry) throw Object.assign(new Error("Signup request not found."), { status: 404 });
  const next = { ...raw, status: "rejected", decidedAt: new Date().toISOString() };
  await dbSet(`signup/${id}`, next);
  return normalizeEntry(next);
}

export async function getSignupSecret(id) {
  const raw = await dbGet(`signup/${id}`);
  return { passHash: raw?.passHash || "" };
}

export async function setSignupBusinessId(id, businessId) {
  const raw = await dbGet(`signup/${id}`);
  if (!raw) return;
  await dbSet(`signup/${id}`, { ...raw, businessId: String(businessId || "") });
}

export async function findSignupByEmail(email) {
  const key = cleanEmail(email);
  if (!key) return null;
  const id = await dbGet(`signup/email/${key}`);
  if (!id) return null;
  return getSignup(id);
}

/** Admin-facing approval draft — copy into the admin's own mail app. */
export function signupApprovalMail(entry, baseUrl = "https://silveri-connect.netlify.app") {
  const name = entry.businessName || "a new business";
  const subject = `Silveri Connect signup: ${name} — approve or reject`;
  const body = [
    `A new signup is waiting for approval.`,
    ``,
    `Business: ${entry.businessName}`,
    `Owner: ${entry.ownerName || "-"}`,
    `Email: ${entry.email}`,
    `Phone: ${entry.phone || "-"}`,
    `City: ${entry.city || "-"}`,
    `Business type: ${entry.type}`,
    `Selected: ${entry.selectedProduct ? (entry.selectedPlan ? entry.selectedPlan + " / " + entry.selectedProduct : entry.selectedProduct) : "not selected"}`,
    entry.message ? `Note: ${entry.message}` : "",
    ``,
    `Approve or reject it in Admin console → Signups.`,
    `The ${signupExpiryLabel()} approval window is inside the console; once approved the owner can log in.`,
    ``,
    `Request id: ${entry.id}`,
    `Console: ${baseUrl.replace(/\/$/, "")}/admin`,
  ]
    .filter((line) => line !== "")
    .join("\n");
  return { subject, body, requestId: entry.id };
}

/* ------------------------------ Password reset ----------------------------- */

const RESET_PREFIX = "pwreset/";

export async function createPasswordReset(email) {
  const key = cleanEmail(email);
  if (!key) return null;
  const id = `pwr_${nowMs().toString(36)}${randomBytes(3).toString("hex")}`;
  const token = makeToken();
  const entry = {
    id,
    email: key,
    token,
    createdAt: new Date().toISOString(),
    expiresAt: nowMs() + RESET_TTL_MS,
    usedAt: "",
  };
  await dbSet(`${RESET_PREFIX}${token}`, entry);
  await dbSet(`${RESET_PREFIX}email/${key}`, token);
  const keys = await dbList(RESET_PREFIX);
  if (keys.length > RESET_MAX) {
    const stale = keys.slice(0, keys.length - RESET_MAX);
    for (const old of stale) await dbDel(old);
  }
  return { ...entry, expiresAt: entry.expiresAt };
}

export async function consumePasswordReset(token) {
  const entry = await dbGet(`${RESET_PREFIX}${String(token || "")}`);
  if (!entry) return { error: "That reset link is invalid.", status: 400 };
  if (entry.usedAt) return { error: "That reset link was already used.", status: 410 };
  if (Number(entry.expiresAt) < nowMs()) return { error: "That reset link has expired.", status: 410 };
  return { entry };
}

export async function markPasswordResetUsed(token) {
  const entry = await dbGet(`${RESET_PREFIX}${String(token || "")}`);
  if (!entry) return;
  await dbSet(`${RESET_PREFIX}${token}`, { ...entry, usedAt: new Date().toISOString() });
}

export function passwordResetMail(entry, baseUrl = "https://silveri-connect.netlify.app") {
  const link = `${baseUrl.replace(/\/$/, "")}/owner/reset?token=${encodeURIComponent(entry.token)}`;
  return {
    subject: `Reset your Silveri Connect password (valid ${resetExpiryLabel()})`,
    body: [
      `Use the link below to set a new password. It stays valid for ${resetExpiryLabel()} and works once.`,
      ``,
      link,
      ``,
      `If you did not ask for this, you can ignore this mail — your password stays the same.`,
    ].join("\n"),
    link,
  };
}

/* ----------------------------- Email confirmation ---------------------------- */

const CONFIRM_PREFIX = "signupconfirm/";
const CONFIRM_TTL_MS = 24 * 60 * 60 * 1000;
const CONFIRM_RESEND_MS = 60 * 1000;

const hashToken = (token) => createHash("sha256").update(String(token || "")).digest("hex");

/**
 * Send a one-time confirmation link. `send` returns `{ sent, error }`. Only a
 * mail that really left makes confirmation mandatory, so a broken mail provider
 * can never lock an owner out. Only the token's hash is stored.
 */
export async function sendSignupConfirmation(id, send, baseUrl = "https://silveri-connect.netlify.app") {
  const key = `signup/${id}`;
  const raw = await dbGet(key);
  if (!raw || raw.emailConfirmedAt) return { sent: false };
  if (nowMs() - (Number(raw.emailSentAt) || 0) < CONFIRM_RESEND_MS) {
    return { sent: false, error: "Please wait a minute before asking for another email." };
  }
  const token = makeToken();
  const link = `${baseUrl.replace(/\/$/, "")}/confirm-email?token=${encodeURIComponent(token)}`;
  const result = await send({
    to: cleanEmail(raw.email),
    subject: "Confirm your email for Silveri Connect",
    body: [
      `Hi ${cleanText(raw.ownerName, 80) || "there"},`,
      "",
      `Please confirm this email for ${cleanText(raw.businessName, 120)}. The link works once and expires in 24 hours.`,
      "",
      link,
      "",
      "After that, our team approves your account and you can sign in.",
      "If you did not sign up, ignore this email.",
    ].join("\n"),
  }).catch(() => ({ sent: false, error: "Mail delivery failed." }));
  if (!result?.sent) {
    await dbSet(key, { ...raw, emailError: result?.error || "Mail delivery failed." });
    return { sent: false, error: "We could not send the email right now." };
  }
  if (raw.emailTokenHash) await dbDel(`${CONFIRM_PREFIX}${raw.emailTokenHash}`);
  const emailTokenHash = hashToken(token);
  await dbSet(`${CONFIRM_PREFIX}${emailTokenHash}`, { id, expiresAt: nowMs() + CONFIRM_TTL_MS });
  await dbSet(key, { ...raw, emailRequired: true, emailTokenHash, emailSentAt: nowMs(), emailError: "" });
  return { sent: true };
}

export async function confirmSignupEmail(token) {
  const hash = hashToken(token);
  const record = token ? await dbGet(`${CONFIRM_PREFIX}${hash}`) : null;
  const raw = record ? await dbGet(`signup/${record.id}`) : null;
  if (!raw || raw.emailTokenHash !== hash) {
    throw Object.assign(new Error("This link is not valid or was already used."), { status: 400 });
  }
  await dbDel(`${CONFIRM_PREFIX}${hash}`);
  if (Number(record.expiresAt) < nowMs()) {
    throw Object.assign(new Error("This link has expired. Ask for a new email."), { status: 410 });
  }
  const next = { ...raw, emailConfirmedAt: new Date().toISOString(), emailTokenHash: "" };
  await dbSet(`signup/${record.id}`, next);
  return normalizeEntry(next);
}
