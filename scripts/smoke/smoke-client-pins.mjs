// Local-only: ten real client PIN logins in the throwaway DB — one per public
// combo — each verified to sign in and carry exactly its bought product scope.
// Nothing here touches production; run-all.mjs owns the throwaway database.
import { DatabaseSync } from "node:sqlite";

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

// The exact Phase D ten. Fixed codes make the throwaway DB easy to inspect by hand.
const COMBOS = [
  { id: "review", code: "2101", products: ["review"] },
  { id: "menu", code: "2102", products: ["menu"] },
  { id: "queue", code: "2103", products: ["queue"] },
  { id: "reward", code: "2104", products: ["rewards"] },
  { id: "review-menu", code: "2105", products: ["review", "menu"] },
  { id: "review-queue", code: "2106", products: ["review", "queue"] },
  { id: "review-reward", code: "2107", products: ["review", "rewards"] },
  { id: "menu-reward", code: "2108", products: ["menu", "rewards"] },
  { id: "review-menu-queue", code: "2109", products: ["review", "menu", "queue"] },
  { id: "all", code: "2110", products: ["review", "menu", "queue", "rewards"] },
];

const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } })).json?.token;
check("admin login for ten-PIN suite", Boolean(adminToken));

const stamp = Date.now().toString(36);
const store = (
  await call("/api/admin/restaurants", {
    method: "POST",
    token: adminToken,
    body: {
      name: `Client PINs ${stamp}`,
      storeCode: `cpins${stamp.slice(-5)}`,
      type: "restaurant",
      // Review is enabled, so the admin create path needs a maps URL.
      googleUrl: "https://maps.example.com/client-pins",
      modules: { review: true, menu: true, queue: true, rewards: true },
      plan: "1m",
    },
  })
).json?.restaurant;
const businessId = store?.id;
check("all-products business created for ten PINs", Boolean(businessId), JSON.stringify(store?.id));

const sessions = [];
for (const combo of COMBOS) {
  const created = await call("/api/admin/pins", {
    method: "POST",
    token: adminToken,
    body: {
      businessId,
      scope: combo.id,
      pin: combo.code,
      label: `Client ${combo.id}`,
      expiryDays: 30,
    },
  });
  const pinId = created.json?.entry?.id;
  check(
    `${combo.id}: PIN created, four digits, hash not returned`,
    created.status === 201 && /^\d{4}$/.test(created.json?.pin || "") && created.json?.pin === combo.code && !JSON.stringify(created.json).includes("pinHash"),
    JSON.stringify(created.json)
  );

  const login = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: combo.code } });
  check(
    `${combo.id}: PIN signs in with exact scope`,
    login.status === 200 &&
      Boolean(login.json?.token) &&
      login.json?.scope === combo.id &&
      login.json?.businessId === businessId &&
      JSON.stringify(login.json?.scopeProducts) === JSON.stringify(combo.products),
    JSON.stringify({ scope: login.json?.scope, scopeProducts: login.json?.scopeProducts })
  );
  sessions.push({ ...combo, pinId, token: login.json?.token });
}

check("all ten PIN ids are distinct", new Set(sessions.map((s) => s.pinId)).size === 10);
check("all ten PIN codes are distinct", new Set(COMBOS.map((c) => c.code)).size === 10);

const listed = await call(`/api/admin/pins?businessId=${businessId}`, { token: adminToken });
const activeIds = (listed.json?.pins || []).filter((pin) => pin.active).map((pin) => pin.id);
check("all ten PINs are listed as active", sessions.every((s) => activeIds.includes(s.pinId)), JSON.stringify(activeIds.length));

// Direct DB inspection: plaintext is never stored, only an scrypt hash.
const db = new DatabaseSync(process.env.LOCAL_DB_FILE);
const stored = sessions.map((s) => {
  const row = db.prepare("SELECT value FROM kv WHERE key = ?").get(`pin/${s.pinId}`);
  return row ? JSON.parse(row.value) : null;
});
db.close();
check(
  "stored PINs are hashed, never plaintext",
  stored.every((entry, i) =>
    entry &&
    typeof entry.pinHash === "string" &&
    entry.pinHash.startsWith("scrypt$") &&
    !JSON.stringify(entry).includes(COMBOS[i].code)
  )
);

// Scope is enforced on real API calls, not just in the token payload.
const byId = Object.fromEntries(sessions.map((s) => [s.id, s.token]));
const consoleRoute = { review: "/api/owner/review-texts", menu: "/api/owner/menu", queue: "/api/owner/queue", rewards: "/api/owner/reward/summary" };
for (const combo of COMBOS) {
  const results = await Promise.all(
    Object.entries(consoleRoute).map(async ([product, route]) => ({
      product,
      status: (await call(route, { token: byId[combo.id] })).status,
    }))
  );
  check(
    `${combo.id}: only bought consoles are reachable`,
    results.every((r) => (r.status === 200) === combo.products.includes(r.product)),
    JSON.stringify(results)
  );
}

console.log(`\nTen client PINs (local throwaway DB, business ${businessId}):`);
for (const combo of COMBOS) {
  console.log(`  ${combo.id.padEnd(17)} ${combo.code}  ${combo.products.join(" + ")}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
