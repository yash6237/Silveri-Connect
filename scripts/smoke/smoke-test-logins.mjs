// Local-only: admin-only test logins behind the /login panel. Proves the list
// needs an admin session, returns one row per public combo, and that both
// one-click paths (owner login + customer preview session) open only the
// combo's products for the seeded business.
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
  return { status: res.status, json, text };
}

const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: ADMIN_PASSWORD } })).json?.token;
check("admin login for test-logins suite", Boolean(adminToken));

// Unauthenticated callers must never see the credentials or combo catalogue.
const anon = await call("/api/admin/test-logins");
check("test logins require an admin session", anon.status === 401, String(anon.status));
check("anonymous response leaks no credentials", !anon.text.includes(OWNER_PASSWORD) && !anon.text.includes("example.test"));

// Earlier suites in run-all already seed a business for every client email;
// reuse the review one so this suite never creates a duplicate owner account.
const storeList = await call("/api/admin/restaurants", { token: adminToken });
const reviewBiz = (storeList.json?.restaurants || []).find(
  (b) => String(b.owner?.email || "").toLowerCase() === "client-review@example.test"
);
const businessId = reviewBiz?.id || "";
check("review preview business exists for the test email", Boolean(businessId), String(storeList.status));

const pin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "review", pin: "2101", label: "Preview review", expiryDays: null },
});
const pinId = pin.json?.entry?.id;
check("review PIN 2101 created", pin.status === 201 && Boolean(pinId), String(pin.status));

const listed = await call("/api/admin/test-logins", { token: adminToken });
const accounts = listed.json?.accounts || [];
const review = accounts.find((row) => row.id === "review");
const menu = accounts.find((row) => row.id === "menu");
check("ten plan rows are listed", listed.status === 200 && accounts.length === 10, String(accounts.length));
check(
  "seeded combo carries its business, pin id and email",
  review?.seeded === true &&
    review?.businessId === businessId &&
    review?.pinId === pinId &&
    review?.email === "client-review@example.test" &&
    review?.pin === "2101" &&
    Array.isArray(review?.products) &&
    review.products.join(",") === "review",
  JSON.stringify(review)
);
check("combo without a PIN is marked not seeded", menu?.seeded === false && menu?.pinId === "", JSON.stringify(menu));

// One-click client console: the same real owner login the page uses.
const owner = await call("/api/auth/login", { method: "POST", body: { email: review.email, password: review.password } });
check("client shortcut signs in as owner of the preview business", owner.status === 200 && owner.json?.role === "owner" && owner.json?.restaurantId === businessId);
const ent = await call("/api/owner/entitlements", { token: owner.json?.token });
check("client shortcut reaches exactly the bought products", ent.status === 200 && JSON.stringify(ent.json?.products) === JSON.stringify(["review"]), JSON.stringify(ent.json?.products));

// Staff code login also works with the code id shown on the panel.
const pinLogin = await call("/api/client/pin-login", { method: "POST", body: { id: pinId, pin: "2101" } });
check("4-digit code signs in with the review scope", pinLogin.status === 200 && pinLogin.json?.scope === "review" && JSON.stringify(pinLogin.json?.scopeProducts) === JSON.stringify(["review"]));

// One-click customer view: admin-only preview session for the same business.
const anonCustomer = await call("/api/admin/test-logins/customer-session", { method: "POST", body: { comboId: "review" } });
check("customer preview needs an admin session", anonCustomer.status === 401, String(anonCustomer.status));

const badCombo = await call("/api/admin/test-logins/customer-session", { method: "POST", token: adminToken, body: { comboId: "nope" } });
check("unknown combo is rejected", badCombo.status === 400, String(badCombo.status));

const session = await call("/api/admin/test-logins/customer-session", { method: "POST", token: adminToken, body: { comboId: "review" } });
check(
  "customer preview issues a session for the same business",
  session.status === 200 && Boolean(session.json?.token) && session.json?.businessId === businessId && session.json?.customerId,
  JSON.stringify({ status: session.status, businessId: session.json?.businessId })
);
const me = await call("/api/customer/session", { token: session.json?.token });
check("customer preview token is a real customer session", me.status === 200 && me.json?.customerId === session.json?.customerId, String(me.status));
const access = await call(`/api/customer/access?businessId=${encodeURIComponent(businessId)}`, { token: session.json?.token });
check(
  "customer preview sees only the combo's products",
  access.status === 200 && JSON.stringify(access.json?.products) === JSON.stringify(["review"]),
  JSON.stringify(access.json?.products)
);

