#!/usr/bin/env node
/**
 * Seed the admin-only "Test logins" accounts on a deployed site.
 *
 *   ADMIN_EMAIL=admin@gmail.com ADMIN_PASSWORD=... \
 *     node scripts/seed-test-logins.mjs [--base https://silveri-connect.netlify.app]
 *
 * Creates (or updates) one preview business per public combination, each with:
 *   - the owner email login (so the client console opens that exact plan)
 *   - the matching catalogue plan on a long end date (so "My plan" is populated)
 *   - a scoped 4-digit staff code (2101-2110) for the same combination
 * Also renames older seed stores that still carry "Demo" in their display name
 * or area. Idempotent: safe to re-run; never duplicates a business or a PIN.
 */
import { TEST_LOGINS, TEST_OWNER_PASSWORD } from "../server/test-logins.js";

const args = process.argv.slice(2);
const baseFlag = args.indexOf("--base");
const BASE = (baseFlag >= 0 && args[baseFlag + 1]) || process.env.SEED_BASE || "https://silveri-connect.netlify.app";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD first.");
  process.exit(1);
}

const PRODUCTS = ["review", "menu", "queue", "rewards"];
const today = new Date().toISOString().slice(0, 10);
const endDate = new Date(Date.now() + 366 * 86400000).toISOString().slice(0, 10);

