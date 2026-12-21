// Local-only: Phase M/10 — an admin custom-plan edit propagates to dashboard
// tabs, PIN login scopes and customer feature visibility, and is audited.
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

const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } })).json?.token;
check("admin login for custom plan", Boolean(adminToken));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Custom Plan ${stamp}`,
    storeCode: `cpl${stamp.slice(-6)}`,
    type: "restaurant",
    googleUrl: "https://maps.example.com/custom-plan",
    modules: { review: true, menu: false, queue: false, rewards: false },
    plan: "starter-review",
  },
});
const store = created.json?.restaurant;
const businessId = store?.id;
const ownerToken = store?.owner?.token;
check("starter business created with one product", Boolean(businessId && ownerToken), JSON.stringify(created.json).slice(0, 200));

const before = await call(`/api/owner/entitlements?token=${encodeURIComponent(ownerToken || "")}`);
check("initial dashboard shows only review", JSON.stringify(before.json?.products) === JSON.stringify(["review"]), JSON.stringify(before.json?.products));

const patched = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}`, {
  method: "PATCH",
  token: adminToken,
  body: {
    features: ["review", "queue", "rewards"],
    modules: { review: true, menu: false, queue: true, rewards: true },
  },
});
check("admin custom-plan edit saved", patched.status === 200, JSON.stringify(patched.json).slice(0, 200));

const after = await call(`/api/owner/entitlements?token=${encodeURIComponent(ownerToken || "")}`);
check(
  "dashboard tabs gain the new products",
  JSON.stringify(after.json?.products) === JSON.stringify(["review", "queue", "rewards"]),
  JSON.stringify(after.json?.products)
);
check("unbought menu stays hidden", after.json?.can?.menu === undefined, JSON.stringify(after.json?.can));

const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "all", pin: "3691" },
});
const login = await call("/api/client/pin-login", { method: "POST", body: { id: pin.json?.entry?.id, pin: "3691" } });
check(
  "login scope reflects the custom plan",
  JSON.stringify(login.json?.scopeProducts) === JSON.stringify(["review", "queue", "rewards"]),
  JSON.stringify(login.json?.scopeProducts)
);

const phone = `9600${String(Date.now()).slice(-6)}`;
const otp = await call("/api/customer/otp/request", { method: "POST", body: { phone, businessId } });
const verify = await call("/api/customer/otp/verify", {
  method: "POST",
  body: { phone, businessId, code: otp.json?.devCode, name: "Plan Guest" },
});
const access = await call(`/api/customer/access?businessId=${encodeURIComponent(businessId)}`, { token: verify.json?.token });
check(
  "customer feature pages match the custom plan",
  JSON.stringify(access.json?.products) === JSON.stringify(["review", "queue", "rewards"]),
  JSON.stringify(access.json?.products)
);
check("customer scope maps menu off and reward on", access.json?.scope?.menu === false && access.json?.scope?.rewards === true, JSON.stringify(access.json?.scope));

const activity = await call("/api/admin/activity?limit=50", { token: adminToken });
const row = (activity.json?.activity || []).find((item) => item.type === "custom_plan_changed" && item.businessId === businessId);
check("custom-plan edit is audited", Boolean(row), JSON.stringify(row || null));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
