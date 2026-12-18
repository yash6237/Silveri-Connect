// Admin plan editor + linked businesses: grouped owners can be edited by an
// explicit subset, bulk changes are validated, and owners cannot use the route.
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
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

const admin = await call("/api/auth/login", {
  method: "POST",
  body: { password: PASSWORD },
});
const token = admin.json?.token;
check("admin login", Boolean(token));

const unique = Date.now().toString(36);
const sharedEmail = `linked-${unique}@example.com`;
const sharedPhone = `9${unique.slice(-9).replace(/\D/g, "").padEnd(9, "7")}`;
const ownerPassword = "secret123";

function createStore(label, email, phone) {
  return call("/api/admin/restaurants", {
    method: "POST",
    token,
    body: {
      name: `Linked ${label} ${unique}`,
      brandName: `Linked ${label}`,
      storeCode: `lnk${label.toLowerCase()}${unique.slice(-6)}`,
      ownerEmail: email,
      ownerPassword,
      ownerName: `Owner ${label}`,
      phone,
      type: "restaurant",
      googleUrl: `https://maps.example.com/linked-${label}`,
      modules: { review: true, menu: true, queue: true },
      plan: "1m",
    },
  });
}

/* A and B share an email; A and C share a phone; D is unrelated. */
const storeA = (await createStore("A", sharedEmail, sharedPhone)).json?.restaurant;
const storeB = (
  await createStore("B", sharedEmail, `8${sharedPhone.slice(1)}`)
).json?.restaurant;
const storeC = (await createStore("C", `other-${unique}@example.com`, sharedPhone)).json?.restaurant;
const storeD = (
  await createStore("D", `solo-${unique}@example.com`, `7${sharedPhone.slice(1)}`)
).json?.restaurant;
check(
  "four linked/unlinked stores created",
  [storeA, storeB, storeC, storeD].every((row) => Boolean(row?.id))
);

const listed = await call("/api/admin/restaurants", { token });
const byId = new Map((listed.json?.restaurants || []).map((row) => [row.id, row]));
check(
  "business list carries owner email and phone for grouping",
  Boolean(byId.get(storeA.id)?.owner?.email && byId.get(storeA.id)?.phone) &&
    Boolean(byId.get(storeB.id)?.owner?.email && byId.get(storeC.id)?.phone)
);

const ownerLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: sharedEmail, password: ownerPassword },
});
const ownerToken = ownerLogin.json?.token;
check("owner of two stores logs in", ownerLogin.json?.role === "owner" && Boolean(ownerToken));

/* ------------------------------ Bulk plan -------------------------------- */

const startDate = "2026-12-16";
const bulkPlan = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: {
    ids: [storeA.id, storeB.id],
    patch: { plan: "3m", amount: 499, startDate, endDate: "2027-03-16" },
  },
});
check("bulk plan update accepts two businesses", bulkPlan.status === 200, String(bulkPlan.status));
check(
  "bulk plan update reports both as changed",
  bulkPlan.json?.updated === 2 && bulkPlan.json?.failed === 0,
  JSON.stringify(bulkPlan.json)
);

for (const [label, store] of [
  ["A", storeA],
  ["B", storeB],
]) {
  // eslint-disable-next-line no-await-in-loop
  const detail = await call(`/api/admin/restaurants/${encodeURIComponent(store.id)}/payments`, {
    token,
  });
  check(
    `store ${label} plan changed to 3m`,
    detail.json?.subscription?.plan === "3m" && detail.json?.subscription?.amount === 499,
    JSON.stringify(detail.json?.subscription)
  );
}
const duplicateIds = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: { ids: [storeC.id, storeC.id], patch: { status: "active" } },
});
check(
  "a repeated id is applied only once",
  duplicateIds.json?.updated === 1,
  JSON.stringify(duplicateIds.json)
);

const untouchedC = await call(
  `/api/admin/restaurants/${encodeURIComponent(storeC.id)}/payments`,
  { token }
);
check(
  "unselected store keeps its old plan",
  untouchedC.json?.subscription?.plan === "1m",
  JSON.stringify(untouchedC.json?.subscription)
);

/* ---------------------------- Rewards module ----------------------------- */

const rewardsBulk = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: {
    ids: [storeA.id],
    patch: {
      modules: { rewards: true },
      features: ["review", "menu", "queue", "rewards"],
    },
  },
});
check(
  "bulk modules accepts rewards",
  rewardsBulk.status === 200 && rewardsBulk.json?.updated === 1,
  JSON.stringify(rewardsBulk.json)
);
const afterRewards = await call("/api/admin/restaurants", { token });
const rewardsById = new Map((afterRewards.json?.restaurants || []).map((row) => [row.id, row]));
const rewarded = rewardsById.get(storeA.id);
check(
  "rewards module and feature persist on the selected store",
  rewarded?.modules?.rewards === true && (rewarded?.features || []).includes("rewards"),
  JSON.stringify({ modules: rewarded?.modules, features: rewarded?.features })
);
check(
  "sibling store keeps rewards off",
  rewardsById.get(storeB.id)?.modules?.rewards !== true,
  JSON.stringify(rewardsById.get(storeB.id)?.modules)
);

/* --------------------------- Selective disable --------------------------- */

const disableB = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: { ids: [storeB.id], patch: { status: "disabled" } },
});
check("one linked store can be disabled alone", disableB.json?.updated === 1);
const afterDisable = await call("/api/admin/restaurants", { token });
const statuses = new Map(
  (afterDisable.json?.restaurants || []).map((row) => [row.id, row.status])
);
check("disabled store is disabled", statuses.get(storeB.id) === "disabled");
check("sibling store stays active", statuses.get(storeA.id) === "active");

/* ------------------------------ Validation ------------------------------- */

const partial = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: { ids: [storeC.id, "rest_missing"], patch: { status: "active" } },
});
check(
  "unknown id fails only that row",
  partial.json?.updated === 1 && partial.json?.failed === 1,
  JSON.stringify(partial.json)
);

const emptyPatch = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: { ids: [storeD.id], patch: {} },
});
check("empty patch is rejected", emptyPatch.status === 400, String(emptyPatch.status));

const badPlan = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token,
  body: { ids: [storeD.id], patch: { plan: "not-a-plan" } },
});
check(
  "unknown catalogue plan is rejected per row",
  badPlan.status === 200 && badPlan.json?.failed === 1,
  JSON.stringify(badPlan.json)
);

const noAuth = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  body: { ids: [storeD.id], patch: { status: "disabled" } },
});
check("bulk edit requires admin token", noAuth.status === 401, String(noAuth.status));

const ownerForbidden = await call("/api/admin/restaurants/bulk", {
  method: "POST",
  token: ownerToken,
  body: { ids: [storeD.id], patch: { status: "disabled" } },
});
check("owner token cannot bulk edit", ownerForbidden.status === 401, String(ownerForbidden.status));

const activity = await call("/api/admin/activity?limit=50", { token });
check(
  "bulk edit is written to admin activity",
  (activity.json?.activity || []).some((row) =>
    String(row.message || "").includes("Bulk business update")
  )
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
