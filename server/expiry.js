import { listBusinesses, saveBusiness } from "./business.js";
import { logActivity } from "./activity.js";

/**
 * Daily subscription expiry job.
 *
 * The app already computes `daysLeft/status` on every read, so this job is not
 * required for correctness — it makes expiry visible in stored records, the
 * activity feed and admin filters without changing any existing business data
 * that is still live. Safe to run twice: a business that is already expired is
 * counted as `already` and is not logged again.
 */
function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

export async function expireSubscriptions({ actorId = "system", dryRun = false } = {}) {
  const today = todayISO();
  const result = {
    checked: 0,
    expired: 0,
    already: 0,
    skipped: 0,
    ranAt: new Date().toISOString(),
    dryRun: Boolean(dryRun),
  };

  const businesses = await listBusinesses();
  for (const business of businesses) {
    result.checked += 1;
    const sub = business.subscription || {};
    const endDate = String(sub.endDate || "").slice(0, 10);
    if (!sub.plan || !/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
      result.skipped += 1;
      // eslint-disable-next-line no-await-in-loop
      continue;
    }
    if (endDate >= today) {
      result.already += 1;
      // eslint-disable-next-line no-await-in-loop
      continue;
    }
    if (business.status === "disabled") {
      result.skipped += 1;
      // eslint-disable-next-line no-await-in-loop
      continue;
    }
    if (sub.status === "expired" && business.status === "expired") {
      result.already += 1;
      // eslint-disable-next-line no-await-in-loop
      continue;
    }

    if (!dryRun) {
      // eslint-disable-next-line no-await-in-loop
      await saveBusiness({
        ...business,
        status: "expired",
        subscription: { ...sub, status: "expired" },
      });
      // eslint-disable-next-line no-await-in-loop
      await logActivity({
        type: "subscription_expired",
        businessId: business.id,
        actorId,
        actorRole: "system",
        message: `Subscription expired: ${business.name}`,
        meta: { plan: sub.plan, endDate, planLabel: sub.planLabel || "" },
      });
    }
    result.expired += 1;
  }
  return result;
}
