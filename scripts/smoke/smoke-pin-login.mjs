// Local-only: Phase M/4 — four-digit staff login: success, failure, lock,
// expiry config, rotation and scope. Complements smoke-pins.mjs.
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
check("admin login for PIN suite", Boolean(adminToken));
const stamp = Date.now().toString(36);
const store = (
  await call("/api/admin/restaurants", {
    method: "POST",
    token: adminToken,
    body: {
      name: `PIN Login ${stamp}`,
      storeCode: `pin${stamp.slice(-6)}`,
      type: "restaurant",
      googleUrl: "https://maps.example.com/pin-login",
      modules: { review: true, menu: true, queue: true, rewards: false },
      plan: "1m",
    },
  })
).json?.restaurant;
const businessId = store?.id;
check("PIN business created", Boolean(businessId));

const created = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "all", pin: "8080", label: "Front desk", expiryDays: 30 },
});
const pinId = created.json?.entry?.id;
check("PIN is four digits and hashed", /^\d{4}$/.test(created.json?.pin || "") && !JSON.stringify(created.json).includes("pinHash"), JSON.stringify(created.json));
check("expiry is stored", Boolean(created.json?.entry?.expiresAt), JSON.stringify(created.json?.entry));

const short = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "queue", pin: "12" },
});
check("non-four-digit PIN rejected", short.status === 400, JSON.stringify(short.json));

const login = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "8080" } });
check("correct PIN signs in", login.status === 200 && Boolean(login.json?.token), JSON.stringify(login.json));
check(
  "scope is clipped to bought products",
  JSON.stringify(login.json?.scopeProducts) === JSON.stringify(["review", "menu", "queue"]),
  JSON.stringify(login.json?.scopeProducts)
);

const wrong = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "9090" } });
check("wrong PIN rejected", wrong.status === 401, JSON.stringify(wrong.json));
for (let i = 0; i < 4; i += 1) {
  await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "9090" } });
}
const locked = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "8080" } });
check("PIN locks after five failures", locked.status === 429, JSON.stringify(locked.json));

const rotated = await call(`/api/admin/pins/${pinId}/rotate`, {
  method: "PUT",
  token: adminToken,
  body: { pin: "7070", expiryDays: null },
});
check("rotation resets the lock", rotated.status === 200 && !rotated.json?.entry?.expiresAt, JSON.stringify(rotated.json));
const afterRotate = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "7070" } });
check("rotated PIN works", afterRotate.status === 200, JSON.stringify(afterRotate.json));

const queuePin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "queue", pin: "6060" },
});
const queueLogin = await call("/api/client/pin-login", { method: "POST", body: { id: queuePin.json?.entry?.id, pin: "6060" } });
const queueToken = queueLogin.json?.token;
check("queue-only PIN signs in", Boolean(queueToken), JSON.stringify(queueLogin.json));
const queueAllowed = await call("/api/owner/queue", { token: queueToken });
check("queue scope allows queue console", queueAllowed.status === 200, JSON.stringify(queueAllowed.json).slice(0, 120));
const reviewBlocked = await call("/api/owner/review-texts", { token: queueToken });
check("queue scope blocks review console", reviewBlocked.status === 403, JSON.stringify(reviewBlocked.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
