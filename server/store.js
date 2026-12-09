import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Tiny document store.
 * - On Netlify (Functions) it uses Netlify Blobs.
 * - Locally (Express) it persists to a JSON file so `npm run dev:all` works.
 *
 * Concurrency note: Netlify Blobs has no atomic increment and is eventually
 * consistent, so anything that must be counted is appended as its own key (see
 * `server/events.js`) instead of read-modify-writing one shared document.
 */

const STORE_NAME = "silveri-app";

const USE_BLOBS = Boolean(
  process.env.NETLIFY ||
    process.env.AWS_LAMBDA_FUNCTION_NAME ||
    process.env.NETLIFY_BLOBS_CONTEXT
);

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

const FILE_PATH =
  process.env.LOCAL_STORE_FILE ||
  path.join(process.cwd(), "server", ".data", "app-store.json");

let fileCache = null;

async function loadFile() {
  if (fileCache) return fileCache;
  try {
    fileCache = JSON.parse(await fs.readFile(FILE_PATH, "utf8"));
  } catch {
    fileCache = {};
  }
  return fileCache;
}

async function saveFile() {
  await fs.mkdir(path.dirname(FILE_PATH), { recursive: true });
  await fs.writeFile(FILE_PATH, JSON.stringify(fileCache, null, 2), "utf8");
}

export async function dbGet(key) {
  const blobs = await getBlobs();
  if (blobs) {
    try {
      return await blobs.get(key, { type: "json" });
    } catch (err) {
      console.warn(`[db] read failed for ${key}: ${err?.message || err}`);
      return null;
    }
  }
  const data = await loadFile();
  return Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null;
}

export async function dbSet(key, value) {
  const blobs = await getBlobs();
  if (blobs) {
    await blobs.setJSON(key, value);
    return;
  }
  const data = await loadFile();
  data[key] = value;
  await saveFile();
}

export async function dbDel(key) {
  const blobs = await getBlobs();
  if (blobs) {
    try {
      await blobs.delete(key);
    } catch {
      /* ignore */
    }
    return;
  }
  const data = await loadFile();
  delete data[key];
  await saveFile();
}

export async function dbList(prefix) {
  const blobs = await getBlobs();
  if (blobs) {
    const keys = [];
    for await (const page of blobs.list({ prefix, paginate: true })) {
      for (const blob of page.blobs) keys.push(blob.key);
    }
    return keys;
  }
  const data = await loadFile();
  return Object.keys(data).filter((key) => key.startsWith(prefix));
}
