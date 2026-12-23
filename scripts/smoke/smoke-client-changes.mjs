// Client changes of 23 Dec 2026, checked through the real API: assistant
// access, admin rewards, users, plans, menu, queue and customer pages.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`);
}
async function call(url, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const post = (url, body, token) => call(url, { method: "POST", body, token });
const stamp = Date.now().toString(36);
const admin = (await post("/api/admin/login", { password: PASSWORD })).json?.token;

async function makeStore(suffix, extra = {}) {
  const email = `cc-${suffix}-${stamp}@example.test`;
  const created = await post(
    "/api/admin/restaurants",
    {
      name: `CC ${suffix} ${stamp}`,
      storeCode: `cc${suffix}${stamp.slice(-6)}`,
      type: "restaurant",
      googleUrl: "https://maps.example.com/cc",
      ownerEmail: email,
      ownerPassword: "secret123",
      modules: { review: true, menu: true, queue: true, rewards: true },
      plan: "growth-all",
      ...extra,
    },
    admin
  );
  const login = await post("/api/owner/login", { email, password: "secret123" });
  return { ...created.json?.restaurant, email, owner: login.json?.token };
}
const A = await makeStore("a");
const B = await makeStore("b");
check("two stores ready", Boolean(admin && A.id && A.owner && B.id && B.owner));

/* ------------------------------ Assistant access ----------------------------- */
const pin = (await post("/api/admin/pins", { businessId: A.id, scope: "all", label: "Manager", expiryDays: 7 }, admin)).json;
const before = pin.entry.expiresAt;
const session = (await post("/api/client/pin-login", { id: pin.entry.id, pin: pin.pin })).json?.token;
const extended = await post(`/api/admin/pins/${pin.entry.id}/extend`, { days: 30 }, admin);
check("extend adds days to the current end date", extended.json?.entry?.expiresAt === before + 30 * 86400000, extended.json);
check("same code still signs in after extending", (await post("/api/client/pin-login", { id: pin.entry.id, pin: pin.pin })).status === 200);
check("open assistant session survives extending", (await call("/api/owner", { token: session })).status === 200);
check("extend accepts no expiry", (await post(`/api/admin/pins/${pin.entry.id}/extend`, { days: null }, admin)).json?.entry?.expiresAt === null);
check("extend rejects a past date", (await post(`/api/admin/pins/${pin.entry.id}/extend`, { until: "2020-01-01" }, admin)).status === 400);
const pinLog = (await call(`/api/admin/activity?businessIds=${A.id}&pageSize=50`, { token: admin })).json.activity;
check("extend is logged with both dates", pinLog.some((row) => row.type === "pin_extended" && row.changes[0]?.before && row.changes[0]?.after));
await post(`/api/admin/pins/${pin.entry.id}/revoke`, {}, admin);
check("revoked code cannot be extended", (await post(`/api/admin/pins/${pin.entry.id}/extend`, { days: 7 }, admin)).status === 409);
check("owner cannot extend assistants", (await post(`/api/admin/pins/${pin.entry.id}/extend`, { days: 7 }, A.owner)).status === 401);

/* -------------------------------- Admin rewards ------------------------------ */
const rewards = await call(`/api/admin/rewards?businessIds=${A.id}`, { token: admin });
check("admin rewards answers for one business", rewards.json?.summary?.businesses === 1 && rewards.json.total === 0, rewards.json);
check("admin rewards is closed to owners", (await call("/api/admin/rewards", { token: A.owner })).status === 401);

/* @@NEXT@@ */
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
