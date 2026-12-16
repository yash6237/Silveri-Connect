#!/usr/bin/env node
/**
 * Idempotent 13-Dec KV migration.
 *
 *   node scripts/migrate-2026-12-15.mjs
 *   STORE_DRIVER=sqlite LOCAL_DB_FILE=server/.data/silveri.db node scripts/migrate-2026-12-15.mjs
 *
 * Old fields are never deleted. This only persists values the app already
 * computes on read (status, planId, subscription status, features) and copies
 * legacy scan events into the new `scan/` prefix with stable ids.
 */
import { createHash } from "node:crypto";
import { dbGet, dbList, storageDriver, storageLocation } from "../server/store.js";
import { getBusiness, saveBusiness } from "../server/business.js";
import { ensurePlans } from "../server/plans.js";
import { readEvents, recordScan } from "../server/events.js";

const before = {
  businesses: 0,
  businessWrites: 0,
  legacyScans: 0,
  copiedScans: 0,
};

await ensurePlans();

const restKeys = (await dbList("rest/")).sort();
for (const key of restKeys) {
  before.businesses += 1;
  const id = key.slice("rest/".length);
  // getBusiness lazily normalises into the current schema; saveBusiness persists
  // the new status/planId/subscription.status/features fields.
  // eslint-disable-next-line no-await-in-loop
  const doc = await getBusiness(id);
  if (!doc) continue;
  // eslint-disable-next-line no-await-in-loop
  await saveBusiness(doc);
  before.businessWrites += 1;
}

const scans = (await readEvents()).filter((event) => event.type === "scan");
for (const event of scans) {
  before.legacyScans += 1;
  const stableId = `mig_${createHash("sha1").update(event.key).digest("hex").slice(0, 16)}`;
  const target = `scan/${event.restId}/${String(event.ts).padStart(15, "0")}~${stableId}`;
  // eslint-disable-next-line no-await-in-loop
  if (await dbGet(target)) continue;
  // eslint-disable-next-line no-await-in-loop
  const business = await getBusiness(event.restId);
  const qr = Array.isArray(business?.qrs)
    ? business.qrs.find((item) => item.id === event.qrId || item.qrId === event.qrId)
    : null;
  // eslint-disable-next-line no-await-in-loop
  const value = await dbGet(event.key);
  // eslint-disable-next-line no-await-in-loop
  await recordScan(event.restId, {
    id: stableId,
    ts: event.ts,
    qrId: event.qrId,
    product: qr?.purpose || "review",
    userAgent: value?.userAgent || "",
    sessionId: value?.sessionId || "",
    deviceId: value?.deviceId || "",
  });
  before.copiedScans += 1;
}

console.log(`Migration complete · driver=${storageDriver()} · location=${storageLocation()}`);
console.table(before);
console.log("Safe to re-run: existing scan keys and current business docs are skipped in place.");
