// Local-only: Phase H guest page data sources and entitlement visibility.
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

async function login(phone, businessId) {
  const otp = await call("/api/customer/otp/request", { method: "POST", body: { phone, businessId } });
  const verify = await call("/api/customer/otp/verify", {
    method: "POST",
    body: { phone, code: otp.json?.devCode, businessId },
  });
  return verify.json?.token;
}

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const adminToken = admin.json?.token;
check("admin login for user pages", Boolean(adminToken));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `User Pages ${stamp}`,
    storeCode: `usr${stamp.slice(-6)}`,
    type: "restaurant",
    modules: { review: false, menu: false, queue: true, rewards: true },
    plan: "1m",
  },
});
const store = created.json?.restaurant;
check("guest page business created", Boolean(store?.id && store?.slug), JSON.stringify(created.json).slice(0, 180));

const logoUpload = await call(`/api/admin/restaurants/${encodeURIComponent(store?.id || "")}/logo`, {
  method: "POST",
  token: adminToken,
  body: { dataUrl: `data:image/png;base64,${Buffer.alloc(1200, 5).toString("base64")}` },
});
const logoUrl = logoUpload.json?.url;
const logoSave = await call(`/api/admin/restaurants/${encodeURIComponent(store?.id || "")}`, {
  method: "PATCH",
  token: adminToken,
  body: { logo: logoUrl },
});
check(
  "business logo saved for customer views",
  logoUpload.status === 201 &&
    /^\/api\/media2\/img_/.test(logoUrl || "") &&
    logoSave.status === 200 &&
    logoSave.json?.restaurant?.logo === logoUrl,
  JSON.stringify({ upload: logoUpload.status, saved: logoSave.status })
);

const customerToken = await login("9300000001", store?.id);
check("customer signs in once", Boolean(customerToken));

const access = await call(`/api/customer/access?businessId=${encodeURIComponent(store?.id || "")}`, { token: customerToken });
check("customer home returns branding and links", access.status === 200 && Boolean(access.json?.businessName && access.json?.slug), JSON.stringify(access.json));
check("customer home carries the business logo", access.json?.logo === logoUrl, JSON.stringify({ expected: logoUrl, got: access.json?.logo }));
check("customer home scope has only bought products", JSON.stringify(access.json?.products) === JSON.stringify(["queue", "rewards"]), JSON.stringify(access.json?.products));
check("customer home maps review off and rewards on", access.json?.scope?.review === false && access.json?.scope?.rewards === true, JSON.stringify(access.json?.scope));

const joined = await call(`/api/public/queue/${encodeURIComponent(store?.slug || "")}/join`, {
  method: "POST",
  token: customerToken,
  body: { name: "Page Guest", phone: "9300000001" },
});
check("queue join issues a token for status page", joined.status === 201 && Boolean(joined.json?.entry?.token), JSON.stringify(joined.json));

const status = await call(`/api/public/queue/${encodeURIComponent(store?.slug || "")}`, { token: customerToken });
check("queue status snapshot exposes position fields", status.status === 200 && typeof status.json?.waiting === "number" && typeof status.json?.ahead === "number", JSON.stringify(status.json));
check("queue snapshot carries the business logo", status.json?.restaurant?.logo === logoUrl, JSON.stringify({ expected: logoUrl, got: status.json?.restaurant?.logo }));

const history = await call("/api/customer/history", { token: customerToken });
const ownVisit = history.json?.visits?.find((visit) => visit.entryId === joined.json?.entry?.id);
check("visit history lists only this customer's token", history.status === 200 && Boolean(ownVisit) && ownVisit.token === joined.json?.entry?.token, JSON.stringify(history.json));
check("visit history carries the business logo", ownVisit?.logo === logoUrl, JSON.stringify({ expected: logoUrl, got: ownVisit?.logo }));
check("history never leaks the phone", !JSON.stringify(history.json).includes("9300000001"), JSON.stringify(history.json));

const rewardInfo = await call(`/api/public/reward/${encodeURIComponent(store?.slug || "")}`);
check("reward page is enabled for this customer", rewardInfo.status === 200 && rewardInfo.json?.enabled === true, JSON.stringify(rewardInfo.json));

const noAccess = await call(`/api/customer/access?businessId=${encodeURIComponent(store?.id || "")}`);
check("customer home requires a session", noAccess.status === 401, JSON.stringify(noAccess.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
