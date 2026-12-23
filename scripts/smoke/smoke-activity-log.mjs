// Activity log: filters run before paging (a busy module never hides a quiet
// one), older entries stay listed, and edits record before → after values.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra ? ` — ${extra}` : ""}`);
}

/* ---------------------------- Log on its own file --------------------------- */
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-activity-"));
process.env.STORE_DRIVER = "sqlite";
process.env.LOCAL_DB_FILE = path.join(dir, "activity.db");
const { dbSet } = await import("../../server/store.js");
const { logActivity, queryActivity, runAsActor } = await import("../../server/activity.js");

const legacyTs = Date.now() - 60_000;
await dbSet(`activity/${String(legacyTs).padStart(15, "0")}~abcd1234`, {
  id: "legacy",
  type: "review_texts",
  businessId: "rest_old",
  actorId: "admin",
  actorRole: "client",
  message: "Old entry",
  meta: {},
  createdAt: new Date(legacyTs).toISOString(),
});
await logActivity({ type: "review_texts", businessId: "rest_a", message: "Quiet entry" });
for (let i = 0; i < 250; i += 1) {
  // eslint-disable-next-line no-await-in-loop
  await logActivity({ type: "queue_join", businessId: "rest_b", actorRole: "customer", message: `Join ${i}` });
}
const review = await queryActivity({ module: "review" });
check("quiet module survives 250 newer rows", review.total === 2, String(review.total));
check("entry without the new key parts is still listed", review.rows.some((row) => row.message === "Old entry"));
check("older role names are normalised", review.rows.find((row) => row.message === "Old entry")?.actorRole === "assistant");
const pageTwo = await queryActivity({ module: "queue", page: 3, pageSize: 100 });
check("paging keeps the full total", pageTwo.total === 250 && pageTwo.rows.length === 50, `${pageTwo.total}/${pageTwo.rows.length}`);
const both = await queryActivity({ businessIds: ["rest_a", "rest_old"] });
check("several businesses can be selected", both.total === 2);
check("role filter", (await queryActivity({ role: "customer" })).total === 250);
check("date filter", (await queryActivity({ to: "2020-01-01" })).total === 0);
await runAsActor({ role: "admin", id: "staff@example.test", approved: true }, () =>
  runAsActor({ role: "super_admin", id: "boss@example.test" }, () => logActivity({ type: "menu_save" }))
);
const approved = (await queryActivity({ module: "menu" })).rows[0];
check("approved change keeps the admin who asked", approved?.actorId === "staff@example.test" && approved?.meta?.approvedBy === "super_admin");

/* ------------------------------- Through the API ---------------------------- */
async function call(url, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${url}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const stamp = Date.now().toString(36);
const email = `activity-${stamp}@example.test`;
const token = (await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } })).json?.token;
const store = (
  await call("/api/admin/restaurants", {
    method: "POST",
    token,
    body: {
      name: `Activity ${stamp}`,
      storeCode: `act${stamp.slice(-6)}`,
      type: "restaurant",
      googleUrl: "https://maps.example.com/activity",
      ownerEmail: email,
      ownerPassword: "secret123",
      modules: { review: true, menu: true, queue: true },
      plan: "1m",
    },
  })
).json?.restaurant;
const owner = (await call("/api/owner/login", { method: "POST", body: { email, password: "secret123" } })).json?.token;
check("store and owner session ready", Boolean(store?.id && owner));

const log = async (module) =>
  (await call(`/api/admin/activity?module=${module}&businessIds=${store.id}&pageSize=50`, { token })).json;
const menu = (price, name = "Biryani") => ({
  sections: [{ id: "sec_1", name, items: [{ id: "itm_1", name: "Veg Biryani", price, active: true }] }],
});
await call("/api/owner/menu", { method: "PUT", token: owner, body: menu("180") });
await call("/api/owner/menu", { method: "PUT", token: owner, body: menu("200", "Rice") });
const menuRow = (await log("menu"))?.activity?.[0];
check("row carries the business name", menuRow?.businessName === store.name, menuRow?.businessName);
check("owner is recorded as owner", menuRow?.actorRole === "owner" && menuRow?.actorId === email);
check(
  "menu price shows before and after, nothing else",
  JSON.stringify(menuRow?.changes) ===
    JSON.stringify([
      { field: "Category name", before: "Biryani", after: "Rice" },
      { field: "Veg Biryani (price)", before: "180", after: "200" },
    ]),
  JSON.stringify(menuRow?.changes)
);

const texts = (await call("/api/owner/review-texts", { token: owner })).json?.texts;
const edited = { ...texts, 5: ["Lovely place, will be back.", ...(texts?.["5"] || []).slice(1)] };
await call("/api/owner/review-texts", { method: "PUT", token: owner, body: { texts: edited } });
const textRow = (await log("review"))?.activity?.[0];
check(
  "owner review text edit is logged once with old and new text",
  textRow?.changes?.length === 1 && textRow.changes[0].after === "Lovely place, will be back." && Boolean(textRow.changes[0].before),
  JSON.stringify(textRow?.changes)
);

await call("/api/owner/profile", { method: "PATCH", token: owner, body: { phone: "9876543210", city: "Pune" } });
const all = (await call(`/api/admin/activity?businessIds=${store.id}&pageSize=50`, { token })).json?.activity || [];
const profile = all.find((row) => row.type === "business_updated");
check("profile edit lists the changed fields only", profile?.changes?.map((change) => change.field).sort().join() === "City,Phone", JSON.stringify(profile?.changes));
check("phone number is masked in the log", !JSON.stringify(all).includes("9876543210"));

await call(`/api/admin/restaurants/${store.id}`, { method: "PATCH", token, body: { amount: 555 } });
const plan = (await log("plan"))?.activity?.find((row) => row.type === "plan_changed");
check(
  "admin plan edit shows the old and new amount as super admin",
  plan?.actorRole === "super_admin" && plan?.changes?.some((change) => change.field === "Amount" && change.after === "555"),
  JSON.stringify(plan)
);
const history = (await call("/api/owner/activity", { token: owner })).json?.activity || [];
check("owner history shows changes but no actor id", history.some((row) => row.changes?.length) && !history.some((row) => "actorId" in row));
check("log is closed to owners", (await call("/api/admin/activity", { token: owner })).status === 401);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
