// 13-Dec foundation: scan log, gating, admin summary/activity/leads, expiry,
// feature flags and owner change-password. Runs against the throwaway smoke API.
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

async function call(path, { method = "GET", token, ownerToken, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(ownerToken ? { Authorization: `Bearer ${ownerToken}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

const admin = await call("/api/auth/login", {
  method: "POST",
  body: { password: PASSWORD },
});
const token = admin.json?.token;
check("admin login", Boolean(token));

const unique = Date.now().toString(36);
const ownerEmail = `dec13-${unique}@example.com`;
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: `Dec13 Cafe ${unique}`,
    brandName: `Dec13 ${unique}`,
    googleUrl: "https://maps.example.com/dec13",
    storeCode: `dec13${unique.slice(-6)}`,
    ownerEmail,
    ownerPassword: "secret123",
    modules: { review: true, menu: true, queue: true },
    plan: "1m",
  },
});
check("business created", created.status === 201, JSON.stringify(created.json));
const biz = created.json?.restaurant;
const bizId = biz?.id;
const slug = biz?.slug;
check("features persisted from plan", Array.isArray(biz?.features) && biz.features.includes("review"), JSON.stringify(biz?.features));

/* --------------------------- Scan + aggregation ---------------------------- */

const scan = await call("/api/events", {
  method: "POST",
  body: {
    slug,
    restaurantId: bizId,
    qrId: "qr_dec13",
    type: "scan",
    sessionId: "sess_dec13",
    deviceId: "dev_dec13",
    userAgent: "SmokeAgent/1.0",
  },
});
check("scan accepted", scan.status === 201, JSON.stringify(scan.json));

const summary = await call("/api/admin/summary", { token });
check("admin summary counts scans", (summary.json?.scans?.total || 0) >= 1, JSON.stringify(summary.json?.scans));
check("admin summary counts businesses", (summary.json?.businesses || 0) >= 1);
check("admin summary exposes plan ratings", typeof summary.json?.ratings === "object");

const adminScans = await call("/api/admin/scans", { token, ownerToken: "" });
check("admin scans returns product", adminScans.json?.scans?.some((row) => row.product === "review"));
check("admin scans keeps raw fields", adminScans.json?.scans?.some((row) => row.adminOnly?.deviceId === "dev_dec13"));

const ownerLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: ownerEmail, password: "secret123" },
});
const ownerToken = ownerLogin.json?.token;
check("owner login", Boolean(ownerToken));

const walkIn = await call("/api/owner/queue/add", {
  method: "POST",
  ownerToken,
  body: { name: "Smoke Guest", phone: "9876543210" },
});
check("walk-in queued", walkIn.status === 201, JSON.stringify(walkIn.json));
const guestDay = String(walkIn.json?.entry?.day || "");
const adminQueue = await call(`/api/admin/queue?from=${guestDay}&to=${guestDay}&page=1&pageSize=20`, { token });
check(
  "admin queue lists guests",
  adminQueue.json?.rows?.some((row) => row.businessId === bizId && row.name === "Smoke Guest"),
  JSON.stringify(adminQueue.json?.rows?.slice(0, 2))
);
check("admin queue paginates", adminQueue.json?.page === 1 && adminQueue.json?.pageSize === 20);
check("admin queue counts statuses", typeof adminQueue.json?.stats?.waiting === "number");
const guestQueueNoAuth = await call("/api/admin/queue");
check("admin queue requires admin", guestQueueNoAuth.status === 401, String(guestQueueNoAuth.status));

const ownerScans = await call("/api/owner/scans", { ownerToken });
check("owner scans works", Array.isArray(ownerScans.json?.scans));
check(
  "owner scans strips device/browser/session",
  ownerScans.json?.scans?.every((row) => !("deviceId" in row) && !("userAgent" in row) && !("sessionId" in row))
);

/* -------------------------- Disabled public gate --------------------------- */

const disabledPatch = await call(`/api/admin/restaurants/${bizId}`, {
  method: "PATCH",
  token,
  body: { status: "disabled" },
});
check("business can be disabled", disabledPatch.status === 200, JSON.stringify(disabledPatch.json));
for (const endpoint of [`/api/public/restaurant/${slug}`, `/api/public/menu/${slug}`, `/api/public/queue/${slug}`]) {
  // eslint-disable-next-line no-await-in-loop
  const gated = await call(endpoint);
  check(`${endpoint} is gated`, gated.status === 403 && gated.json?.unavailable === true, String(gated.status));
}
const blockedOwner = await call("/api/owner/scans", { ownerToken });
check("disabled owner console blocked", blockedOwner.status === 403, String(blockedOwner.status));

await call(`/api/admin/restaurants/${bizId}`, {
  method: "PATCH",
  token,
  body: { status: "active" },
});

/* ------------------------------- Leads + log ------------------------------- */

const badLead = await call("/api/lead", { method: "POST", body: { name: "x" } });
check("invalid lead rejected", badLead.status === 400);
const lead = await call("/api/lead", {
  method: "POST",
  body: {
    name: "Dec13 Lead",
    email: `lead-${unique}@example.com`,
    business: "Smoke Retail",
    city: "Pune",
    products: ["review", "menu"],
    why: "Need all four products",
  },
});
check("lead accepted", lead.status === 201, JSON.stringify(lead.json));
const leads = await call("/api/admin/leads", { token });
check("lead persisted with status new", leads.json?.leads?.some((row) => row.id === lead.json?.id && row.status === "new"));
const storedLead = leads.json?.leads?.find((row) => row.id === lead.json?.id);
check("lead need is stored for the Need column", storedLead?.message === "Need all four products", storedLead?.message);
const leadUpdate = await call(`/api/admin/leads/${lead.json?.id}`, {
  method: "PATCH",
  token,
  body: { status: "contacted", note: "Called" },
});
check("lead status update", leadUpdate.json?.lead?.status === "contacted");
const activity = await call("/api/admin/activity", { token });
check("activity records lead creation", activity.json?.activity?.some((row) => row.type === "lead_created"));
check("activity records business add", activity.json?.activity?.some((row) => row.type === "business_added"));
check("activity records signup submission", activity.json?.activity?.some((row) => row.type === "signup_submitted"));

/* --------------------------- Change password ------------------------------- */

const wrongCurrent = await call("/api/owner/change-password", {
  method: "POST",
  ownerToken,
  body: { currentPassword: "wrong", newPassword: "newsecret123" },
});
check("wrong current password rejected", wrongCurrent.status === 400);
const changed = await call("/api/owner/change-password", {
  method: "POST",
  ownerToken,
  body: { currentPassword: "secret123", newPassword: "newsecret123" },
});
check("password changed", changed.status === 200, JSON.stringify(changed.json));
const oldLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: ownerEmail, password: "secret123" },
});
check("old password stopped working", oldLogin.status === 401);
const newLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: ownerEmail, password: "newsecret123" },
});
check("new password works", newLogin.status === 200);

/* -------------------------------- Expiry job ------------------------------- */

const dry = await call("/api/admin/expire-subscriptions", {
  method: "POST",
  token,
  body: { dryRun: true },
});
check("expiry dry-run is safe", dry.status === 200 && dry.json?.dryRun === true);
check("expiry reports counts", typeof dry.json?.checked === "number");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
