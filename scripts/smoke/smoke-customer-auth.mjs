// Local-only: one verified mobile session unlocks only the bought user features.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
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

const admin = await call("/api/admin/login", { method: "POST", body: { password: ADMIN_PASSWORD } });
const adminToken = admin.json?.token;
check("admin login for customer setup", admin.status === 200 && Boolean(adminToken), JSON.stringify(admin.json));

const stamp = Date.now().toString(36);
const business = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Customer Access ${stamp}`,
    brandName: `Access ${stamp}`,
    googleUrl: "https://maps.example.com/access",
    storeCode: `user${stamp.slice(-6)}`,
    type: "restaurant",
    ownerEmail: `user-owner-${stamp}@example.com`,
    ownerPassword: "secret123",
    modules: { review: true, menu: false, queue: true, rewards: false },
    plan: "1m",
  },
});
const businessId = business.json?.restaurant?.id || business.json?.id;
check("business created for customer auth", Boolean(businessId), JSON.stringify(business.json));

const phone = `+91 9${String(Date.now()).slice(-9)}`;
const otp = await call("/api/customer/otp/request", {
  method: "POST",
  body: { phone, businessId, name: "Test Customer" },
});
check(
  "customer OTP requested in dev mode",
  otp.status === 200 && /^\d{6}$/.test(otp.json?.devCode || ""),
  JSON.stringify(otp.json)
);
const code = otp.json?.devCode;

const duplicate = await call("/api/customer/otp/request", {
  method: "POST",
  body: { phone, businessId },
});
check("OTP resend has a cooldown", duplicate.status === 429, JSON.stringify(duplicate.json));

const wrong = await call("/api/customer/otp/verify", {
  method: "POST",
  body: { phone, code: code === "000000" ? "111111" : "000000", businessId },
});
check("wrong OTP is rejected", wrong.status === 401, JSON.stringify(wrong.json));

const login = await call("/api/customer/otp/verify", {
  method: "POST",
  body: { phone, code, name: "Test Customer", businessId },
});
check(
  "customer session issued",
  login.status === 200 && Boolean(login.json?.token) && login.json?.customerId?.startsWith("cust_"),
  JSON.stringify(login.json)
);
const customerToken = login.json?.token;
check("mobile is masked in the response", /••••\d{4}/.test(login.json?.mobileMasked || ""), JSON.stringify(login.json?.mobileMasked));

const session = await call("/api/customer/session", { token: customerToken });
check("session can be reused without another OTP", session.status === 200 && session.json?.customerId === login.json?.customerId, JSON.stringify(session.json));
const noSession = await call("/api/customer/session");
check("protected endpoints require a session", noSession.status === 401, JSON.stringify(noSession.json));

const access = await call(`/api/customer/access?businessId=${businessId}`, { token: customerToken });
check(
  "customer features follow the bought modules",
  access.status === 200 &&
    JSON.stringify(access.json?.scope) === JSON.stringify({ review: true, menu: false, queue: true, rewards: false }),
  JSON.stringify(access.json)
);
check(
  "disabled menu is absent from the product list",
  Array.isArray(access.json?.products) && !access.json.products.includes("menu"),
  JSON.stringify(access.json?.products)
);

const slug = business.json?.restaurant?.slug || business.json?.slug;
const queuePhone = `+91 8${String(Date.now()).slice(-9)}`;
const queueOtp = await call(`/api/public/queue/${encodeURIComponent(slug)}/otp`, {
  method: "POST",
  body: { phone: queuePhone },
});
const queueJoin = await call(`/api/public/queue/${encodeURIComponent(slug)}/join`, {
  method: "POST",
  body: { phone: queuePhone, name: "Queue Guest", code: queueOtp.json?.devCode },
});
check(
  "queue OTP also signs the customer in once",
  queueJoin.status === 201 && Boolean(queueJoin.json?.customerToken) && Boolean(queueJoin.json?.customerId),
  JSON.stringify(queueJoin.json)
);
const reused = await call("/api/customer/session", { token: queueJoin.json?.customerToken });
check("queue sign-in works across features", reused.status === 200, JSON.stringify(reused.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
