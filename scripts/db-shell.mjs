#!/usr/bin/env node
/**
 * Small SQL console for the local database.
 *
 *   npm run db                                  # first 20 keys
 *   npm run db -- "select key, updated_at from kv order by updated_at desc limit 10"
 *   npm run db -- "select count(*) from kv where key like 'ev/%'"
 *
 * Read-only by default would be limiting for an owner's own machine, so writes
 * are allowed — but the script asks for `--write` before running anything that
 * is not a plain select/pragma.
 */
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const dbPath = path.resolve(process.env.LOCAL_DB_FILE || "server/.data/silveri.db");
const args = process.argv.slice(2);
const allowWrite = args.includes("--write");
const sql = args.filter((item) => item !== "--write").join(" ").trim() || "select key from kv order by key limit 20";

if (!/^\s*(select|pragma|with)\b/i.test(sql) && !allowWrite) {
  console.error("Only select/pragma/with statements run without --write.");
  process.exit(1);
}

const db = new DatabaseSync(dbPath, { readOnly: !allowWrite });
const statement = db.prepare(sql);
const rows = /^\s*(select|pragma|with)\b/i.test(sql) ? statement.all() : (statement.run(), []);
console.log(`-- ${dbPath}`);
if (rows.length) console.table(rows.slice(0, 200));
else console.log("No rows.");