async function api(path, { method = "GET", token, body } = {}) {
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

function modulesFor(products) {
  return Object.fromEntries(PRODUCTS.map((key) => [key, products.includes(key)]));
}

const SAME = (a, b) => JSON.stringify([...(a || [])].sort()) === JSON.stringify([...(b || [])].sort());

const login = await api("/api/auth/login", {
  method: "POST",
  body: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
});
if (login.status !== 200 || !login.json?.token) {
  console.error("Admin login failed:", login.status, JSON.stringify(login.json));
  process.exit(1);
}
const token = login.json.token;
console.log(`Admin login ok (role=${login.json.role}) on ${BASE}`);

let list = await api("/api/admin/restaurants", { token });
if (list.status !== 200 || !Array.isArray(list.json?.restaurants)) {
  console.error("Could not list businesses:", list.status, JSON.stringify(list.json).slice(0, 200));
  process.exit(1);
}

/* 1. Neutral display names for older seed stores (slug / storeCode stay put). */
const RENAME_BY_EMAIL = {
  "clienta@gmail.com": "Plan A Store",
  "clientb@gmail.com": "Plan B Store",
  "clientboth@gmail.com": "All Products Store",
};
let renamed = 0;
for (const business of list.json.restaurants) {
  const email = String(business.owner?.email || "").toLowerCase();
  let nextName = "";
  let nextBrand = "";
  if (RENAME_BY_EMAIL[email] && /^Demo\b/i.test(business.name || "")) {
    nextName = RENAME_BY_EMAIL[email];
    nextBrand = nextName;
  } else if (/^Silveri Demo Kitchen/i.test(business.name || "")) {
    nextName = business.name.replace(/^Silveri Demo Kitchen/i, "Silveri Kitchen");
    nextBrand = /Demo/i.test(business.brandName || "") ? "Silveri Kitchen" : "";
  }
  const nextArea = business.area === "Demo" ? "Preview" : "";
  if (!nextName && !nextBrand && !nextArea) continue;
  const patch = {};
  if (nextName) patch.name = nextName;
  if (nextBrand) patch.brandName = nextBrand;
  if (nextArea) patch.area = nextArea;
  const patched = await api(`/api/admin/restaurants/${encodeURIComponent(business.id)}`, {
    method: "PATCH",
    token,
    body: patch,
  });
  const ok = patched.status === 200;
  if (ok) renamed += 1;
  console.log(`${ok ? "RENAMED" : "RENAME-FAILED"}  ${business.name} -> ${nextName || business.name} (${business.id}) status=${patched.status}`);
}
console.log(`Renamed ${renamed} legacy seed store(s).`);

/* 2. One preview business per public combination. */
list = await api("/api/admin/restaurants", { token });
const byEmail = new Map(
  (list.json?.restaurants || [])
    .filter((b) => b?.owner?.email)
    .map((b) => [String(b.owner.email).toLowerCase(), b])
);

const results = [];
for (const combo of TEST_LOGINS) {
  const modules = modulesFor(combo.products);
  const existing = byEmail.get(combo.email.toLowerCase());
  let businessId = existing?.id || "";
  let mode = "";

  if (existing) {
    const patch = {
      name: combo.name,
      brandName: combo.name,
      city: "Pune",
      area: "Preview",
      modules,
      status: "active",
    };
    const planMissing = existing.subscription?.plan !== combo.plan;
    if (planMissing) {
      patch.plan = combo.plan;
      patch.startDate = today;
      patch.endDate = endDate;
      patch.features = combo.products;
    } else if (!SAME(existing.features, combo.products)) {
      patch.features = combo.products;
    }
    const patched = await api(`/api/admin/restaurants/${encodeURIComponent(existing.id)}`, {
      method: "PATCH",
      token,
      body: patch,
    });
    mode = patched.status === 200 ? (planMissing ? "UPDATED+PLAN" : "UPDATED") : `PATCH-FAILED(${patched.status})`;
    if (patched.status !== 200) console.log("  patch error:", JSON.stringify(patched.json).slice(0, 200));
  } else {
    const created = await api("/api/admin/restaurants", {
      method: "POST",
      token,
      body: {
        name: combo.name,
        brandName: combo.name,
        storeCode: combo.storeCode,
        type: "restaurant",
        city: "Pune",
        area: "Preview",
        googleUrl: "https://www.google.com/maps",
        ownerEmail: combo.email,
        ownerPassword: TEST_OWNER_PASSWORD,
        modules,
        plan: combo.plan,
        startDate: today,
        endDate,
      },
    });
    businessId = created.json?.restaurant?.id || "";
    mode = businessId ? "CREATED" : `CREATE-FAILED(${created.status})`;
    if (!businessId) console.log("  create error:", JSON.stringify(created.json).slice(0, 300));
  }

  let pinId = "";
  if (businessId) {
    const pins = (await api(`/api/admin/pins?businessId=${encodeURIComponent(businessId)}`, { token })).json?.pins || [];
    const active = pins.find((pin) => pin.active && pin.scope === combo.id);
    if (active) {
      pinId = active.id;
    } else {
      const made = await api("/api/admin/pins", {
        method: "POST",
        token,
        body: { businessId, scope: combo.id, pin: combo.pin, label: `Preview ${combo.id}`, expiryDays: null },
      });
      pinId = made.json?.entry?.id || "";
      if (!pinId) console.log("  pin error:", JSON.stringify(made.json).slice(0, 200));
    }
  }

  const ok = Boolean(businessId && pinId) && !mode.includes("FAILED");
  console.log(`${ok ? "OK" : "FAIL"}  ${combo.id.padEnd(18)} ${combo.email.padEnd(34)} ${(combo.name || "").slice(0, 40)}  ${mode}`);
  results.push({ ...combo, businessId, pinId, ok });
}

/* 3. Verify every combo: owner login, entitlements, staff code, admin panel. */
let failures = 0;
const panel = await api("/api/admin/test-logins", { token });
const panelRows = panel.json?.accounts || [];
for (const row of results) {
  const owner = await api("/api/auth/login", {
    method: "POST",
    body: { email: row.email, password: TEST_OWNER_PASSWORD },
  });
  const ownerOk = owner.status === 200 && owner.json?.role === "owner" && owner.json?.restaurantId === row.businessId;
  let productsOk = false;
  if (ownerOk) {
    const ent = await api("/api/owner/entitlements", { token: owner.json.token });
    productsOk = ent.status === 200 && SAME(ent.json?.products, row.products);
  }
  const pin = row.pinId
    ? await api("/api/client/pin-login", { method: "POST", body: { id: row.pinId, pin: row.pin } })
    : { status: 0, json: {} };
  const pinOk =
    pin.status === 200 &&
    pin.json?.scope === row.id &&
    SAME(pin.json?.scopeProducts, row.products) &&
    pin.json?.businessId === row.businessId;
  const panelOk = panelRows.some((item) => item.id === row.id && item.seeded === true && item.businessId === row.businessId && item.pinId === row.pinId);
  const allOk = row.ok && ownerOk && productsOk && pinOk && panelOk;
  if (!allOk) failures += 1;
  console.log(
    `${allOk ? "VERIFY" : "VERIFY-FAILED"}  ${row.id.padEnd(18)} owner=${ownerOk ? "ok" : `FAIL(${owner.status})`} products=${productsOk ? "ok" : "FAIL"} pin=${pinOk ? "ok" : `FAIL(${pin.status})`} panel=${panelOk ? "ok" : "FAIL"}`
  );
}

console.log(`\nTest logins (password ${TEST_OWNER_PASSWORD}):`);
for (const row of results) {
  console.log(`  ${row.id.padEnd(18)} ${row.email.padEnd(34)} PIN ${row.pin}  ${row.products.join(" + ")}`);
}
console.log(`\npanel rows=${panelRows.length}, failures=${failures}`);
if (failures) process.exitCode = 1;
