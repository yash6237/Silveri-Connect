// Local-only: Phase M/9 — the ten client combos map to exact dashboard scopes,
// and the internal preview uses the same engine (no hard-coded variant).
import fs from "node:fs";
import path from "node:path";
import { can, scopeFromFeatures, visibleProducts } from "../../src/lib/entitlement-engine.mjs";

const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const ROOT = path.resolve(import.meta.dirname, "..", "..");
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

for (const combo of COMBOS) {
  const modules = Object.fromEntries(PRODUCTS.map((key) => [key, combo.products.includes(key)]));
  const business = { features: combo.products, modules, status: "active" };
  const scope = scopeFromFeatures(combo.products, modules);
  const visible = visibleProducts(business, "owner");
  const scopeOn = PRODUCTS.filter((key) => scope[key]);
  check(
    `${combo.id}: scope is exactly the bought products`,
    JSON.stringify(scopeOn) === JSON.stringify(combo.products) &&
      JSON.stringify(visible) === JSON.stringify(combo.products),
    JSON.stringify({ scopeOn, visible })
  );
  check(
    `${combo.id}: view allowed only for bought products`,
    PRODUCTS.every((key) => can(business, "client", key, "view") === combo.products.includes(key))
  );
}

// The custom Scale alias from Phase C must work without changing the ten public combos.
const alias = scopeFromFeatures(["queue", "rewards"], { queue: true, rewards: true });
check(
  "queue-reward alias unlocks queue and reward only",
  JSON.stringify(PRODUCTS.filter((key) => alias[key])) === JSON.stringify(["queue", "rewards"])
);

const entSource = fs.readFileSync(path.join(ROOT, "src", "lib", "entitlements.ts"), "utf8");
check("ten public combos are defined", (entSource.match(/id: "/g) || []).length >= 10);
check("dashboard tabs are derived from scope", /clientTabs[\s\S]{0,200}scope\[key\]\s*\?/.test(entSource));
const previewSource = fs.readFileSync(
  path.join(ROOT, "src", "components", "product", "InternalClientAccessPreview.tsx"),
  "utf8"
);
check("preview reuses clientTabs and clientCtas", /clientTabs\(scope\)/.test(previewSource) && /clientCtas\(scope\)/.test(previewSource));
check("preview is admin-only and noindex", /getAdminSession/.test(previewSource) && /noindex:\s*true/.test(previewSource));

// One real API scope check: a queue-only PIN cannot reach other consoles.
const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } })).json?.token;
check("admin login for client pages", Boolean(adminToken));
const stamp = Date.now().toString(36);
const store = (
  await call("/api/admin/restaurants", {
    method: "POST",
    token: adminToken,
    body: {
      name: `Client Pages ${stamp}`,
      storeCode: `cp${stamp.slice(-6)}`,
      type: "restaurant",
      modules: { review: false, menu: false, queue: true, rewards: false },
      plan: "1m",
    },
  })
).json?.restaurant;
check("queue-only client business created", Boolean(store?.id), JSON.stringify(store?.id));
const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId: store?.id, scope: "all", pin: "2468" },
});
const login = await call("/api/client/pin-login", { method: "POST", body: { id: pin.json?.entry?.id, pin: "2468" } });
check(
  "PIN login scope is clipped to the bought queue product",
  JSON.stringify(login.json?.scopeProducts) === JSON.stringify(["queue"]),
  JSON.stringify(login.json?.scopeProducts)
);
const clientToken = login.json?.token;
check("queue console opens for the client", (await call("/api/owner/queue", { token: clientToken })).status === 200);
check("review console is closed", (await call("/api/owner/review-texts", { token: clientToken })).status === 403);
check("menu console is closed", (await call("/api/owner/menu", { token: clientToken })).status === 403);
check("reward console is closed", (await call("/api/owner/reward/summary", { token: clientToken })).status === 403);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
