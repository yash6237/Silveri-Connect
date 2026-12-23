// Local-only: Phase I — one shared engine, enforced on direct API calls.
import {
  businessView,
  can,
  visibleProducts,
} from "../../src/lib/entitlement-engine.mjs";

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

async function call(path, { method = "GET", token, body } = {}) {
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

const restaurant = { features: ["queue"], modules: { queue: true }, status: "active" };
check("visible products follows bought features", JSON.stringify(visibleProducts(restaurant, "owner")) === JSON.stringify(["queue"]));
check("starter cannot see a second product", can(restaurant, "owner", "rewards", "view") === false);
check("bought product is viewable", can(restaurant, "owner", "queue", "view") === true);
check("bought product is manageable by owner", can(restaurant, "owner", "queue", "manage") === true);
check("public cannot write even a bought product", can(restaurant, "public", "queue", "write") === false);
const pinned = businessView({ ...restaurant, pinScope: ["rewards"] });
check("pin scope narrows bought features", JSON.stringify(visibleProducts(pinned, "client")) === JSON.stringify([]));
const free = { features: ["review", "menu", "queue"], modules: { review: true, menu: true, queue: true }, tier: "free" };
check("free is view-only", can(free, "owner", "review", "manage") === false && can(free, "public", "menu", "view") === true);
const single = { ...restaurant, subscription: { tier: "single" } };
check(
  "single product owner views and calls, but never edits",
  can(single, "owner", "queue", "view") && can(single, "owner", "queue", "operate") && !can(single, "owner", "queue", "write") && !can(single, "client", "queue", "manage")
);
check("customers of a single product still join", can(single, "customer", "queue", "write") === true);
check("product aliases resolve", can({ features: ["rewards"] }, "owner", "reward", "view") === true);

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const adminToken = admin.json?.token;
check("admin login for entitlements", Boolean(adminToken));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Entitlement ${stamp}`,
    storeCode: `ent${stamp.slice(-6)}`,
    type: "restaurant",
    modules: { review: false, menu: false, queue: true, rewards: false },
  },
});
const store = created.json?.restaurant;
const ownerToken = store?.owner?.token;
check("queue-only business created", Boolean(store?.id && ownerToken), JSON.stringify(created.json).slice(0, 160));

const entitlements = await call(`/api/owner/entitlements?token=${encodeURIComponent(ownerToken || "")}`);
check("owner entitlements come from the engine", entitlements.status === 200 && JSON.stringify(entitlements.json?.products) === JSON.stringify(["queue"]), JSON.stringify(entitlements.json));
check("owner cannot manage an unbought product", entitlements.json?.can?.rewards === undefined, JSON.stringify(entitlements.json?.can));

const blocked = await call(`/api/owner/reward/summary?token=${encodeURIComponent(ownerToken || "")}`);
check("direct reward API call is blocked with 403", blocked.status === 403, JSON.stringify(blocked.json));
const blockedQr = await call(`/api/owner/reward/qr?token=${encodeURIComponent(ownerToken || "")}`, { method: "POST", body: {} });
check("direct reward write is blocked with 403", blockedQr.status === 403, JSON.stringify(blockedQr.json));

const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId: store?.id, scope: "rewards", pin: "4444", label: "Reward tablet" },
});
const pinLogin = await call("/api/client/pin-login", { method: "POST", body: { id: pin.json?.entry?.id, pin: "4444" } });
check("PIN login for unbought product fails", pinLogin.status !== 200 || !pinLogin.json?.token, JSON.stringify(pinLogin.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
