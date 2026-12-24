import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Tiny document store with three interchangeable drivers.
 *
 * - `blobs`  — Netlify Blobs. The only driver that survives a deploy, so it is
 *              the automatic choice inside a Netlify function.
 * - `sqlite` — a real local database file (Node's built-in `node:sqlite`). This
 *              is what `npm run server` uses, so everything the app writes is
 *              in one queryable `silveri.db` instead of a JSON blob.
 * - `json`   — the original single-file store, kept for old scripts and for
 *              anyone who sets `LOCAL_STORE_FILE`.
 *
 * Pick one explicitly with `STORE_DRIVER=sqlite|json|blobs`. With nothing set:
 * Blobs on Netlify, JSON when `LOCAL_STORE_FILE` is set, SQLite otherwise.
 *
 * Concurrency note: Netlify Blobs has no atomic increment and is eventually
 * consistent, so anything that must be counted is appended as its own key (see
 * `server/events.js`) instead of read-modify-writing one shared document.
 */

const STORE_NAME = "silveri-app";
const TABLE = "kv";

const USE_BLOBS = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY_BLOBS_CONTEXT
);

const DRIVER_ENV = String(process.env.STORE_DRIVER || "").toLowerCase();
const DRIVER = ["blobs", "sqlite", "json"].includes(DRIVER_ENV)
  ? DRIVER_ENV
  : USE_BLOBS
    ? "blobs"
    : process.env.LOCAL_STORE_FILE
      ? "json"
      : "sqlite";

/**
 * Do NOT cache the store in Lambda compatibility mode: the client is bound to
 * the invocation context set by `connectLambda(event)`, so a cached instance
 * from a previous invocation can read stale/failed data (silent 404s).
 *
 * Default (eventual) consistency on purpose: strong consistency is not
 * available in every Lambda-compatibility environment (it throws
 * `BlobsConsistencyError`). Append-only keys make a stale read harmless.
 */
async function getBlobs() {
  if (!USE_BLOBS) return null;
  const mod = await import("@netlify/blobs");
  return mod.getStore(STORE_NAME);
}

const LEGACY_FILE_PATH =
  process.env.LOCAL_STORE_FILE || path.join(process.cwd(), "server", ".data", "app-store.json");
const DB_PATH =
  process.env.LOCAL_DB_FILE || path.join(process.cwd(), "server", ".data", "silveri.db");

/* ------------------------------------------------------------------ */
/* JSON driver (legacy)                                                */
/* ------------------------------------------------------------------ */

let fileCache = null;

async function loadFile() {
  if (fileCache) return fileCache;
  try {
    fileCache = JSON.parse(await fs.readFile(LEGACY_FILE_PATH, "utf8"));
  } catch {
    fileCache = {};
  }
  return fileCache;
}

async function saveFile() {
  await fs.mkdir(path.dirname(LEGACY_FILE_PATH), { recursive: true });
  await fs.writeFile(LEGACY_FILE_PATH, JSON.stringify(fileCache, null, 2), "utf8");
}

/* ------------------------------------------------------------------ */
/* SQLite driver                                                       */
/* ------------------------------------------------------------------ */

let sqliteDb = null;
let sqliteOpening = null;

/**
 * `node:sqlite` is synchronous, which is exactly right here: a single write is
 * a single statement, and the app never needs a transaction that spans awaits.
 * One connection stays open for the process lifetime, and the opening call is
 * single-flight so two simultaneous requests cannot both import the old file.
 */
async function getSqlite() {
  if (sqliteDb) return sqliteDb;
  if (!sqliteOpening) {
    sqliteOpening = (async () => {
      const { DatabaseSync } = await import("node:sqlite");
      await fs.mkdir(path.dirname(DB_PATH), { recursive: true });
      const db = new DatabaseSync(DB_PATH);
      db.exec(
        `CREATE TABLE IF NOT EXISTS ${TABLE} (
           key TEXT PRIMARY KEY,
           value TEXT NOT NULL,
           updated_at TEXT NOT NULL
         )`
      );
      await importLegacyJson(db);
      sqliteDb = db;
      return db;
    })().catch((err) => {
      sqliteOpening = null;
      throw err;
    });
  }
  return sqliteOpening;
}

/**
 * The JSON file was the local store before this table existed. On the first
 * open of an empty database, import it once and rename the file so a later
 * delete of the DB can never resurrect months-old documents on top of new ones.
 */
