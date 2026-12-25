/**
 * Outbound notification adapters.
 *
 * Everything is opt-in through env vars, so nothing is sent (and no money is
 * spent) until the owner configures a provider:
 *
 *   SMS_PROVIDER      fast2sms | twilio | webhook | none
 *   WHATSAPP_PROVIDER meta | webhook | none
 *   QUEUE_NOTIFY_CHANNEL  comma list: webhook,telegram,sms,whatsapp,all
 *   QUEUE_OTP_MODE    auto | off | dev | sms | whatsapp | any | email | email-dev
 *
 * `auto` requires OTP only when an SMS/WhatsApp provider exists, and `dev`
 * returns the code in the API response so the flow can be tested locally.
 */

const digits = (value) => String(value || "").replace(/[^\d]/g, "");

/** Indian mobile numbers for provider APIs: 91XXXXXXXXXX. */
export function phoneForProvider(value) {
  const raw = digits(value);
  const local = raw.length > 10 ? raw.slice(-10) : raw.replace(/^0+/, "");
  return local.length === 10 ? `91${local}` : raw;
}

export function smsProvider() {
  const value = String(process.env.SMS_PROVIDER || "none").toLowerCase();
  if (value === "fast2sms" && process.env.FAST2SMS_API_KEY) return "fast2sms";
  if (
    value === "twilio" &&
    process.env.TWILIO_ACCOUNT_SID &&
    process.env.TWILIO_AUTH_TOKEN &&
    process.env.TWILIO_FROM
  ) {
    return "twilio";
  }
  if (value === "webhook" && process.env.SMS_WEBHOOK_URL) return "webhook";
  // Convenience: a key alone is enough to turn the provider on.
  if ((process.env.SMS_PROVIDER || "").trim() === "" && process.env.FAST2SMS_API_KEY) {
    return "fast2sms";
  }
  return "none";
}

export function whatsappProvider() {
  const value = String(process.env.WHATSAPP_PROVIDER || "none").toLowerCase();
  if (
    value === "meta" &&
    process.env.WHATSAPP_TOKEN &&
    process.env.WHATSAPP_PHONE_NUMBER_ID
  ) {
    return "meta";
  }
  if (value === "webhook" && process.env.WHATSAPP_WEBHOOK_URL) return "webhook";
  return "none";
}

export function queueOtpMode() {
  const raw = String(process.env.QUEUE_OTP_MODE || "auto").toLowerCase();
  if (raw === "off" || raw === "dev" || raw === "email") return raw;
  if (raw === "email-dev") return "dev";
  const hasProvider = smsProvider() !== "none" || whatsappProvider() !== "none";
  if (raw === "auto") return hasProvider ? "auto" : "off";
  if (["sms", "whatsapp", "any"].includes(raw)) return raw;
  return hasProvider ? "auto" : "off";
}

/** The code goes to the customer's email; the mobile number itself is not verified. */
export function otpByEmail() {
  return String(process.env.QUEUE_OTP_MODE || "").toLowerCase().startsWith("email");
}

export function otpRequired() {
  return queueOtpMode() !== "off";
}

function preferredChannels() {
  const mode = queueOtpMode();
  if (mode === "sms") return smsProvider() === "none" ? [] : ["sms"];
  if (mode === "whatsapp") return whatsappProvider() === "none" ? [] : ["whatsapp"];
  // auto / any: try SMS first because it reaches feature phones too.
  const out = [];
  if (smsProvider() !== "none") out.push("sms");
  if (whatsappProvider() !== "none") out.push("whatsapp");
  return out;
}

