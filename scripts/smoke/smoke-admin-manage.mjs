// The super admin can run a client's menu, queue, reviews and rewards.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` - ${JSON.stringify(extra)}` : ""}`);
}
async function call(method, url, token, body) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const stamp = Date.now().toString(36);
const admin = (await call("POST", "/api/admin/login", "", { password: PASSWORD })).json?.token;
async function store(key, plan) {
  const email = `manage-${key}-${stamp}@example.test`;
  const made = await call("POST", "/api/admin/restaurants", admin, {
    name: `Manage ${key} ${stamp}`,
    storeCode: `mg${key}${stamp.slice(-6)}`,
    type: "restaurant",
    googleUrl: "https://maps.example.com/m",
    ownerEmail: email,
    ownerPassword: "secret123",
    modules: { review: true, menu: true, queue: true, rewards: true },
    plan,
  });
  const owner = (await call("POST", "/api/owner/login", "", { email, password: "secret123" })).json?.token;
  return { ...made.json.restaurant, email, owner };
}
const a = await store("a", "growth-all");
const b = await store("b", "growth-all");
const single = await store("s", "single-menu");
const open = async (id) => (await call("POST", `/api/admin/restaurants/${id}/console`, admin)).json?.token;
const key = await open(a.id);
const menu = (name) => ({ sections: [{ id: "s", name: "Biryani", items: [{ id: "i", name, price: "100", diet: "veg", description: "" }] }] });

check("super admin gets a key for the client console", Boolean(key));
check("super admin edits the menu", (await call("PUT", "/api/owner/menu", key, menu("Admin Biryani"))).status === 200);
check("the client sees that change", JSON.stringify((await call("GET", "/api/owner/menu", a.owner)).json).includes("Admin Biryani"));
check("super admin adds a queue user", (await call("POST", "/api/owner/queue/add", key, { name: "Walk In" })).status === 201);
const entry = (await call("GET", "/api/owner/queue/users", key)).json.rows[0];
check("super admin calls a token", (await call("POST", `/api/owner/queue/${entry.id}/recall`, key, {})).status === 200);
check("super admin reads reviews and rewards", (await call("GET", "/api/owner/reviews", key)).status === 200 && (await call("GET", "/api/owner/reward/users", key)).status === 200);
const log = (await call("GET", `/api/admin/activity?module=menu&businessIds=${a.id}`, admin)).json.activity.filter((row) => row.businessId === a.id);
check("the log says super admin, not owner", log.length > 0 && log.every((row) => row.actorRole === "super_admin"), log[0]);
const audit = JSON.stringify((await call("GET", "/api/owner/queue/audit", key)).json);
check("the queue record does not blame the owner", !audit.includes(a.email), audit.slice(0, 300));

check("the key stays inside one business", !JSON.stringify((await call("GET", `/api/owner/menu?biz=${b.id}`, key)).json).includes(b.name) && (await call("PUT", `/api/owner/menu?biz=${b.id}`, key, menu("Wrong"))).status === 401);
check("the key is not an admin session", (await call("GET", "/api/admin/restaurants", key)).status === 401);
check(
  "the key cannot touch the owner's account",
  (await call("POST", "/api/owner/change-password", key, { currentPassword: "secret123", newPassword: "changed123" })).status === 403 &&
    (await call("POST", "/api/owner/switch", key, { restaurantId: b.id })).status === 403
);
check("an owner cannot open a console key", (await call("POST", `/api/admin/restaurants/${b.id}/console`, a.owner)).status === 403);
check("a visitor cannot open a console key", (await call("POST", `/api/admin/restaurants/${b.id}/console`)).status === 403);

const staffEmail = `manage-staff-${stamp}@example.test`;
await call("POST", "/api/admin/team", admin, { email: staffEmail, password: "staff-pass-1", name: "Staff" });
const staff = (await call("POST", "/api/auth/login", "", { email: staffEmail, password: "staff-pass-1" })).json?.token;
check("a hired admin cannot skip the approval step", Boolean(staff) && (await call("POST", `/api/admin/restaurants/${a.id}/console`, staff)).status === 403);

check("single product owner still cannot edit", (await call("PUT", "/api/owner/menu", single.owner, menu("Owner"))).status === 403);
const singleKey = await open(single.id);
check("super admin edits for a single product client", (await call("PUT", "/api/owner/menu", singleKey, menu("Admin"))).status === 200);
check("no access to a product the client did not buy", (await call("GET", "/api/owner/queue/users", singleKey)).status === 403);
await call("PATCH", `/api/admin/restaurants/${a.id}`, admin, { status: "disabled" });
check("a disabled client is closed for the owner, open for super admin", (await call("GET", "/api/owner/menu", a.owner)).status === 403 && (await call("GET", "/api/owner/menu", key)).status === 200);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
