// Local-only: ten owner email logins in the throwaway DB — one per public
// combo. Email/password is an owner session (unlike a scoped client PIN), so
// its reach comes from the business modules: each business is created with
// exactly one combo's products. Production is never touched.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const OWNER_PASSWORD = "Silveri123";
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

const PRODUCTS = ["review", "menu", "queue", "rewards"];
const COMBOS = [
  { id: "review", products: ["review"] },
  { id: "menu", products: ["menu"] },
  { id: "queue", products: ["queue"] },
  { id: "reward", products: ["rewards"] },
  { id: "review-menu", products: ["review", "menu"] },
  { id: "review-queue", products: ["review", "queue"] },
  { id: "review-reward", products: ["review", "rewards"] },
  { id: "menu-reward", products: ["menu", "rewards"] },
  { id: "review-menu-queue", products: ["review", "menu", "queue"] },
  { id: "all", products: PRODUCTS },
];

const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: ADMIN_PASSWORD } })).json?.token;
check("admin login for ten-email suite", Boolean(adminToken));

const stamp = Date.now().toString(36);
const emails = [];
const sessions = [];
for (let i = 0; i < COMBOS.length; i += 1) {
  const combo = COMBOS[i];
  const email = `client-${combo.id}@example.test`;
  emails.push(email);
  const modules = Object.fromEntries(PRODUCTS.map((key) => [key, combo.products.includes(key)]));
  const created = await call("/api/admin/restaurants", {
    method: "POST",
    token: adminToken,
    body: {
      name: `Email ${combo.id} ${stamp}`,
      storeCode: `em${i}${stamp.slice(-6)}`,
      type: "restaurant",
      // Review-enabled stores require a maps URL on the admin create path.
      googleUrl: "https://maps.example.com/client-emails",
      ownerEmail: email,
      ownerPassword: OWNER_PASSWORD,
      modules,
      // No plan: features come straight from the modules map so each
      // business carries exactly its combo's products.
    },
  });
  const businessId = created.json?.restaurant?.id;
  check(`${combo.id}: business created with owner email`, Boolean(businessId), JSON.stringify(created.json).slice(0, 200));
  const createdFeatures = created.json?.restaurant?.features;
  const createdModules = created.json?.restaurant?.modules;

  const login = await call("/api/auth/login", { method: "POST", body: { email, password: OWNER_PASSWORD } });
  const token = login.json?.token;
  check(
    `${combo.id}: owner email signs in`,
    login.status === 200 && login.json?.role === "owner" && Boolean(token) && login.json?.restaurantId === businessId,
    JSON.stringify({ status: login.status, role: login.json?.role, error: login.json?.error })
  );

  const entitlements = await call(`/api/owner/entitlements`, { token });
  check(
    `${combo.id}: owner reach is exactly the combo`,
    entitlements.status === 200 && JSON.stringify(entitlements.json?.products) === JSON.stringify(combo.products),
    `features=${JSON.stringify(createdFeatures)} modules=${JSON.stringify(createdModules)} products=${JSON.stringify(entitlements.json?.products)} can=${JSON.stringify(entitlements.json?.can)} error=${JSON.stringify(entitlements.json?.error)}`
  );
  sessions.push({ ...combo, email, token });
}

check("all ten emails are distinct", new Set(emails).size === 10);
check("all ten owner tokens are distinct", new Set(sessions.map((s) => s.token)).size === 10);

for (const session of sessions) {
  const entitlements = await call(`/api/owner/entitlements`, { token: session.token });
  const can = entitlements.json?.can || {};
  const results = PRODUCTS.map((product) => ({
    product,
    can: Boolean(can[product]?.manage),
  }));
  check(
    `${session.id}: owner entitlements match the combo exactly`,
    results.every((r) => r.can === session.products.includes(r.product)),
    JSON.stringify(results)
  );

  // The can map comes from the same engine that gates every mutating owner
  // route, so it is the authoritative source for what this email can touch.
  check(
    `${session.id}: unbought products have no manage entitlement`,
    PRODUCTS.every((p) => Boolean(can[p]?.manage) === session.products.includes(p)),
    JSON.stringify(Object.fromEntries(PRODUCTS.map((p) => [p, Boolean(can[p]?.manage)])))
  );
}

console.log(`\nTen owner email logins (local throwaway DB, password ${OWNER_PASSWORD}):`);
for (const session of sessions) {
  console.log(`  ${session.email.padEnd(30)} ${session.products.join(" + ")}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