export async function sendSms(phone, message) {
  const provider = smsProvider();
  if (provider === "none") return { sent: false, channel: "sms", reason: "not configured" };
  const to = phoneForProvider(phone);

  try {
    if (provider === "fast2sms") {
      const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: process.env.FAST2SMS_API_KEY,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          route: "q",
          message,
          language: "english",
          flash: 0,
          numbers: to.slice(-10),
        }),
      });
      const body = await res.json().catch(() => null);
      const ok = res.ok && body?.return === true;
      if (!ok) console.warn("[notify] fast2sms rejected a message");
      return { sent: ok, channel: "sms", reason: ok ? "" : "provider rejected" };
    }

    if (provider === "twilio") {
      const sid = process.env.TWILIO_ACCOUNT_SID;
      const auth = Buffer.from(`${sid}:${process.env.TWILIO_AUTH_TOKEN}`).toString("base64");
      const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: "POST",
        headers: {
          Authorization: `Basic ${auth}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          To: `+${to}`,
          From: process.env.TWILIO_FROM,
          Body: message,
        }),
      });
      if (!res.ok) console.warn("[notify] twilio rejected a message");
      return { sent: res.ok, channel: "sms", reason: res.ok ? "" : "provider rejected" };
    }

    if (provider === "webhook") {
      const res = await fetch(process.env.SMS_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, message }),
      });
      return { sent: res.ok, channel: "sms", reason: res.ok ? "" : "webhook failed" };
    }
  } catch {
    console.warn("[notify] sms delivery failed");
  }
  return { sent: false, channel: "sms", reason: "delivery failed" };
}

export async function sendWhatsApp(phone, message) {
  const provider = whatsappProvider();
  if (provider === "none") return { sent: false, channel: "whatsapp", reason: "not configured" };
  const to = phoneForProvider(phone);

  try {
    if (provider === "meta") {
      const id = process.env.WHATSAPP_PHONE_NUMBER_ID;
      const res = await fetch(`https://graph.facebook.com/v20.0/${id}/messages`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          to,
          type: "text",
          text: { body: message },
        }),
      });
      if (!res.ok) console.warn("[notify] whatsapp meta rejected a message");
      return { sent: res.ok, channel: "whatsapp", reason: res.ok ? "" : "provider rejected" };
    }

    if (provider === "webhook") {
      const res = await fetch(process.env.WHATSAPP_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to, message }),
      });
      return { sent: res.ok, channel: "whatsapp", reason: res.ok ? "" : "webhook failed" };
    }
  } catch {
    console.warn("[notify] whatsapp delivery failed");
  }
  return { sent: false, channel: "whatsapp", reason: "delivery failed" };
}

/** Deliver a login/join OTP through the first configured channel. */
export async function deliverOtp(phone, code, businessName, purpose = "queue verification") {
  const label =
    purpose === "sign-in"
      ? "Silveri sign-in"
      : purpose === "reward"
        ? `${businessName} reward claim`
        : `${businessName} queue verification`;
  const message = `${code} is your ${label} code. It expires in 5 minutes.`;
  for (const channel of preferredChannels()) {
    // eslint-disable-next-line no-await-in-loop
    const result =
      channel === "sms" ? await sendSms(phone, message) : await sendWhatsApp(phone, message);
    if (result.sent) return result;
  }
  return { sent: false, channel: "none", reason: "no provider configured" };
}

export function queueChannels() {
  const raw = String(process.env.QUEUE_NOTIFY_CHANNEL || "").toLowerCase();
  const requested = raw
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  const available = new Set();
  if (process.env.QUEUE_NOTIFY_WEBHOOK_URL) available.add("webhook");
  if (process.env.TELEGRAM_BOT_TOKEN && process.env.QUEUE_NOTIFY_TELEGRAM_CHAT_ID) {
    available.add("telegram");
  }
  if (smsProvider() !== "none") available.add("sms");
  if (whatsappProvider() !== "none") available.add("whatsapp");

  // No explicit channel: keep the historical behaviour (webhook/telegram) and
  // never start spending on SMS/WhatsApp unless the owner asked for it.
  if (requested.length === 0) {
    return ["webhook", "telegram"].filter((channel) => available.has(channel));
  }
  if (requested.includes("all")) return [...available];
  return requested.filter((channel) => available.has(channel));
}

function turnMessage(business, entry) {
  return `Token ${entry.token}, your turn is close at ${business.name}. Please stay near the counter.`;
}

/**
 * Notify the next 1-2 waiting customers through every configured channel.
 * Never throws: a broken provider must not block the queue.
 */
export async function notifyQueueTurn(business, entries) {
  const targets = (entries ?? [])
    .filter((entry) => entry.status === "waiting" || entry.status === "booked")
    .slice(0, 2);
  if (targets.length === 0) return [];
  const channels = queueChannels();
  const results = [];

  if (channels.includes("webhook")) {
    results.push(
      fetch(process.env.QUEUE_NOTIFY_WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          business: { id: business.id, name: business.name, slug: business.slug },
          entries: targets.map((entry) => ({
            token: entry.token,
            name: entry.name,
            phone: entry.phone,
          })),
          message: targets.map((entry) => turnMessage(business, entry)).join(" "),
        }),
      })
        .then((res) => ({ channel: "webhook", sent: res.ok }))
        .catch(() => ({ channel: "webhook", sent: false }))
    );
  }

  if (channels.includes("telegram")) {
    const text = targets.map((entry) => turnMessage(business, entry)).join("\n");
    results.push(
      fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: process.env.QUEUE_NOTIFY_TELEGRAM_CHAT_ID,
          text,
        }),
      })
        .then((res) => ({ channel: "telegram", sent: res.ok }))
        .catch(() => ({ channel: "telegram", sent: false }))
    );
  }

  for (const entry of targets) {
    const message = turnMessage(business, entry);
    if (channels.includes("sms")) results.push(sendSms(entry.phone, message));
    if (channels.includes("whatsapp")) results.push(sendWhatsApp(entry.phone, message));
  }

  return Promise.allSettled(results);
}
