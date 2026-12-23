// Local-only: staff PIN login issues a scoped client session and cannot escalate.
import { DatabaseSync } from "node:sqlite";

const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
let pass = 0;
let fail = 0;

function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` - ${extra}` : ""}`);
  }
}

async function call(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const token = admin.json?.token;
check("admin login", admin.status === 200 && Boolean(token), String(admin.status));

const stamp = Date.now().toString(36);
const business = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: `PIN Cafe ${stamp}`,
    brandName: `PIN ${stamp}`,
    googleUrl: "https://maps.example.com/pin-cafe",
    storeCode: `pin${stamp.slice(-6)}`,
    type: "restaurant",
    ownerEmail: `pin-owner-${stamp}@example.com`,
    ownerPassword: "secret123",
    modules: { review: true, menu: false, queue: true, rewards: false },
    plan: "1m",
  },
});
const businessId = business.json?.restaurant?.id || business.json?.id;
check("business created for PIN", Boolean(businessId), JSON.stringify(business.json));

const created = await call("/api/admin/pins", {
  method: "POST",
  token,
  body: { businessId, scope: "all", pin: "1234", label: "Counter tablet" },
});
check("PIN created", created.status === 201 && /^\d{4}$/.test(created.json?.pin || ""), JSON.stringify(created.json));
const pinId = created.json?.entry?.id;
check("PIN hash never returned", !JSON.stringify(created.json).includes("pinHash"), JSON.stringify(created.json));

const login = await call("/api/client/pin-login", {
  method: "POST",
  body: { id: pinId, pin: "1234" },
});
check("PIN login works", login.status === 200 && Boolean(login.json?.token), JSON.stringify(login.json));
check(
  "PIN scope is clipped to bought modules",
  JSON.stringify(login.json?.scopeProducts) === JSON.stringify(["review", "queue"]),
  JSON.stringify(login.json?.scopeProducts)
);

const queuePin = await call("/api/admin/pins", {
  method: "POST",
  token,
  body: { businessId, scope: "queue", pin: "1111", label: "Queue only" },
});
const queueLogin = await call("/api/client/pin-login", {
  method: "POST",
  body: { id: queuePin.json?.entry?.id, pin: "1111" },
});
const queueToken = queueLogin.json?.token;
check("queue PIN login works", queueLogin.status === 200 && Boolean(queueToken), JSON.stringify(queueLogin.json));
check(
  "queue PIN scope is exactly queue",
  JSON.stringify(queueLogin.json?.scopeProducts) === JSON.stringify(["queue"]),
  JSON.stringify(queueLogin.json?.scopeProducts)
);
const reviewBlocked = await call("/api/owner/review-texts", { token: queueToken });
check("queue PIN cannot call review APIs", reviewBlocked.status === 403, JSON.stringify(reviewBlocked.json));
const menuBlocked = await call("/api/owner/menu", { token: queueToken });
check("queue PIN cannot call menu APIs", menuBlocked.status === 403, JSON.stringify(menuBlocked.json));
const queueAllowed = await call("/api/owner/queue", { token: queueToken });
check("queue PIN can call queue APIs", queueAllowed.status === 200, JSON.stringify(queueAllowed.json));
const queueDash = await call("/api/owner", { token: queueToken });
check(
  "queue PIN dashboard hides review feedback",
  queueDash.status === 200 && Array.isArray(queueDash.json?.restaurant?.feedback) && queueDash.json.restaurant.feedback.length === 0,
  JSON.stringify(queueDash.json?.restaurant?.feedback)
);
const switchBlocked = await call("/api/owner/switch", {
  method: "POST",
  token: queueToken,
  body: { biz: businessId },
});
check("queue PIN cannot switch business", switchBlocked.status === 403, JSON.stringify(switchBlocked.json));
const crossBiz = await call(`/api/owner?biz=${businessId}-other`, { token: queueToken });
check("queue PIN cannot change business via query", crossBiz.status === 401, JSON.stringify(crossBiz.json));

for (let i = 0; i < 5; i += 1) {
  await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "9999" } });
}
const locked = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "1234" } });
check("PIN locks after 5 failures", locked.status === 429, JSON.stringify(locked.json));

const rotated = await call(`/api/admin/pins/${pinId}/rotate`, {
  method: "PUT",
  token,
  body: { pin: "5678" },
});
check("PIN rotates and unlocks", rotated.status === 200 && rotated.json?.pin === "5678", JSON.stringify(rotated.json));
const afterRotate = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "5678" } });
check("rotated PIN works", afterRotate.status === 200, JSON.stringify(afterRotate.json));
const sessionToken = afterRotate.json?.token;
const beforeRevoke = await call("/api/owner", { token: sessionToken });
check("PIN session opens the owner console before revoke", beforeRevoke.status === 200, JSON.stringify(beforeRevoke.json).slice(0, 160));

const revoked = await call(`/api/admin/pins/${pinId}/revoke`, { method: "POST", token });
check("PIN revoked", revoked.status === 200 && revoked.json?.entry?.active === false, JSON.stringify(revoked.json));
const afterRevoke = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "5678" } });
check("revoked PIN rejected", afterRevoke.status === 401, JSON.stringify(afterRevoke.json));
const oldSessionAfterRevoke = await call("/api/owner", { token: sessionToken });
check(
  "existing PIN session is rejected immediately after revoke",
  oldSessionAfterRevoke.status === 401 && /revoked/i.test(oldSessionAfterRevoke.json?.error || ""),
  JSON.stringify(oldSessionAfterRevoke.json)
);
const oldReviewAfterRevoke = await call("/api/owner/review-texts", { token: sessionToken });
check("revoked session cannot call module APIs", oldReviewAfterRevoke.status === 401, JSON.stringify(oldReviewAfterRevoke.json));

const anonRestore = await call(`/api/admin/pins/${pinId}/restore`, { method: "POST" });
check("restore requires an admin session", anonRestore.status === 401, JSON.stringify(anonRestore.json));
const restored = await call(`/api/admin/pins/${pinId}/restore`, { method: "POST", token });
check(
  "revoked PIN can be restored (cancel revoke)",
  restored.status === 200 && restored.json?.entry?.active === true,
  JSON.stringify(restored.json)
);
const oldSessionAfterRestore = await call("/api/owner", { token: sessionToken });
check("pre-revoke session stays invalid after restore", oldSessionAfterRestore.status === 401, JSON.stringify(oldSessionAfterRestore.json));
const afterRestoreLogin = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "5678" } });
check("restored PIN can sign in again", afterRestoreLogin.status === 200 && Boolean(afterRestoreLogin.json?.token), JSON.stringify(afterRestoreLogin.json));
const restoredSession = await call("/api/owner", { token: afterRestoreLogin.json?.token });
check("new session after restore opens the owner console", restoredSession.status === 200, JSON.stringify(restoredSession.json).slice(0, 160));

const noExpiry = await call("/api/admin/pins", {
  method: "POST",
  token,
  body: { businessId, scope: "menu", pin: "2468", expiryDays: null },
});
check(
  "null expiry means no expiry",
  noExpiry.status === 201 && noExpiry.json?.entry?.expiresAt === null && noExpiry.json?.entry?.active === true,
  JSON.stringify(noExpiry.json)
);

const expiring = await call("/api/admin/pins", {
  method: "POST",
  token,
  body: { businessId, scope: "queue", pin: "1357", label: "Expiry test" },
});
const expiringId = expiring.json?.entry?.id;
// Force expiry in the throwaway DB: the API only accepts positive future days.
const db = new DatabaseSync(process.env.LOCAL_DB_FILE);
const key = `pin/${expiringId}`;
const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(key);
const stored = JSON.parse(row.value);
stored.expiresAt = Date.now() - 1000;
db.prepare("UPDATE kv SET value = ? WHERE key = ?").run(JSON.stringify(stored), key);
db.close();
const expired = await call("/api/client/pin-login", { method: "POST", body: { id: expiringId, pin: "1357" } });
check("expired PIN rejected", expired.status === 401 && /expired/i.test(expired.json?.error || ""), JSON.stringify(expired.json));

const rateId = (await call("/api/admin/pins", {
  method: "POST",
  token,
  body: { businessId, scope: "review", pin: "8642", label: "Rate limit test" },
})).json?.entry?.id;
let rateResult = null;
for (let i = 0; i < 21; i += 1) {
  rateResult = await call("/api/client/pin-login", { method: "POST", body: { id: rateId, pin: "0000" } });
}
check(
  "PIN attempts are rate limited per code id",
  rateResult?.status === 429 && /Too many attempts/.test(rateResult.json?.error || ""),
  JSON.stringify(rateResult?.json)
);

const seeded = await call("/api/admin/seed-credentials", {
  method: "POST",
  token,
  body: { businessId },
});
check(
  "admin-only seed credentials generated",
  seeded.status === 201 && /@example\.test$/.test(seeded.json?.email || "") && (seeded.json?.password || "").length >= 12,
  JSON.stringify(seeded.json)
);
const seededLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: seeded.json?.email, password: seeded.json?.password },
});
check(
  "seed credentials sign in as owner",
  seededLogin.status === 200 && seededLogin.json?.role === "owner",
  JSON.stringify(seededLogin.json)
);
const unauthenticatedSeed = await call("/api/admin/seed-credentials", {
  method: "POST",
  body: { businessId },
});
check("seed credentials require admin", unauthenticatedSeed.status === 401, JSON.stringify(unauthenticatedSeed.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
