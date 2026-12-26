import { connectLambda } from "@netlify/blobs";
import { expireSubscriptions } from "../../server/expiry.js";
import { sendExpiryReminders } from "../../server/reminders.js";

/**
 * Daily scheduled job: mark expired subscriptions in storage + activity log.
 *
 * Netlify marks its own scheduled call with the header `X-NF-Event: schedule`
 * and does not serve scheduled functions on a public URL. The same function can
 * be called manually with `?secret=<CRON_SECRET>` (or a Bearer
 * token) for verification; without either proof it returns 401.
 */
export const handler = async (event) => {
  const source = String(
    event?.source ||
      event?.headers?.["x-nf-event"] ||
      event?.headers?.["X-NF-Event"] ||
      ""
  ).toLowerCase();
  const query = event?.queryStringParameters || {};
  const auth = String(event?.headers?.authorization || event?.headers?.Authorization || "");
  const supplied = String(query.secret || (auth.startsWith("Bearer ") ? auth.slice(7) : ""));
  const configured = String(process.env.CRON_SECRET || "");
  const scheduled = source === "schedule" || source === "scheduled";

  if (!scheduled && (!configured || !supplied || supplied !== configured)) {
    console.warn("Daily expiry job refused: not a scheduled call.");
    return { statusCode: 401, body: "Unauthorized." };
  }

  try {
    connectLambda(event);
    const result = await expireSubscriptions({ actorId: "cron" });
    result.reminders = await sendExpiryReminders({ actorId: "cron" });
    console.log(
      `Daily expiry job: checked ${result.checked}, expired ${result.expired}, ` +
        `reminders on ${result.reminders.on}, due ${result.reminders.due ?? 0}, ` +
        `sent ${result.reminders.sent ?? 0}, failed ${result.reminders.failed ?? 0}`
    );
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok: true, ...result }),
    };
  } catch (error) {
    console.error("Daily expiry job failed:", error?.message || error);
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok: false, error: "Expiry job failed." }),
    };
  }
};
