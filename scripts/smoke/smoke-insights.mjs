// Local-only: Phase J — dashboard insights, green ticks and owner/client scoping.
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

async function customerLogin(path, phone, businessId, name) {
  const otp = await call(path.otp, { method: "POST", body: { phone, businessId } });
  const verify = await call(path.verify, {
    method: "POST",
    body: { phone, code: otp.json?.devCode, businessId, name },
  });
  return { token: verify.json?.token, verify };
}

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const adminToken = admin.json?.token;
check("admin login for insights", Boolean(adminToken), JSON.stringify(admin.json).slice(0, 160));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Insights Cafe ${stamp}`,
    storeCode: `ins${stamp.slice(-6)}`,
    googleUrl: "https://maps.example.com/insights-cafe",
    type: "restaurant",
    modules: { review: true, menu: true, queue: true, rewards: true },
    plan: "1m",
  },
});
const store = created.json?.restaurant;
const ownerToken = store?.owner?.token;
const businessId = store?.id;
const slug = store?.slug;
check("insight business created", Boolean(businessId && ownerToken && slug), JSON.stringify(created.json).slice(0, 200));

const missing = await call("/api/owner/insights");
check("insights require an access token", missing.status === 401, JSON.stringify(missing.json));

const before = await call(`/api/owner/insights?token=${encodeURIComponent(ownerToken || "")}`);
check("insights endpoint returns real aggregation", before.status === 200 && typeof before.json?.today?.visits === "number", JSON.stringify(before.json));
check("every enabled product has a scan counter", JSON.stringify(Object.keys(before.json?.today?.scansByProduct || {}).sort()) === JSON.stringify(["menu", "queue", "review", "rewards"]), JSON.stringify(before.json?.today?.scansByProduct));
check("checklist starts with staff pending", before.json?.checklist?.find((item) => item.id === "staff")?.state === "pending", JSON.stringify(before.json?.checklist));
check("profile and products show green ticks", ["profile", "products", "links"].every((id) => before.json?.checklist?.find((item) => item.id === id)?.state === "complete"), JSON.stringify(before.json?.checklist));
check(
  "ux funnel starts empty for enabled products",
  before.json?.ux?.rangeDays === 7 &&
    before.json?.ux?.review?.scans === 0 &&
    before.json?.ux?.queue?.joined === 0 &&
    before.json?.ux?.menu?.opens === 0 &&
    before.json?.ux?.ease?.total === 0,
  JSON.stringify(before.json?.ux)
);

const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "all", pin: "4321", label: "Insights tablet" },
});
const pinLogin = await call("/api/client/pin-login", { method: "POST", body: { id: pin.json?.entry?.id, pin: "4321" } });
check("staff PIN login succeeds", pinLogin.status === 200 && Boolean(pinLogin.json?.token), JSON.stringify(pinLogin.json));
const clientInsights = await call("/api/owner/insights", { token: pinLogin.json?.token });
check("client PIN sees the same product set", clientInsights.status === 200 && JSON.stringify(clientInsights.json?.products) === JSON.stringify(before.json?.products), JSON.stringify(clientInsights.json?.products));

const queueUser = await customerLogin(
  { otp: "/api/customer/otp/request", verify: "/api/customer/otp/verify" },
  "9400000001",
  businessId,
  "Queue Guest"
);
check("queue guest signed in", Boolean(queueUser.token), JSON.stringify(queueUser.verify.json));
const joined = await call(`/api/public/queue/${encodeURIComponent(slug || "")}/join`, {
  method: "POST",
  token: queueUser.token,
  body: { name: "Queue Guest", phone: "9400000001" },
});
check("queue join accepted", joined.status === 201 && Boolean(joined.json?.entry?.token), JSON.stringify(joined.json));

const rewardUser = await customerLogin(
  { otp: "/api/public/reward/otp", verify: "/api/public/reward/verify" },
  "9400000002",
  businessId,
  "Reward Guest"
);
const qr = await call(`/api/owner/reward/qr?token=${encodeURIComponent(ownerToken || "")}`, {
  method: "POST",
  body: { campaignId: `insights-${stamp}`, maxClaims: 5 },
});
const claimed = await call("/api/public/reward/claim", {
  method: "POST",
  token: rewardUser.token,
  body: {
    businessId,
    qr: qr.json?.token,
    source: "qr",
    idempotencyKey: `insights-claim-${stamp}`,
    otpVerificationId: rewardUser.verify.json?.otpVerificationId,
  },
});
check("reward claim created for insights", claimed.status === 201 && claimed.json?.claim?.status === "pending_approval", JSON.stringify(claimed.json));
const approved = await call(`/api/owner/reward/${encodeURIComponent(claimed.json?.claim?.id || "")}/approve?token=${encodeURIComponent(ownerToken || "")}`, { method: "POST" });
check("reward approved for points count", approved.status === 200, JSON.stringify(approved.json));

const scan = await call("/api/events", {
  method: "POST",
  body: { slug, restaurantId: businessId, qrId: `insights_qr_${stamp}`, type: "scan", sessionId: `ins_${stamp}` },
});
check("scan event accepted", scan.status === 201, JSON.stringify(scan.json));

const after = await call(`/api/owner/insights?token=${encodeURIComponent(ownerToken || "")}`);
check("visits and waiting come from the queue", after.json?.today?.visits >= 1 && after.json?.today?.waiting >= 1, JSON.stringify(after.json?.today));
check("points issued comes from approved claims only", after.json?.today?.pointsIssued === 10, JSON.stringify(after.json?.today));
check("scans today reflects real events", after.json?.today?.scans >= 1, JSON.stringify(after.json?.today));
check("staff checklist turns green after PIN creation", after.json?.checklist?.find((item) => item.id === "staff")?.state === "complete", JSON.stringify(after.json?.checklist));
check("reward checklist is complete when no claim is stale", after.json?.checklist?.find((item) => item.id === "rewards")?.state === "complete", JSON.stringify(after.json?.checklist));
check("activity table has queue and reward rows", ["queue", "reward"].every((type) => after.json?.activity?.some((row) => row.type === type)), JSON.stringify(after.json?.activity));
check("activity table masks customers", !JSON.stringify(after.json?.activity).includes("9400000001") && !JSON.stringify(after.json?.activity).includes("9400000002"), JSON.stringify(after.json?.activity));
check("activity rows carry time and status", after.json?.activity?.every((row) => Boolean(row.at && row.status)), JSON.stringify(after.json?.activity));

const narrow = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "review", pin: "4322", label: "Review tablet" },
});
const narrowLogin = await call("/api/client/pin-login", { method: "POST", body: { id: narrow.json?.entry?.id, pin: "4322" } });
const narrowInsights = await call("/api/owner/insights", { token: narrowLogin.json?.token });
check("PIN scope narrows visible products only", narrowInsights.status === 200 && JSON.stringify(narrowInsights.json?.products) === JSON.stringify(["review"]), JSON.stringify(narrowInsights.json?.products));
check("narrowed insights drop queue and reward counters", narrowInsights.json?.today?.visits === 0 && narrowInsights.json?.today?.pointsIssued === 0, JSON.stringify(narrowInsights.json?.today));
check(
  "narrowed insights hide disabled ux funnels",
  narrowInsights.json?.ux?.queue === null &&
    narrowInsights.json?.ux?.menu === null &&
    narrowInsights.json?.ux?.review !== null,
  JSON.stringify(narrowInsights.json?.ux)
);

const uxEvent = (body) =>
  call("/api/events", {
    method: "POST",
    body: { slug, restaurantId: businessId, sessionId: `ux_${stamp}`, ...body },
  });
await uxEvent({ type: "rate", rating: 5 });
await uxEvent({ type: "push", rating: 5, review: "Great service", clicked: true });
await uxEvent({ type: "ease", rating: 5 });
await uxEvent({ type: "ease", rating: 1 });
await uxEvent({ type: "menu_view" });
await uxEvent({ type: "order" });
const served = await call(
  `/api/owner/queue/${encodeURIComponent(joined.json?.entry?.id || "")}/visited?token=${encodeURIComponent(ownerToken || "")}`,
  { method: "POST" }
);
check("queue guest marked visited for ux", served.status === 200, JSON.stringify(served.json).slice(0, 120));

const uxAfter = await call(`/api/owner/insights?token=${encodeURIComponent(ownerToken || "")}`);
check(
  "review funnel counts scan, rating and completion",
  uxAfter.json?.ux?.review?.scans >= 1 &&
    uxAfter.json?.ux?.review?.rated >= 1 &&
    uxAfter.json?.ux?.review?.completed >= 1 &&
    uxAfter.json?.ux?.review?.completePct === 100,
  JSON.stringify(uxAfter.json?.ux?.review)
);
check(
  "queue funnel counts joined and served",
  uxAfter.json?.ux?.queue?.joined >= 1 &&
    uxAfter.json?.ux?.queue?.served >= 1 &&
    uxAfter.json?.ux?.queue?.servedPct === 100,
  JSON.stringify(uxAfter.json?.ux?.queue)
);
check(
  "menu funnel counts opens and orders",
  uxAfter.json?.ux?.menu?.opens >= 1 &&
    uxAfter.json?.ux?.menu?.orders >= 1 &&
    uxAfter.json?.ux?.menu?.orderPct === 100,
  JSON.stringify(uxAfter.json?.ux?.menu)
);
check(
  "one-tap ease score counts both answers",
  uxAfter.json?.ux?.ease?.easy >= 1 &&
    uxAfter.json?.ux?.ease?.hard >= 1 &&
    uxAfter.json?.ux?.ease?.easyPct === 50,
  JSON.stringify(uxAfter.json?.ux?.ease)
);
const entriesAfterUx = await call(
  `/api/admin/entries?restaurantId=${encodeURIComponent(businessId || "")}`,
  { token: adminToken }
);
check(
  "telemetry-only events stay out of entry tables",
  entriesAfterUx.status === 200 &&
    !entriesAfterUx.json?.entries?.some((entry) => ["menu_view", "ease"].includes(entry.type)),
  JSON.stringify(entriesAfterUx.json?.entries?.map((entry) => entry.type))
);
const adminUsersAfterUx = await call(
  `/api/admin/users?restaurantId=${encodeURIComponent(businessId || "")}&limit=100`,
  { token: adminToken }
);
const uxVisitor = (adminUsersAfterUx.json?.users || []).find(
  (row) => row.ratings && ((row.ratings["5"] || 0) > 0 || (row.ratings["1"] || 0) > 0)
);
check(
  "telemetry taps never become visitor ratings",
  adminUsersAfterUx.status === 200 &&
    Boolean(uxVisitor) &&
    !(uxVisitor.ratings?.["1"]) &&
    (uxVisitor.ratings?.["5"] || 0) >= 1,
  JSON.stringify(uxVisitor?.ratings || adminUsersAfterUx.json).slice(0, 200)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
