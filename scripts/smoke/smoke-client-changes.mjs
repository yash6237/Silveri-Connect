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

/* ---------------------------- Users and their history ------------------------- */
const phone = `9${String(Date.now()).slice(-9)}`;
async function joinQueue(store, mobile, name, deviceId) {
  const otp = await post(`/api/public/queue/${store.storeCode}/otp`, { phone: mobile });
  return post(`/api/public/queue/${store.storeCode}/join`, {
    name,
    phone: mobile,
    partySize: 2,
    code: otp.json?.devCode,
    deviceId,
  });
}
const event = (path, store, extra) => post(path, { slug: store.storeCode, restaurantId: store.id, ...extra });
const joinedA = await joinQueue(A, phone, "Asha Test", "dev-shared-1");
const joinedB = await joinQueue(B, phone, "Asha Test", "dev-other-2");
check("customer joined both queues", joinedA.status === 201 && joinedB.status === 201, [joinedA.json, joinedB.json]);
// A stranger on the same device id at store B must not be joined with Asha.
await event("/api/events", B, { type: "scan", deviceId: "dev-shared-1" });
await new Promise((resolve) => setTimeout(resolve, 200));
const walkIn = await post("/api/owner/queue/add", { name: "Walk In", phone: "9811100022", partySize: 1 }, A.owner);
const users = (await call(`/api/admin/users?businessId=${A.id}&pageSize=50`, { token: admin })).json;
const asha = users?.users?.find((row) => row.name === "Asha Test");
check("user shows queue registration count", asha?.queueCount === 1 && asha?.rewardCount === 0, users?.users);
check("users list never returns a mobile hash", !JSON.stringify(users).includes("mobileHash"));
const detail = (await call(`/api/admin/users/${asha?.id}?businessId=${A.id}`, { token: admin })).json;
const places = new Set((detail?.history || []).filter((row) => row.product === "Queue").map((row) => row.businessId));
check("history joins businesses by the same mobile", places.has(A.id) && places.has(B.id), detail?.history);
const walkInRow = (await call(`/api/admin/users?businessId=${A.id}&pageSize=50`, { token: admin })).json?.users?.find((row) => row.name === "Walk In");
const walkInHistory = (await call(`/api/admin/users/${walkInRow?.id}?businessId=${A.id}`, { token: admin })).json?.history;
check("guest added by the owner has a queue history", walkInHistory?.length === 1 && walkInHistory[0].product === "Queue", [walkIn.status, walkInRow, walkInHistory]);
check(
  "history does not join a stranger by device",
  !(detail?.history || []).some((row) => row.businessId === B.id && row.product === "Review"),
  detail?.history
);
const ownerUsers = await call("/api/owner/users?pageSize=50", { token: B.owner });
check(
  "owner sees only own users without internal ids",
  ownerUsers.json?.users?.every((row) => row.businessId === B.id && !("customerId" in row) && !("mobileHash" in row))
);

/* ---------------------------- Scans counted apart ----------------------------- */
await event("/api/events", A, { type: "scan", deviceId: "dev-rev-9" });
await event("/api/events", A, { type: "scan", deviceId: "dev-rev-9" });
await event("/api/events", A, { type: "push", rating: 5, review: "Great food", clicked: true, deviceId: "dev-rev-9" });
await new Promise((resolve) => setTimeout(resolve, 15500)); // the reviews list is cached for 15 seconds
const reviews = (await call(`/api/admin/reviews?businessId=${A.id}`, { token: admin })).json?.rows || [];
const mine = reviews.find((row) => row.deviceId === "dev-rev-9");
check("two scans and one post are counted apart", mine?.scans === 2 && mine?.posts === 1, reviews);

/* ----------------------------- Readable approvals ----------------------------- */
const staffMail = `staff-${stamp}@example.test`;
await post("/api/admin/team", { email: staffMail, password: "staff-pass-1", name: "Staff One" }, admin);
const staff = (await post("/api/auth/login", { email: staffMail, password: "staff-pass-1" })).json?.token;
const pin2 = (await post("/api/admin/pins", { businessId: A.id, scope: "all", label: "Second", expiryDays: 7 }, admin)).json;
const wait1 = await post(`/api/admin/pins/${pin2.entry.id}/extend`, { days: 30 }, staff);
check("staff extend waits for approval", wait1.status === 202, wait1.json);
const unchanged = (await call(`/api/admin/pins?businessId=${A.id}`, { token: admin })).json.pins.find((row) => row.id === pin2.entry.id);
check("nothing changes before approval", unchanged.expiresAt === pin2.entry.expiresAt);
const wait2 = await call(`/api/admin/restaurants/${A.id}`, { method: "PATCH", token: staff, body: { hours: "9am - 9pm" } });
const approvals = (await call("/api/admin/approvals", { token: admin })).json.approvals;
const one = approvals.find((row) => row.id === wait1.json.approvalId)?.summary;
const two = approvals.find((row) => row.id === wait2.json.approvalId)?.summary;
check("approval says what and where", one?.title === "Extend assistant access" && one.business === A.name, one);
check("approval shows before and after", two?.changes?.some((row) => row.field === "Hours" && row.after === "9am - 9pm"), two);
await post(`/api/admin/approvals/${wait1.json.approvalId}/approve`, {}, admin);
const applied = (await call(`/api/admin/pins?businessId=${A.id}`, { token: admin })).json.pins.find((row) => row.id === pin2.entry.id);
check("extend applies after approval", applied.expiresAt === pin2.entry.expiresAt + 30 * 86400000);

/* @@NEXT@@ */
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
