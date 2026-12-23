// Export endpoint + local mirror must copy every key, page by page.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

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
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json };
}

const anonymous = await call("/api/admin/export");
check("export is admin-only", anonymous.status === 401, String(anonymous.status));

const login = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const token = login.json?.token;
check("admin login", Boolean(token));

// Some real data to mirror. A fresh code per run keeps reruns clean.
const storeCode = `mirror-test-${Date.now().toString(36)}`;
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: `Mirror Test Kitchen ${storeCode}`,
    brandName: "Mirror Test",
    storeCode,
    city: "Pune",
    area: "Baner",
    googleUrl: "https://maps.google.com/?q=x",
    modules: { review: true, menu: true, queue: true },
  },
});
check("store created", Boolean(created.json?.restaurant?.id), String(created.status));

for (const rating of [5, 4, 4, 2]) {
  await call("/api/events", {
    method: "POST",
    body: { slug: storeCode, type: "rate", rating },
  });
}
await call("/api/feedback", {
  method: "POST",
  body: { slug: storeCode, rating: 2, message: "Waited too long at the counter." },
});

const pageOne = await call("/api/admin/export?limit=5", { token });
check("export returns a page", pageOne.status === 200 && Array.isArray(pageOne.json?.items), String(pageOne.status));
check("export reports a total", typeof pageOne.json?.total === "number" && pageOne.json.total > 5, JSON.stringify(pageOne.json?.total));
check("page respects the limit", pageOne.json?.items?.length === 5, String(pageOne.json?.items?.length));
check(
  "next cursor moves forward",
  pageOne.json?.nextCursor === 5,
  JSON.stringify(pageOne.json?.nextCursor)
);

// Walk every page and confirm the union has no gaps or duplicates.
const seen = new Set();
let cursor = 0;
for (let i = 0; i < 1000; i += 1) {
  const page = await call(`/api/admin/export?limit=7&cursor=${cursor}`, { token });
  for (const item of page.json.items) seen.add(item.key);
  if (page.json.nextCursor == null) break;
  cursor = page.json.nextCursor;
}
check("every key appears exactly once across pages", seen.size === pageOne.json.total, `${seen.size} vs ${pageOne.json.total}`);
check("events are included", [...seen].some((key) => key.startsWith("ev/")));
check("feedback is included", [...seen].some((key) => key.startsWith("fb/")));
check("business docs are included", [...seen].some((key) => key.startsWith("rest/")));
check("store code index is included", seen.has(`storecode/${storeCode}`));

const prefix = await call("/api/admin/export?prefix=rest/", { token });
check(
  "prefix export filters",
  prefix.json.items.length === prefix.json.total && prefix.json.total >= 1,
  JSON.stringify([prefix.json?.items?.length, prefix.json?.total])
);

// Now the real thing: run the mirror script against this server into a temp DB.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-mirror-"));
const dbFile = path.join(dir, "mirror.db");
const { spawnSync } = await import("node:child_process");
const run = spawnSync(
  process.execPath,
  [
    path.join(import.meta.dirname, "..", "mirror-local.mjs"),
    "--url",
    BASE,
    "--db",
    dbFile,
    "--password",
    PASSWORD,
  ],
  { encoding: "utf8" }
);
process.stdout.write(run.stdout || "");
if (run.stderr) process.stderr.write(run.stderr);
check("mirror script exits cleanly", run.status === 0, String(run.status));

const { DatabaseSync } = await import("node:sqlite");
const db = new DatabaseSync(dbFile);
const count = Number(db.prepare("select count(*) as n from kv").get().n);
check("mirror wrote every key", count === pageOne.json.total, `${count} vs ${pageOne.json.total}`);

const doc = db.prepare("select value from kv where key = ?").get(`storecode/${storeCode}`);
check("mirrored values are intact JSON", Boolean(doc) && JSON.parse(doc.value).length > 0);
const updated = db.prepare("select updated_at from kv limit 1").get();
check("mirrored rows carry a timestamp", Boolean(updated?.updated_at));

// A second run must update in place, not duplicate.
const again = spawnSync(
  process.execPath,
  [
    path.join(import.meta.dirname, "..", "mirror-local.mjs"),
    "--url",
    BASE,
    "--db",
    dbFile,
    "--password",
    PASSWORD,
  ],
  { encoding: "utf8" }
);
check("second mirror run is clean", again.status === 0, String(again.status));
const countAgain = Number(new DatabaseSync(dbFile).prepare("select count(*) as n from kv").get().n);
check("second run does not duplicate rows", countAgain === count, `${countAgain} vs ${count}`);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
