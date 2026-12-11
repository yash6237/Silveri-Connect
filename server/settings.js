import { dbGet, dbSet } from "./store.js";
import { VISITOR_RETENTION_DAYS } from "./visitors.js";

/**
 * Platform settings are a single document so the admin console can change
 * behaviour without a redeploy: how many grace days an expired owner keeps,
 * and how far back visit history is shown.
 */
const SETTINGS_KEY = "settings/platform";

export const DEFAULT_GRACE_DAYS = 3;
export const MAX_GRACE_DAYS = 30;

/** 0 means "use the deployment default" (VISITOR_RETENTION_DAYS, 90 days). */
export const RETENTION_CHOICES = [0, 7, 30, 365];

const CACHE_MS = 15000;
let cache = { at: 0, value: null };

function clampGrace(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return DEFAULT_GRACE_DAYS;
  return Math.min(MAX_GRACE_DAYS, Math.max(0, Math.trunc(number)));
}

function normalizeRetention(value) {
  const number = Math.trunc(Number(value));
  return RETENTION_CHOICES.includes(number) ? number : 0;
}

export function normalizeSettings(raw) {
  const doc = raw && typeof raw === "object" ? raw : {};
  const retentionDays = normalizeRetention(doc.retentionDays);
  return {
    graceDays: clampGrace(doc.graceDays),
    retentionDays,
    effectiveRetentionDays: retentionDays || VISITOR_RETENTION_DAYS,
    updatedAt: typeof doc.updatedAt === "string" ? doc.updatedAt : "",
  };
}

export async function readPlatformSettings() {
  if (cache.value && Date.now() - cache.at < CACHE_MS) return cache.value;
  let raw = null;
  try {
    raw = await dbGet(SETTINGS_KEY);
  } catch {
    raw = null;
  }
  const value = normalizeSettings(raw);
  cache = { at: Date.now(), value };
  return value;
}

export async function savePlatformSettings(patch = {}) {
  const current = await readPlatformSettings();
  const next = normalizeSettings({
    graceDays: patch.graceDays === undefined ? current.graceDays : clampGrace(patch.graceDays),
    retentionDays:
      patch.retentionDays === undefined
        ? current.retentionDays
        : normalizeRetention(patch.retentionDays),
    updatedAt: new Date().toISOString(),
  });
  await dbSet(SETTINGS_KEY, {
    graceDays: next.graceDays,
    retentionDays: next.retentionDays,
    updatedAt: next.updatedAt,
  });
  cache = { at: Date.now(), value: next };
  return next;
}

/** Test/DX helper: the next read must hit storage again. */
export function clearSettingsCache() {
  cache = { at: 0, value: null };
}
