#!/usr/bin/env node
/**
 * Idempotent 21-Dec migration: enabledProducts + normalised plan tier.
 *
 *   node scripts/migrate-2026-12-21.mjs
 *   STORE_DRIVER=sqlite LOCAL_DB_FILE=server/.data/silveri.db node scripts/migrate-2026-12-21.mjs
 *
 * Rules from the migration plan:
 *  - iterate every `rest/*` record;
 *  - derive enabledProducts from existing modules/features (reward only when
 *    bought: modules.rewards or a rewards/reward/loyalty feature);
 *  - normalise subscription.tier to starter/growth/scale/free/custom;
 *  - keep old fields (aliases are copied to legacyFeatureAliases, never deleted);
 *  - seed the plan catalogue if absent; reward key families stay lazy — no
 *    empty keys are written, because the product creates them on first use;
 *  - print counts only, and be safe to re-run.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { dbGet, dbList, storageDriver, storageLocation } from "../server/store.js";
import { getBusiness, saveBusiness } from "../server/business.js";
import { ensurePlans, findPlan } from "../server/plans.js";

const PRODUCT_KEYS = ["review", "menu", "queue", "rewards"];
const TIERS = new Set(["starter", "growth", "scale", "free", "custom"]);

export function productsFrom(raw = {}) {
  const features = Array.isArray(raw.features)
    ? raw.features.map((value) => String(value).toLowerCase())
    : [];
  const modules = raw.modules && typeof raw.modules === "object" ? raw.modules : {};
  const bought = (key) => features.includes(key) || Boolean(modules[key]);
  const reward =
    bought("rewards") || features.includes("reward") || features.includes("loyalty");
  return PRODUCT_KEYS.filter((key) => (key === "rewards" ? reward : bought(key)));
}

export function tierFrom(raw = {}, plan = null, products = []) {
  const existing = raw.subscription?.tier || raw.tier;
  if (TIERS.has(existing)) return existing;
  if (plan && TIERS.has(plan.tier)) return plan.tier;
  if (products.length === 0) return "free";
  return products.length === 1 ? "starter" : "growth";
}

export async function migrate() {
  const stats = {
    businesses: 0,
    productWrites: 0,
    tierWrites: 0,
    aliasWrites: 0,
    plans: 0,
    rewardKeysCreated: 0,
  };

  const plans = await ensurePlans();
  stats.plans = Array.isArray(plans?.items) ? plans.items.length : 0;

  for (const key of (await dbList("rest/")).sort()) {
    stats.businesses += 1;
    const id = key.slice("rest/".length);
    // eslint-disable-next-line no-await-in-loop
    const [raw, doc] = await Promise.all([dbGet(key), getBusiness(id)]);
    if (!doc) continue;

    const products = productsFrom(raw || doc);
    const plan = await findPlan(doc.subscription?.planId || doc.subscription?.plan);
    const tier = tierFrom(raw || {}, plan, products);
    // Keep aliases that the current schema would otherwise drop on save.
    const aliases = Array.isArray(raw?.features)
      ? raw.features.filter((value) => !PRODUCT_KEYS.includes(String(value).toLowerCase()))
      : [];

    const productsChanged =
      JSON.stringify(doc.enabledProducts || doc.features) !== JSON.stringify(products);
    const tierChanged = doc.subscription?.tier !== tier || doc.tier !== tier;
    const aliasesChanged = aliases.length > 0 && !Array.isArray(doc.legacyFeatureAliases);
    if (!productsChanged && !tierChanged && !aliasesChanged) continue;

    const next = {
      ...doc,
      features: products,
      enabledProducts: products,
      tier,
      subscription: { ...doc.subscription, tier },
      ...(aliases.length > 0 ? { legacyFeatureAliases: aliases } : {}),
    };
    // eslint-disable-next-line no-await-in-loop
    await saveBusiness(next);
    if (productsChanged) stats.productWrites += 1;
    if (tierChanged) stats.tierWrites += 1;
    if (aliasesChanged) stats.aliasWrites += 1;
  }

  return stats;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMain) {
  const stats = await migrate();
  console.log(`Migration complete · driver=${storageDriver()} · location=${storageLocation()}`);
  console.table(stats);
  console.log("Counts only. Old fields are kept; reward families are created lazily by the product.");
  console.log("Safe to re-run: unchanged records are skipped in place.");
}
