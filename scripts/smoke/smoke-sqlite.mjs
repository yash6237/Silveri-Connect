// Proves the SQLite driver: one connection, one legacy import, no lost writes.
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-db-"));
const legacy = path.join(dir, "app-store.json");
const dbFile = path.join(dir, "silveri.db");

fs.writeFileSync(
  legacy,
  JSON.stringify({
    "rest/a": { id: "a", name: "Alpha" },
    "rest/b": { id: "b", name: "Beta" },
    "ev/a~1~rate~5~none~x": { type: "rate" },
  })
);

process.env.STORE_DRIVER = "sqlite";
process.env.LOCAL_STORE_FILE = legacy;
process.env.LOCAL_DB_FILE = dbFile;

const store = await import("../../server/store.js");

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

// Concurrent first reads must not double-import or lose keys.
const [all, again, one] = await Promise.all([store.dbList(""), store.dbList(""), store.dbGet("rest/a")]);
check("driver is sqlite", store.storageDriver() === "sqlite", store.storageDriver());
check("legacy keys imported once", all.length === 3 && again.length === 3, `${all.length}/${again.length}`);
check("get returns the document", one?.name === "Alpha", JSON.stringify(one));
check("legacy file renamed, not deleted", fs.existsSync(`${legacy}.imported`) && !fs.existsSync(legacy));

await store.dbSet("rest/c", { id: "c", name: "Gamma" });
await store.dbSet("rest/c", { id: "c", name: "Gamma 2" });
const c = await store.dbGet("rest/c");
check("upsert keeps one row", c?.name === "Gamma 2" && (await store.dbList("rest/")).length === 3, JSON.stringify(c));

const prefix = await store.dbList("ev/");
check("prefix listing works", prefix.length === 1 && prefix[0].startsWith("ev/a~"), JSON.stringify(prefix));

// A prefix full of LIKE wildcards must not match other keys.
await store.dbSet("weird/100%_x", { ok: true });
const weird = await store.dbList("weird/100%");
check("LIKE wildcards are escaped", weird.length === 1, JSON.stringify(weird));

await store.dbDel("rest/b");
check("delete removes one key", (await store.dbList("rest/")).length === 2);
check("deleted key reads null", (await store.dbGet("rest/b")) === null);

const summary = await store.dbSummary();
check(
  "summary counts families",
  summary.total === 4 && summary.counts.rest === 2 && summary.counts.ev === 1 && summary.counts.weird === 1,
  JSON.stringify(summary)
);

// Re-open as a brand-new process would: same file, same rows, no re-import.
const { DatabaseSync } = await import("node:sqlite");
const raw = new DatabaseSync(dbFile);
const rows = raw.prepare("select count(*) as n from kv").get();
check("rows are on disk, not in memory", Number(rows.n) === 4, String(rows.n));
check("updated_at is set", Boolean(raw.prepare("select updated_at from kv limit 1").get().updated_at));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
