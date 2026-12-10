#!/usr/bin/env node
/**
 * Mirror the live store into a local SQLite database.
 *
 * Netlify functions cannot keep a local file, so the deployed app writes to
 * Blobs. This script pulls every key back over the admin-only export endpoint
 * and writes it into `server/.data/silveri.db` — one queryable database on this
 * machine with businesses, events, feedback, queues, media refs and short codes.
 *
 *   npm run mirror                 # default site + default DB
 *   npm run mirror -- --db D:\backups\silveri.db
 *   npm run mirror -- --prune      # also drop local keys the site no longer has
 *   npm run mirror -- --dry        # show what would be copied, write nothing
 *
 * The admin password comes from `--password`, then `ADMIN_PASSWORD` in the
 * environment, then the local admin note file. It is never printed.
 */
import fs from "node:fs";
import path from "node:path";

const DEFAULT_URL = "https://silveri-connect.netlify.app";
const NOTE_FILES = [
  path.join(process.env.USERPROFILE || process.env.HOME || ".", ".agent-config", "silveri-connect-admin.txt"),
  path.join(process.cwd(), ".admin-password.txt"),
];

function arg(name, fallback = "") {
  const index = process.argv.indexOf(`--${name}`);
  if (index === -1) return fallback;
  const value = process.argv[index + 1];
  return value && !value.startsWith("--") ? value : true;
}

function flag(name) {
  return process.argv.includes(`--${name}`);
}

function readPassword() {
  const fromArg = arg("password", "");
  if (fromArg && fromArg !== true) return String(fromArg);
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  for (const file of NOTE_FILES) {
    try {
      const match = fs.readFileSync(file, "utf8").match(/Admin password:\s*(\S+)/i);
      if (match) return match[1];
    } catch {
      /* try the next file */
    }
  }
  return "";
}

const baseUrl = String(arg("url", process.env.SILVERI_URL || DEFAULT_URL)).replace(/\/+$/, "");
const dbPath = path.resolve(String(arg("db", path.join("server", ".data", "silveri.db"))));
const prefix = String(arg("prefix", ""));
const prune = flag("prune");
const dry = flag("dry");

const password = readPassword();
if (!password) {
  console.error(
    "No admin password. Set ADMIN_PASSWORD, or pass --password, or keep the note file at ~/.agent-config/silveri-connect-admin.txt."
  );
  process.exit(1);
}

async function api(pathname, init = {}) {
  const res = await fetch(`${baseUrl}${pathname}`, init);
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  if (!res.ok) {
    throw new Error(`${pathname} failed (${res.status}): ${json?.error || json?.raw || "unknown error"}`);
  }
  return json;
}

const login = await api("/api/admin/login", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ password }),
});
if (!login?.token) {
  console.error("Login failed.");
  process.exit(1);
}
console.log(`Mirroring ${baseUrl} -> ${dbPath}${dry ? " (dry run)" : ""}`);

const items = [];
let cursor = 0;
let total = 0;
for (let page = 0; page < 500; page += 1) {
  const query = new URLSearchParams({ limit: "500", cursor: String(cursor) });
  if (prefix) query.set("prefix", prefix);
  const result = await api(`/api/admin/export?${query.toString()}`, {
    headers: { Authorization: `Bearer ${login.token}` },
  });
  total = result.total;
  items.push(...(result.items || []));
  if (result.nextCursor == null) break;
  cursor = result.nextCursor;
  process.stdout.write(`\r  fetched ${items.length}/${total}`);
}
process.stdout.write("\n");

const counts = {};
for (const item of items) {
  const family = item.key.includes("/") ? item.key.slice(0, item.key.indexOf("/")) : item.key;
  counts[family] = (counts[family] || 0) + 1;
}
console.log(`Fetched ${items.length} keys:`, counts);

if (dry) {
  console.log("Dry run — nothing written.");
  process.exit(0);
}

// Write through the app's own store layer so the schema stays in one place.
process.env.STORE_DRIVER = "sqlite";
process.env.LOCAL_DB_FILE = dbPath;
delete process.env.LOCAL_STORE_FILE;
delete process.env.NETLIFY;
delete process.env.NETLIFY_BLOBS_CONTEXT;
delete process.env.AWS_LAMBDA_FUNCTION_NAME;

const store = await import("../server/store.js");

let written = 0;
for (const item of items) {
  // eslint-disable-next-line no-await-in-loop
  await store.dbSet(item.key, item.value);
  written += 1;
  if (written % 200 === 0) process.stdout.write(`\r  wrote ${written}/${items.length}`);
}
process.stdout.write(`\r  wrote ${written}/${items.length}\n`);

let removed = 0;
if (prune) {
  const remote = new Set(items.map((item) => item.key));
  for (const key of await store.dbList(prefix)) {
    if (remote.has(key)) continue;
    // eslint-disable-next-line no-await-in-loop
    await store.dbDel(key);
    removed += 1;
  }
}

const summary = await store.dbSummary();
console.log(`Local database: ${summary.location}`);
console.log(`Keys now: ${summary.total}`, summary.counts);
if (prune) console.log(`Removed ${removed} key(s) that the site no longer has.`);
