#!/usr/bin/env node
/**
 * Seed three demo owner accounts on a deployed site:
 *   - Plan A (QR Review + Digital Menu)
 *   - Plan B (Digital Rewards + Waiting Queue)
 *   - All products (review + menu + queue + rewards)
 *
 * Usage:
 *   ADMIN_EMAIL=admin@gmail.com ADMIN_PASSWORD=1234 \
 *     node scripts/seed-demo-owners.mjs [--base https://silveri-connect.netlify.app]
 *
 * Idempotent: existing owner emails are updated in place (modules + features),
 * never duplicated.
 */
const args = process.argv.slice(2);
const baseFlag = args.indexOf("--base");
const BASE = (baseFlag >= 0 && args[baseFlag + 1]) || process.env.SEED_BASE || "https://silveri-connect.netlify.app";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "";

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD first.");
  process.exit(1);
}

const SPECS = [
  {
    key: "plan-a",
    name: "Demo Plan A Store",
    type: "restaurant",
    email: "clienta@gmail.com",
    password: "clienta1234",
    modules: { review: true, menu: true, queue: false, rewards: false },
    features: ["review", "menu"],
  },
  {
    key: "plan-b",
    name: "Demo Plan B Store",
    type: "restaurant",
    email: "clientb@gmail.com",
    password: "clientb1234",
    modules: { review: false, menu: false, queue: true, rewards: true },
    features: ["queue", "rewards"],
  },
  {
    key: "both",
    name: "Demo All Products Store",
    type: "restaurant",
    email: "clientboth@gmail.com",
    password: "clientboth1234",
    modules: { review: true, menu: true, queue: true, rewards: true },
    features: ["review", "menu", "queue", "rewards"],
  },
];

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
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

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

const list = await api("/api/admin/restaurants", { token });
if (list.status !== 200 || !Array.isArray(list.json?.restaurants)) {
  console.error("Could not list businesses:", list.status, JSON.stringify(list.json)?.slice(0, 200));
  process.exit(1);
}
const byEmail = new Map(
  (list.json.restaurants || [])
    .filter((b) => b?.owner?.email)
    .map((b) => [String(b.owner.email).toLowerCase(), b])
);

const results = [];
for (const spec of SPECS) {
  const existing = byEmail.get(spec.email.toLowerCase());
  if (existing) {
    const patched = await api("/api/admin/restaurants/bulk", {
      method: "POST",
      token,
      body: { ids: [existing.id], patch: { modules: spec.modules, features: spec.features, status: "active" } },
    });
    const ok = patched.status === 200 && patched.json?.updated === 1;
    console.log(`${ok ? "UPDATED" : "PATCH-FAILED"}  ${spec.key} ${spec.email} (id=${existing.id}) status=${patched.status}`);
    results.push({ ...spec, id: existing.id, created: false, ok });
  } else {
    const created = await api("/api/admin/restaurants", {
      method: "POST",
      token,
      body: {
        name: spec.name,
        type: spec.type,
        city: "Pune",
        area: "Demo",
        googleUrl: "https://www.google.com/maps",
        ownerEmail: spec.email,
        ownerPassword: spec.password,
        modules: spec.modules,
        status: "active",
      },
    });
    if (created.status !== 200 && created.status !== 201) {
      console.log(`CREATE-FAILED  ${spec.key} ${spec.email} status=${created.status} ${JSON.stringify(created.json)?.slice(0, 200)}`);
      results.push({ ...spec, id: "", created: false, ok: false });
      continue;
    }
    const business = created.json?.restaurant || created.json?.business || created.json;
    const id = business?.id || "";
    const patched = await api("/api/admin/restaurants/bulk", {
      method: "POST",
      token,
      body: { ids: [id], patch: { modules: spec.modules, features: spec.features, status: "active" } },
    });
    const ok = patched.status === 200;
    console.log(`${ok ? "CREATED" : "CREATED-NEEDS-CHECK"}  ${spec.key} ${spec.email} (id=${id})`);
    results.push({ ...spec, id, created: true, ok });
  }
}

// Verify each owner login resolves the right store with the right features.
for (const spec of SPECS) {
  const owner = await api("/api/auth/login", {
    method: "POST",
    body: { email: spec.email, password: spec.password },
  });
  const roleOk = owner.status === 200 && owner.json?.role === "owner";
  let featuresOk = false;
  if (roleOk) {
    const me = await fetch(`${BASE}/api/owner`, {
      headers: { Authorization: `Bearer ${owner.json.token}` },
    }).then((r) => r.json()).catch(() => null);
    const got = [...(me?.restaurant?.features || [])].sort().join(",");
    const want = [...spec.features].sort().join(",");
    featuresOk = got === want;
    console.log(`VERIFY  ${spec.key}: login=${roleOk ? "ok" : "FAIL"} features=[${got}] want=[${want}] ${featuresOk ? "ok" : "MISMATCH"}`);
  } else {
    console.log(`VERIFY  ${spec.key}: login=FAIL status=${owner.status}`);
  }
}

const failed = results.filter((r) => !r.ok);
if (failed.length) process.exitCode = 1;
