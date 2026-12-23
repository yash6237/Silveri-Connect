import { listBusinesses } from "./business.js";
import { logActivity } from "./activity.js";
import { mailStatus, renewalMail, sendMail } from "./mail.js";
import { clearSettingsCache, readPlatformSettings } from "./settings.js";
import { dbGet, dbList, dbSet } from "./store.js";

/**
 * Expiry reminder mails. One business gets one mail for one end date, however
 * often the daily job runs. A failed mail is logged and tried again on the next
 * day's run; the whole job does nothing while the admin switch is off.
 */
const PREFIX = "planreminder/";
/** A run that died mid-send frees its claim after this long. */
const CLAIM_MS = 10 * 60 * 1000;

const keyOf = (businessId, endDate) => `${PREFIX}${businessId}/${endDate}`;

export async function markReminderSent(business) {
  const endDate = String(business.subscription?.endDate || "").slice(0, 10);
  if (!endDate) return;
  await dbSet(keyOf(business.id, endDate), { endDate, sentAt: new Date().toISOString(), error: "" });
}

/** Latest reminder per business: `{ [businessId]: { endDate, sentAt, error } }`. */
export async function listReminders() {
  const keys = (await dbList(PREFIX)).sort();
  const latest = new Map(keys.map((key) => [key.slice(PREFIX.length).split("/")[0], key]));
  const rows = await Promise.all([...latest].map(async ([id, key]) => [id, await dbGet(key)]));
  return Object.fromEntries(rows.filter(([, value]) => value));
}

export async function sendExpiryReminders({ actorId = "system" } = {}) {
  clearSettingsCache();
  const settings = await readPlatformSettings();
  const result = { on: settings.remindersOn, days: settings.reminderDays, due: 0, sent: 0, failed: 0 };
  if (!settings.remindersOn) return result;
  if (!mailStatus().configured) return { ...result, error: "Email is not set up." };

  for (const business of await listBusinesses()) {
    const sub = business.subscription || {};
    const left = sub.daysLeft;
    if (business.status === "disabled" || !sub.plan || !sub.endDate || !business.owner?.email) continue;
    if (typeof left !== "number" || left < 0 || left > settings.reminderDays) continue;
    const key = keyOf(business.id, sub.endDate);
    // eslint-disable-next-line no-await-in-loop
    const earlier = await dbGet(key);
    if (earlier?.sentAt || Date.now() - (Number(earlier?.claimedAt) || 0) < CLAIM_MS) continue;
    result.due += 1;
    // eslint-disable-next-line no-await-in-loop
    await dbSet(key, { endDate: sub.endDate, claimedAt: Date.now(), sentAt: "", error: "" });
    // eslint-disable-next-line no-await-in-loop
    const mail = await sendMail(renewalMail(business, "soon")).catch(() => ({ sent: false, error: "Mail delivery failed." }));
    if (mail.sent) {
      result.sent += 1;
      // eslint-disable-next-line no-await-in-loop
      await markReminderSent(business);
    } else {
      result.failed += 1;
      // eslint-disable-next-line no-await-in-loop
      await dbSet(key, { endDate: sub.endDate, sentAt: "", failedAt: new Date().toISOString(), error: mail.error || "Mail delivery failed." });
    }
    // eslint-disable-next-line no-await-in-loop
    await logActivity({
      type: mail.sent ? "plan_reminder_sent" : "plan_reminder_failed",
      businessId: business.id,
      actorId,
      actorRole: "system",
      message: mail.sent
        ? `Expiry reminder sent: ${business.name}`
        : `Expiry reminder failed, will retry tomorrow: ${business.name}`,
      meta: { endDate: sub.endDate, daysLeft: left },
    });
  }
  return result;
}
