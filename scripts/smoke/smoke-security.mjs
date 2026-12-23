// Local-only: Phase K — mutation entitlements, audit trail and index hygiene.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const ROOT = path.resolve(import.meta.dirname, "..", "..");
let pass = 0;
let fail = 0;

function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

async function call(pathname, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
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
const adminToken = admin.json?.token;
check("admin login for security checks", Boolean(adminToken), JSON.stringify(admin.json).slice(0, 160));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Security ${stamp}`,
    storeCode: `sec${stamp.slice(-6)}`,
    type: "restaurant",
    modules: { review: false, menu: false, queue: true, rewards: false },
    plan: "starter-queue",
  },
});
const store = created.json?.restaurant;
const ownerToken = store?.owner?.token;
const businessId = store?.id;
check("queue-only business created", Boolean(businessId && ownerToken), JSON.stringify(created.json).slice(0, 200));

const q = (value) => `?token=${encodeURIComponent(value || "")}`;
const menuWrite = await call(`/api/owner/menu${q(ownerToken)}`, { method: "PUT", body: { sections: [] } });
check("menu mutation needs the menu entitlement", menuWrite.status === 403, JSON.stringify(menuWrite.json));
const reviewWrite = await call(`/api/owner/review-texts${q(ownerToken)}`, { method: "PUT", body: {} });
check("review mutation needs the review entitlement", reviewWrite.status === 403, JSON.stringify(reviewWrite.json));
const orderWrite = await call(`/api/owner/orders/anything${q(ownerToken)}`, { method: "PATCH", body: {} });
check("order mutation needs the menu entitlement", orderWrite.status === 403, JSON.stringify(orderWrite.json));
const queueOpen = await call(`/api/owner/queue/open${q(ownerToken)}`, { method: "POST", body: { open: true } });
check("bought queue mutation still works", queueOpen.status === 200, JSON.stringify(queueOpen.json));
const anonymous = await call("/api/owner/queue/open", { method: "POST", body: { open: false } });
check("unauthenticated mutation is rejected", anonymous.status === 401, JSON.stringify(anonymous.json));

const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "queue", pin: "2468", label: "Security tablet" },
});
const pinId = pin.json?.entry?.id;
const rotate = await call(`/api/admin/pins/${pinId}/rotate`, { method: "PUT", token: adminToken, body: { pin: "1357" } });
check("PIN rotation works", rotate.status === 200, JSON.stringify(rotate.json));
const revoke = await call(`/api/admin/pins/${pinId}/revoke`, { method: "POST", token: adminToken });
check("PIN revocation works", revoke.status === 200, JSON.stringify(revoke.json));
const restore = await call(`/api/admin/pins/${pinId}/restore`, { method: "POST", token: adminToken });
check(
  "PIN restore works",
  restore.status === 200 && restore.json?.entry?.active === true,
  JSON.stringify(restore.json)
);

const customPatch = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}`, {
  method: "PATCH",
  token: adminToken,
  body: { features: ["queue"] },
});
check("custom plan patch accepted", customPatch.status === 200, JSON.stringify(customPatch.json).slice(0, 160));

const plans = await call("/api/admin/plans", { token: adminToken });
const original = plans.json?.plans;
check("plan catalogue readable by admin", Array.isArray(original) && original.length > 0);
if (Array.isArray(original) && original.length > 0) {
  // Stored plans can carry null features/limits/custom; the write schema only
  // accepts arrays/objects, so omit nulls before sending the catalogue back.
  const clean = (item) => ({
    ...item,
    features: Array.isArray(item.features) ? item.features : undefined,
    limits: item.limits && typeof item.limits === "object" ? item.limits : undefined,
    custom: item.custom && typeof item.custom === "object" ? item.custom : undefined,
  });
  const changed = original.map((item, index) =>
    index === 0
      ? { ...clean(item), custom: { ...(item.custom || {}), auditMarker: stamp } }
      : clean(item)
  );
  const saved = await call("/api/admin/plans", { method: "PUT", token: adminToken, body: { plans: changed } });
  check("custom plan change accepted", saved.status === 200, JSON.stringify(saved.json).slice(0, 160));
  await call("/api/admin/plans", { method: "PUT", token: adminToken, body: { plans: original.map(clean) } });
}

const activity = await call("/api/admin/activity?limit=100", { token: adminToken });
const types = new Set((activity.json?.activity || []).map((row) => row.type));
check("PIN rotation is audited", types.has("pin_rotated"));
check("PIN revocation is audited", types.has("pin_revoked"));
check("PIN restore is audited", types.has("pin_restored"));
check("custom plan change is audited", types.has("custom_plan_changed"));
check("plan catalogue change is audited", types.has("plans_updated"));

const appSource = fs.readFileSync(path.join(ROOT, "src", "App.tsx"), "utf8");
check("internal routes are noindex", appSource.includes("INTERNAL_ROUTE_NAMES") && appSource.includes("noindex, nofollow"));
const serverSource = fs.readFileSync(path.join(ROOT, "server", "app.js"), "utf8");
check("demo OTP stores a hash, not a code", /demoOtps\.set\([\s\S]{0,220}otpCodeHash/.test(serverSource));
check("no cookie sessions are used", !/res\.cookie\(|cookieParser|req\.cookies/.test(serverSource));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
