import { connectLambda } from "@netlify/blobs";
import { expireSubscriptions } from "../../server/expiry.js";
import { sendExpiryReminders } from "../../server/reminders.js";

/**
 * Daily scheduled job: mark expired subscriptions in storage + activity log.
 *
 * Netlify invokes scheduled functions with `source: "schedule"`. The same
 * function can be called manually with `?secret=<CRON_SECRET>` (or a Bearer
 * token) for verification; without either proof it returns 401.
 */
export const handler = async (event) => {
  const source = String(
    event?.source ||
      event?.headers?.["x-nf-event-source"] ||
      event?.headers?.["X-Nf-Event-Source"] ||
      ""
  ).toLowerCase();
  const query = event?.queryStringParameters || {};
  const auth = String(event?.headers?.authorization || event?.headers?.Authorization || "");
  const supplied = String(query.secret || (auth.startsWith("Bearer ") ? auth.slice(7) : ""));
  const configured = String(process.env.CRON_SECRET || "");
  const scheduled = source === "schedule" || source === "scheduled";

  if (!scheduled && (!configured || !supplied || supplied !== configured)) {
    return { statusCode: 401, body: "Unauthorized." };
  }

  try {
    connectLambda(event);
    const result = await expireSubscriptions({ actorId: "cron" });
    result.reminders = await sendExpiryReminders({ actorId: "cron" });
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok: true, ...result }),
    };
  } catch (error) {
    return {
      statusCode: 500,
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ ok: false, error: "Expiry job failed." }),
    };
  }
};