// A second combo opens its own business, not the review one.
const menuSession = await call("/api/admin/test-logins/customer-session", { method: "POST", token: adminToken, body: { comboId: "menu" } });
check(
  "another combo opens its own business",
  menuSession.status === 200 && Boolean(menuSession.json?.businessId) && menuSession.json.businessId !== businessId,
  JSON.stringify({ status: menuSession.status, businessId: menuSession.json?.businessId })
);
const menuAccess = menuSession.json?.businessId
  ? await call(`/api/customer/access?businessId=${encodeURIComponent(menuSession.json.businessId)}`, { token: menuSession.json?.token })
  : { status: 0, json: {} };
check(
  "menu customer preview sees only the menu product",
  menuAccess.status === 200 && JSON.stringify(menuAccess.json?.products) === JSON.stringify(["menu"]),
  JSON.stringify(menuAccess.json?.products)
);

// Built-in preview accounts are protected from "Generate test credentials",
// and an overwritten preview login can be repaired to its fixed test combo.
const protectedSeed = await call("/api/admin/seed-credentials", {
  method: "POST",
  token: adminToken,
  body: { businessId },
});
check(
  "built-in preview account cannot have its owner login regenerated",
  protectedSeed.status === 409 && /built-in preview/i.test(protectedSeed.json?.error || ""),
  JSON.stringify(protectedSeed.json)
);

const anonRestore = await call("/api/admin/test-logins/all/restore-owner", { method: "POST" });
check("preview login restore requires admin", anonRestore.status === 401, String(anonRestore.status));

const overwritten = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: "Preview - All four products",
    storeCode: "preview-all",
    ownerEmail: "client765186@example.test",
    ownerPassword: "OldPreviewPass123",
    googleUrl: "https://g.page/r/preview-all",
    modules: { review: true, menu: true, queue: true, rewards: true },
  },
});
const overwrittenId = overwritten.json?.restaurant?.id || "";
check("preview-all business created with overwritten owner", overwritten.status === 201 && Boolean(overwrittenId), JSON.stringify(overwritten.json));
const allPin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId: overwrittenId, scope: "all", pin: "2110", label: "Preview all", expiryDays: null },
});
const allPinId = allPin.json?.entry?.id || "";
check("preview-all PIN 2110 created", allPin.status === 201 && Boolean(allPinId), JSON.stringify(allPin.json));

const beforeRestore = await call("/api/admin/test-logins", { token: adminToken });
const allBefore = (beforeRestore.json?.accounts || []).find((row) => row.id === "all");
check("all-four row is unseeded while owner email is overwritten", allBefore?.seeded === false, JSON.stringify(allBefore));

const restored = await call("/api/admin/test-logins/all/restore-owner", { method: "POST", token: adminToken });
check(
  "restore repairs the preview owner email",
  restored.status === 200 && restored.json?.email === "client-all@example.test" && restored.json?.businessId === overwrittenId,
  JSON.stringify(restored.json)
);

const oldLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: "client765186@example.test", password: "OldPreviewPass123" },
});
check("old overwritten preview login no longer works", oldLogin.status === 401, String(oldLogin.status));

const restoredLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: "client-all@example.test", password: OWNER_PASSWORD },
});
const restoredStoreIds = (restoredLogin.json?.stores || []).map((store) => store.id);
check(
  "restored preview login signs in as owner of the preview business",
  restoredLogin.status === 200 &&
    restoredLogin.json?.role === "owner" &&
    (restoredLogin.json?.restaurantId === overwrittenId || restoredStoreIds.includes(overwrittenId)),
  JSON.stringify(restoredLogin.json)
);
const restoredRole = await call("/api/auth/role?email=client-all@example.test");
check("restored email previews as owner", restoredRole.status === 200 && restoredRole.json?.role === "owner", JSON.stringify(restoredRole.json));

const afterRestore = await call("/api/admin/test-logins", { token: adminToken });
const allAfter = (afterRestore.json?.accounts || []).find((row) => row.id === "all");
check(
  "all-four row is seeded again with its PIN",
  allAfter?.seeded === true && allAfter?.businessId === overwrittenId && allAfter?.pinId === allPinId,
  JSON.stringify(allAfter)
);

const protectedRestoredSeed = await call("/api/admin/seed-credentials", {
  method: "POST",
  token: adminToken,
  body: { businessId: overwrittenId },
});
check(
  "restored preview account is still protected from regeneration",
  protectedRestoredSeed.status === 409,
  JSON.stringify(protectedRestoredSeed.json)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
