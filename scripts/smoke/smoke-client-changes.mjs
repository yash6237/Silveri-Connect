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

/* ------------------------------ Plans and prices ------------------------------ */
const catalogue = async () => (await call("/api/admin/plans", { token: admin })).json.plans;
const savePlans = (plans) => call("/api/admin/plans", { method: "PUT", token: admin, body: { plans } });
const website = async () => {
  const res = await fetch(`${BASE}/api/public/plans`);
  return { cache: res.headers.get("cache-control"), plans: (await res.json()).plans };
};
const original = await catalogue();
const review = original.find((plan) => plan.id === "starter-review");
check("old monthly prices are kept", review.prices.monthly === 799 && review.prices.yearly === null, review);
check("four single products ship without a price", original.filter((plan) => plan.tier === "single" && !plan.price).length === 4);
const C = await makeStore("c", { plan: "starter-review", duration: "monthly" });
check("subscription stores price and duration", C.subscription.amount === 799 && C.subscription.duration === "monthly" && C.subscription.listPrice === 799, C.subscription);
check(
  "a duration without a price cannot be sold",
  (await post("/api/admin/restaurants", { name: "No Price", googleUrl: "https://maps.example.com/x", plan: "starter-review", duration: "yearly" }, admin)).status === 400
);
const edited = original.map((plan) =>
  plan.id === "starter-review" ? { ...plan, points: ["First", "Second"], prices: { ...plan.prices, monthly: 849, yearly: 8000 } } : plan
);
const savedPlans = await savePlans(edited);
const live = await website();
const shown = live.plans.find((plan) => plan.id === "starter-review");
check("saved price and points reach the website at once", savedPlans.status === 200 && shown.prices.yearly === 8000 && shown.price === 849 && shown.points[1] === "Second" && live.cache === "no-store", [savedPlans.json?.error, shown]);
const planLog = (await call("/api/admin/activity?module=plan&pageSize=10", { token: admin })).json.activity;
const priceChange = planLog.flatMap((row) => row.changes || row.meta?.changes || []).find((row) => /yearly price/.test(row.field));
check("plan log shows the price before and after", priceChange?.before === "Not offered" && priceChange.after === "₹8000", planLog[0]);
const patchC = (body) => call(`/api/admin/restaurants/${C.id}`, { method: "PATCH", token: admin, body });
const again = (await patchC({ plan: "starter-review", duration: "monthly", startDate: C.subscription.startDate, amount: 799 })).json.restaurant.subscription;
check("a running subscription keeps its old price", again.amount === 799 && again.listPrice === 799 && again.duration === "monthly", again);
const yearly = (await patchC({ plan: "starter-review", duration: "yearly", startDate: "2027-01-01" })).json.restaurant.subscription;
check("yearly renewal uses the yearly price and a year", yearly.amount === 8000 && yearly.endDate === "2028-01-01", yearly);
check("zero is not a free price", (await savePlans(edited.map((plan) => (plan.id === "starter-menu" ? { ...plan, prices: { ...plan.prices, monthly: 0 } } : plan)))).status === 400);
await savePlans(original);
check("catalogue restored", (await catalogue()).find((plan) => plan.id === "starter-review").prices.yearly === null);

/* --------------------------- Buying on the website --------------------------- */
await savePlans(
  original.map((plan) =>
    plan.id === "single-review" || plan.id === "single-queue" ? { ...plan, prices: { ...plan.prices, monthly: 299, quarterly: 800 } } : plan
  )
);
const combo = (await website()).plans.find((plan) => plan.id === "growth-review-menu");
check("a combination shows the real points of each product", combo.groups?.length === 2 && combo.groups.every((group) => group.points.length > 1), combo);
const buy = (name, body) => post("/api/signup", { businessName: name, ownerName: "Buyer", email: `${name.toLowerCase()}-${stamp}@example.test`, password: "secret123", ...body });
check("a duration that is not sold is refused", (await buy("Nobuy", { planId: "single-review", duration: "yearly" })).status === 400);
check("an unknown plan is refused", (await buy("Nobuy", { planId: "made-up", duration: "monthly" })).status === 400);
async function buyer(name, body) {
  const request = (await buy(name, body)).json.request;
  await post(`/api/admin/signups/${request.id}/approve`, {}, admin);
  const session = (await post("/api/owner/login", { email: request.email, password: "secret123" })).json?.token;
  return { request, session, store: (await call("/api/owner", { token: session })).json?.restaurant };
}
const single = await buyer("Singlereview", { planId: "single-review", duration: "quarterly", price: 1, amount: 1 });
const sold = single.store.subscription;
check("the server price is used, not the one sent", single.request.purchase.price === 800 && sold.amount === 800 && sold.duration === "quarterly" && sold.tier === "single", sold);
check("only the bought product is on", single.store.modules.review && !single.store.modules.menu && !single.store.modules.queue && !single.store.modules.rewards, single.store.modules);
check("the plan ends after three months", sold.endDate > new Date(Date.now() + 85 * 86400000).toISOString().slice(0, 10) && sold.endDate < new Date(Date.now() + 95 * 86400000).toISOString().slice(0, 10), sold);
check("single product owner can look", (await call("/api/owner/review-texts", { token: single.session })).status === 200);
check("single product owner cannot edit", (await call("/api/owner/review-texts", { method: "PUT", token: single.session, body: { texts: { 5: ["Nice place"] } } })).status === 403);
check("single product owner cannot edit the profile", (await call("/api/owner/profile", { method: "PATCH", token: single.session, body: { phone: "9811100000" } })).status === 403);
const line = await buyer("Singlequeue", { planId: "single-queue", duration: "monthly" });
check("single queue owner cannot add a guest", (await post("/api/owner/queue/add", { name: "Guest", partySize: 1 }, line.session)).status === 403);
check("single queue owner cannot reset the day", (await post("/api/owner/queue/reset", {}, line.session)).status === 403);
const lineGuest = await joinQueue({ ...line.store }, "9811100077", "Line Guest", "dev-line-1");
const lineList = (await call("/api/owner/queue", { token: line.session })).json;
const lineEntry = JSON.stringify(lineList).match(/qe_[0-9a-f]+/)?.[0];
check("single queue owner can call a guest", lineGuest.status === 201 && (await post(`/api/owner/queue/${lineEntry}/recall`, {}, line.session)).status === 200, [lineGuest.json, lineEntry]);
check("starter with a dashboard still edits", (await call("/api/owner/profile", { method: "PATCH", token: C.owner, body: { phone: "9811100000" } })).status === 200);
await savePlans(original);

/* @@NEXT@@ */
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
