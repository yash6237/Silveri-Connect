/**
 * Renewal mail for expiring / expired businesses.
 *
 * No mail provider is configured out of the box, so the default behaviour is
 * "draft mode": the API returns a ready subject + body that the admin can copy
 * from the dashboard. Set RESEND_API_KEY (or MAIL_WEBHOOK_URL) and the exact
 * same endpoint starts sending for real - no code change needed.
 */

const MAIL_FROM = process.env.MAIL_FROM || "Silveri Connect <onboarding@resend.dev>";
const REPLY_TO = process.env.MAIL_REPLY_TO || "";

function clean(value, max = 200) {
  return String(value || "").trim().slice(0, max);
}

function today() {
  return new Date().toISOString().slice(0, 10);
}

export function mailStatus() {
  const provider = process.env.RESEND_API_KEY
    ? "resend"
    : process.env.MAIL_WEBHOOK_URL
      ? "webhook"
      : "none";
  return { provider, configured: provider !== "none", from: MAIL_FROM };
}

/** Modules as a human list: "QR reviews, digital menu and waiting queue". */
export function moduleList(modules = {}) {
  const labels = [];
  if (modules.review !== false) labels.push("QR reviews");
  if (modules.menu) labels.push("digital menu");
  if (modules.queue) labels.push("waiting queue");
  if (!labels.length) return "your Silveri Connect account";
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(", ")} and ${labels[labels.length - 1]}`;
}

/**
 * Build the renewal mail. `status` is "expired" or "soon" so the copy matches
 * what the client actually sees on the dashboard.
 */
export function renewalMail(business, status = "soon") {
  const name = clean(business?.name, 120) || "your business";
  const owner = clean(business?.ownerName, 80);
  const planLabel = clean(business?.subscription?.planLabel, 40);
  const endDate = clean(business?.subscription?.endDate, 10);
  const daysLeft = Number(business?.subscription?.daysLeft);
  const hasPlan = Boolean(business?.subscription?.plan);
  const expired = !hasPlan || status === "expired" || (Number.isFinite(daysLeft) && daysLeft < 0);
  const expiring = hasPlan && Number.isFinite(daysLeft) && daysLeft >= 0 ? daysLeft : null;
  const to = clean(business?.owner?.email, 160).toLowerCase();

  const subject = !hasPlan
    ? `${name}: set up your Silveri Connect plan`
    : expired
      ? `Action needed: ${name} plan expired - please renew`
      : expiring !== null
        ? `${name}: plan expires in ${expiring} day${expiring === 1 ? "" : "s"} - please renew`
        : `${name}: please renew your Silveri Connect plan`;

  const when = !hasPlan
    ? "does not have an active plan right now"
    : expired
      ? `expired on ${endDate || "its end date"}`
      : `expires on ${endDate}${expiring !== null ? ` (${expiring} day${expiring === 1 ? "" : "s"} left)` : ""}`;

  const lines = [
    `Hi ${owner || "team"},`,
    "",
    `This is Silveri Connect. The ${planLabel || "Silveri Connect"} subscription for ${name} ${when}.`,
    "",
    `Your ${moduleList(business?.modules)} setup stays live only while the plan is active. To avoid any break for your customers, please renew the subscription.`,
    "",
    "You can reply to this email or contact us and we will extend the plan the same day.",
    "",
    "Thank you,",
    "Silveri Connect",
  ];

  return { to, subject, body: lines.join("\n"), expired, daysLeft: Number.isFinite(daysLeft) ? daysLeft : null };
}

async function postJson(url, headers, payload) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/**
 * Send one plain-text mail. Returns { sent, provider, id?, error? } and never
 * throws, so an admin action cannot fail just because mail is not configured.
 */
export async function sendMail({ to, subject, body }) {
  const status = mailStatus();
  if (!to) return { sent: false, provider: status.provider, error: "No owner email on this business." };

  if (status.provider === "resend") {
    const result = await postJson(
      "https://api.resend.com/emails",
      { Authorization: `Bearer ${process.env.RESEND_API_KEY}` },
      { from: MAIL_FROM, to: [to], subject, text: body, reply_to: REPLY_TO || undefined }
    );
    if (!result.ok) {
      return {
        sent: false,
        provider: "resend",
        error: result.data?.message || `Resend rejected the mail (${result.status}).`,
      };
    }
    return { sent: true, provider: "resend", id: result.data?.id || "" };
  }

  if (status.provider === "webhook") {
    const result = await postJson(
      process.env.MAIL_WEBHOOK_URL,
      process.env.MAIL_WEBHOOK_TOKEN ? { Authorization: `Bearer ${process.env.MAIL_WEBHOOK_TOKEN}` } : {},
      { to, subject, text: body }
    );
    if (!result.ok) {
      return { sent: false, provider: "webhook", error: `Mail webhook failed (${result.status}).` };
    }
    return { sent: true, provider: "webhook" };
  }

  return { sent: false, provider: "none", error: "Mail provider not configured - copy the draft instead." };
}
