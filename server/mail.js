/**
 * Renewal mail for expiring / expired businesses.
 *
 * No mail provider is configured out of the box, so the default behaviour is
 * "draft mode": the API returns a ready subject + body that the admin can copy
 * from the dashboard. Set SMTP_USER + SMTP_PASS (Gmail by default),
 * RESEND_API_KEY or MAIL_WEBHOOK_URL and the exact same endpoint starts sending
 * for real - no code change needed.
 */

import nodemailer from "nodemailer";

import { passwordResetMail, signupApprovalMail } from "./signup.js";

// One template surface for the five client-facing mails. The approval/reset
// drafts stay in signup.js so existing callers and smoke tests keep working.
export { passwordResetMail, signupApprovalMail };

const SMTP_USER = (process.env.SMTP_USER || "").trim();
// Google shows app passwords in groups of four; the spaces are not part of it.
const SMTP_PASS = (process.env.SMTP_PASS || "").replace(/\s+/g, "");
const SMTP_HOST = process.env.SMTP_HOST || "smtp.gmail.com";
const SMTP_PORT = Number(process.env.SMTP_PORT) || 465;
const MAIL_FROM =
  process.env.MAIL_FROM || `Silveri Connect <${SMTP_USER && SMTP_PASS ? SMTP_USER : "onboarding@resend.dev"}>`;
const REPLY_TO = process.env.MAIL_REPLY_TO || "";

/**
 * Inbox for signup and lead alerts. Never ADMIN_EMAIL: that is only a login
 * name and may be an address nobody here owns. Empty means no alert is sent.
 */
export const ADMIN_INBOX = (process.env.ADMIN_NOTIFY_EMAIL || SMTP_USER).trim().toLowerCase();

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
      : SMTP_USER && SMTP_PASS
        ? "smtp"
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

/** One-time code for the queue and reward pages. */
export function otpMail(to, code, businessName) {
  const name = clean(businessName, 120) || "Silveri Connect";
  return {
    to: clean(to, 160),
    subject: `${code} is your ${name} code`,
    body: [
      `Your ${name} code is ${code}`,
      "",
      "It works once and expires in 5 minutes. Do not share it with anyone.",
      "If you did not ask for it, ignore this email.",
    ].join("\n"),
  };
}

/** Owner copy after admin approval: login is now open. */
export function signupApprovedMail(entry, baseUrl = "https://silveri-connect.netlify.app") {
  const name = clean(entry?.businessName, 120) || "your business";
  return {
    to: clean(entry?.email, 160).toLowerCase(),
    subject: `Silveri Connect: ${name} is approved — you can log in now`,
    body: [
      `Hi ${clean(entry?.ownerName, 80) || "team"},`,
      "",
      `Good news: ${name} has been approved. Your Login is now active.`,
      `Use the email and password you created during signup.`,
      "",
      `Login: ${baseUrl.replace(/\/$/, "")}/login`,
      "",
      "Thank you,",
      "Silveri Connect",
    ].join("\n"),
  };
}

/** Admin copy for a rejected signup. */
export function signupRejectedMail(entry, baseUrl = "https://silveri-connect.netlify.app") {
  const name = clean(entry?.businessName, 120) || "your request";
  return {
    to: clean(entry?.email, 160).toLowerCase(),
    subject: `Silveri Connect: update on ${name}`,
    body: [
      `Hi ${clean(entry?.ownerName, 80) || "team"},`,
      "",
      `Thank you for your interest in Silveri Connect. We could not approve the request for ${name} at this time.`,
      `If you think this was a mistake, reply to this email with the details and we will review it again.`,
      "",
      `Request id: ${clean(entry?.id, 40)}`,
      `You can start a new request any time: ${baseUrl.replace(/\/$/, "")}/signup`,
      "",
      "Thank you,",
      "Silveri Connect",
    ].join("\n"),
  };
}

/** Copy sent to the admin inbox when a pricing / Talk-to-us lead arrives. */
export function leadMail(lead, baseUrl = "https://silveri-connect.netlify.app") {
  const products = Array.isArray(lead?.products) && lead.products.length
    ? lead.products.join(", ")
    : "Not specified";
  return {
    to: ADMIN_INBOX,
    subject: `New Silveri Connect requirement: ${clean(lead?.business, 80) || clean(lead?.name, 80) || "lead"}`,
    body: [
      `A new requirement was submitted.`,
      "",
      `Name: ${clean(lead?.name, 120) || "-"}`,
      `Email: ${clean(lead?.email, 160) || "-"}`,
      `Phone: ${clean(lead?.phone, 40) || "-"}`,
      `Business: ${clean(lead?.business, 120) || "-"}`,
      `City: ${clean(lead?.city, 80) || "-"}`,
      `Products: ${products}`,
      `Message: ${clean(lead?.message || lead?.why, 800) || "-"}`,
      "",
      `Open Admin console → Leads to follow up: ${baseUrl.replace(/\/$/, "")}/admin`,
    ].join("\n"),
  };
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

let transport = null;
function smtpTransport() {
  transport ||= nodemailer.createTransport({
    host: SMTP_HOST,
    port: SMTP_PORT,
    secure: SMTP_PORT === 465,
    // Never send the password in clear text, except to this machine in tests.
    requireTLS: SMTP_PORT !== 465 && SMTP_HOST !== "127.0.0.1",
    auth: { user: SMTP_USER, pass: SMTP_PASS },
    connectionTimeout: 8000,
    greetingTimeout: 8000,
    socketTimeout: 8000,
  });
  return transport;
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

  if (status.provider === "smtp") {
    try {
      const info = await smtpTransport().sendMail({
        from: MAIL_FROM,
        to,
        subject,
        text: body,
        replyTo: REPLY_TO || undefined,
      });
      return { sent: true, provider: "smtp", id: info.messageId || "" };
    } catch (err) {
      console.warn("[mail] smtp failed", err?.code || "");
      return {
        sent: false,
        provider: "smtp",
        error:
          err?.code === "EAUTH"
            ? "The mail account rejected the login. Gmail needs an app password."
            : "Mail delivery failed.",
      };
    }
  }

  return { sent: false, provider: "none", error: "Mail provider not configured - copy the draft instead." };
}