async function importLegacyJson(db) {
  const row = db.prepare(`SELECT COUNT(*) AS n FROM ${TABLE}`).get();
  if (Number(row?.n) > 0) return;
  let raw;
  try {
    raw = JSON.parse(await fs.readFile(LEGACY_FILE_PATH, "utf8"));
  } catch {
    return;
  }
  const entries = Object.entries(raw).filter(([key]) => typeof key === "string");
  if (entries.length === 0) return;

  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT INTO ${TABLE} (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
  );
  db.exec("BEGIN");
  try {
    for (const [key, value] of entries) insert.run(key, JSON.stringify(value), now);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  await fs.rename(LEGACY_FILE_PATH, `${LEGACY_FILE_PATH}.imported`).catch(() => {});
  console.log(`[db] imported ${entries.length} keys from the old JSON store into ${DB_PATH}`);
}

/** LIKE has wildcards, so a prefix that contains % or _ must be escaped. */
function likePattern(prefix) {
  return `${String(prefix).replace(/[\\%_]/g, (char) => `\\${char}`)}%`;
}

/* ------------------------------------------------------------------ */
/* Public API                                                          */
/* ------------------------------------------------------------------ */

export function storageDriver() {
  return DRIVER;
}

export function storageLocation() {
  if (DRIVER === "blobs") return STORE_NAME;
  return DRIVER === "sqlite" ? DB_PATH : LEGACY_FILE_PATH;
}

export async function dbGet(key) {
  if (DRIVER === "blobs") {
    const blobs = await getBlobs();
    if (blobs) {
      try {
        return await blobs.get(key, { type: "json" });
      } catch (err) {
        console.warn(`[db] read failed for ${key}: ${err?.message || err}`);
        return null;
      }
    }
    return null;
  }
  if (DRIVER === "sqlite") {
    const db = await getSqlite();
    const row = db.prepare(`SELECT value FROM ${TABLE} WHERE key = ?`).get(key);
    if (!row) return null;
    try {
      return JSON.parse(row.value);
    } catch {
      return null;
    }
  }
  const data = await loadFile();
  return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
}

const READS_AT_ONCE = 40;

/** Runs `work` for every item, a few at a time, and keeps the order. */
export async function mapLimit(items, work, limit = READS_AT_ONCE) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await work(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/**
 * Values for many keys, in the same order; a missing key gives null. On the
 * live site every read is a network call, so reading them one by one is what
 * makes a page slow.
 */
export function dbGetAll(keys) {
  return mapLimit(keys, dbGet);
}

export async function dbSet(key, value) {
  if (DRIVER === "blobs") {
    const blobs = await getBlobs();
    if (blobs) {
      await blobs.setJSON(key, value);
      return;
    }
    return;
  }
  if (DRIVER === "sqlite") {
    const db = await getSqlite();
    db.prepare(
      `INSERT INTO ${TABLE} (key, value, updated_at) VALUES (?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`
    ).run(key, JSON.stringify(value), new Date().toISOString());
    return;
  }
  const data = await loadFile();
  data[key] = value;
  await saveFile();
}

export async function dbDel(key) {
  if (DRIVER === "blobs") {
    const blobs = await getBlobs();
    if (blobs) {
      try {
        await blobs.delete(key);
      } catch {
        /* ignore */
      }
    }
    return;
  }
  if (DRIVER === "sqlite") {
    const db = await getSqlite();
    db.prepare(`DELETE FROM ${TABLE} WHERE key = ?`).run(key);
    return;
  }
  const data = await loadFile();
  delete data[key];
  await saveFile();
}

export async function dbList(prefix) {
  if (DRIVER === "blobs") {
    const blobs = await getBlobs();
    if (!blobs) return [];
    const keys = [];
    for await (const page of blobs.list({ prefix, paginate: true })) {
      for (const blob of page.blobs) keys.push(blob.key);
    }
    return keys;
  }
  if (DRIVER === "sqlite") {
    const db = await getSqlite();
    const rows = db
      .prepare(`SELECT key FROM ${TABLE} WHERE key LIKE ? ESCAPE '\\' ORDER BY key`)
      .all(likePattern(prefix));
    return rows.map((row) => row.key);
  }
  const data = await loadFile();
  return Object.keys(data).filter((key) => key.startsWith(prefix));
}

/** Counts per top-level key family, for health checks and the mirror script. */
export async function dbSummary() {
  const keys = await dbList("");
  const counts = {};
  for (const key of keys) {
    const family = key.includes("/") ? key.slice(0, key.indexOf("/")) : key;
    counts[family] = (counts[family] || 0) + 1;
  }
  return { driver: DRIVER, location: storageLocation(), total: keys.length, counts };
}
