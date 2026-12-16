// Owner History + review categories: only the logged-in business is visible,
// queue/menu actions are recorded, and category reads follow the business type.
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
const ownerEmail = `history-${unique}@example.com`;
const ownerPassword = "secret123";
const createStore = (suffix, email) =>
  call("/api/admin/restaurants", {
    method: "POST",
    token,
    body: {
      name: `History ${suffix} ${unique}`,
      brandName: `History ${suffix}`,
      storeCode: `hist${suffix}${unique.slice(-6)}`,
      ownerEmail: email,
      ownerPassword,
      type: "restaurant",
      googleUrl: `https://maps.example.com/history-${suffix}`,
      modules: { review: true, menu: true, queue: true },
      plan: "1m",
    },
  });

const storeA = (await createStore("A", ownerEmail)).json?.restaurant;
const storeB = (await createStore("B", ownerEmail)).json?.restaurant;
const otherStore = (await createStore("C", `other-${unique}@example.com`)).json?.restaurant;
check("two stores created for one owner", Boolean(storeA?.id && storeB?.id && storeA.id !== storeB.id));
check("different owner store created", Boolean(otherStore?.id));

const login = await call("/api/auth/login", {
  method: "POST",
  body: { email: ownerEmail, password: ownerPassword },
});
const ownerToken = login.json?.token;
check("owner login", login.json?.role === "owner" && Boolean(ownerToken));

/* ------------------------------ Owner actions ------------------------------ */

const otp = await call(`/api/public/queue/${encodeURIComponent(storeA.slug)}/otp`, {
  method: "POST",
  body: { phone: "9876543210" },
});
const joined = await call(`/api/public/queue/${encodeURIComponent(storeA.slug)}/join`, {
  method: "POST",
  body: { name: "Guest A", phone: "9876543210", code: otp.json?.devCode },
});
check("public guest joined store A", joined.status === 201, String(joined.status));

const next = await call(`/api/owner/queue/next?biz=${encodeURIComponent(storeA.id)}`, {
  method: "POST",
  token: ownerToken,
});
check("owner called next token on store A", next.status === 200, String(next.status));

const menu = await call(`/api/owner/menu?biz=${encodeURIComponent(storeA.id)}`, {
  method: "PUT",
  token: ownerToken,
  body: { sections: [] },
});
check("owner published menu on store A", menu.status === 200, String(menu.status));

const walkIn = await call(`/api/owner/queue/add?biz=${encodeURIComponent(storeB.id)}`, {
  method: "POST",
  token: ownerToken,
  body: { name: "Walk-in B" },
});
check("walk-in added on store B", walkIn.status === 201, String(walkIn.status));

/* ------------------------------ History scoping ---------------------------- */

const historyA = await call(`/api/owner/activity?biz=${encodeURIComponent(storeA.id)}`, { token: ownerToken });
const activityA = historyA.json?.activity || [];
check("owner activity returns store A events", historyA.status === 200 && activityA.length >= 3, JSON.stringify(activityA));
check(
  "history records queue join, next token and menu publish",
  ["Guest joined queue", "Next token called", "Menu published"].every((text) =>
    activityA.some((row) => row.message.includes(text))
  ),
  JSON.stringify(activityA)
);
check("store A history hides store B event", !activityA.some((row) => row.message.includes("Walk-in added")));
check(
  "owner activity exposes no actor or meta fields",
  activityA.every((row) => !("actorId" in row) && !("meta" in row))
);

const historyB = await call(`/api/owner/activity?biz=${encodeURIComponent(storeB.id)}`, { token: ownerToken });
const activityB = historyB.json?.activity || [];
check("store B history shows its own walk-in", activityB.some((row) => row.message.includes("Walk-in added")));
check("store B history hides store A events", !activityB.some((row) => row.message.includes("Guest joined queue")));

const future = await call(
  `/api/owner/activity?biz=${encodeURIComponent(storeA.id)}&from=2099-01-01`,
  { token: ownerToken }
);
check("history date filter works", Array.isArray(future.json?.activity) && future.json.activity.length === 0);
const anonymous = await call(`/api/owner/activity?biz=${encodeURIComponent(storeA.id)}`);
check("owner activity requires a token", anonymous.status === 401, String(anonymous.status));
const crossOwner = await call(`/api/owner/activity?biz=${encodeURIComponent(otherStore.id)}`, {
  token: ownerToken,
});
check("owner cannot read another owner's history", crossOwner.status === 401, String(crossOwner.status));

/* ---------------------------- Review categories ---------------------------- */

const label = `Smoke Topic ${unique.slice(-5)}`;
const added = await call("/api/admin/review-categories", {
  method: "POST",
  token,
  body: { type: "restaurant", label },
});
const categoryId = added.json?.categories?.find((row) => row.label === label)?.id;
check("admin added a review category", Boolean(categoryId), JSON.stringify(added.json));
await call(`/api/admin/review-categories/${encodeURIComponent(categoryId)}`, {
  method: "PATCH",
  token,
  body: { type: "restaurant", active: false },
});

const categories = await call(`/api/owner/review-categories?biz=${encodeURIComponent(storeA.id)}`, {
  token: ownerToken,
});
check("owner categories load for own business type", categories.status === 200 && categories.json?.type === "restaurant");
check("owner categories include All and defaults", categories.json?.all === "All" && categories.json?.categories?.some((row) => row.label === "Food"));
check(
  "owner sees admin category state",
  categories.json?.categories?.some((row) => row.id === categoryId && row.active === false)
);
const categoryNoAuth = await call("/api/owner/review-categories");
check("owner categories require a token", categoryNoAuth.status === 401, String(categoryNoAuth.status));
const categoryCrossOwner = await call(`/api/owner/review-categories?biz=${encodeURIComponent(otherStore.id)}`, {
  token: ownerToken,
});
check("owner cannot read another owner's categories", categoryCrossOwner.status === 401, String(categoryCrossOwner.status));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
