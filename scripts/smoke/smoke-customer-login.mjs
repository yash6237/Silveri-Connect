// Local-only: Phase M/5 — one customer login, SMS/WhatsApp mode config, reuse.
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const ROOT = path.resolve(import.meta.dirname, "..", "..");
let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}
async function call(pathname, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

const notifySource = fs.readFileSync(path.join(ROOT, "server", "notify.js"), "utf8");
check("OTP mode accepts sms, whatsapp and any", /\["sms", "whatsapp", "any"\]/.test(notifySource) && /mode === "sms"/.test(notifySource) && /mode === "whatsapp"/.test(notifySource));
check("SMS and WhatsApp providers both exist", /export function smsProvider/.test(notifySource) && /export (?:async )?function sendWhatsApp/.test(notifySource));
const appSource = fs.readFileSync(path.join(ROOT, "server", "app.js"), "utf8");
check("dev code is hidden outside development", /function devCodeVisible\(\)[\s\S]{0,180}NODE_ENV !== "production"/.test(appSource));

const adminToken = (await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } })).json?.token;
const stamp = Date.now().toString(36);
const store = (
  await call("/api/admin/restaurants", {
    method: "POST",
    token: adminToken,
    body: {
      name: `Customer Login ${stamp}`,
      storeCode: `clg${stamp.slice(-6)}`,
      type: "restaurant",
      googleUrl: "https://maps.example.com/customer-login",
      modules: { review: true, menu: false, queue: true, rewards: false },
      plan: "1m",
    },
  })
).json?.restaurant;
const businessId = store?.id;
check("login business created", Boolean(businessId));

const phone = `9500${String(Date.now()).slice(-6)}`;
const otp = await call("/api/customer/otp/request", { method: "POST", body: { phone, businessId } });
check(
  "OTP request reports mode and channel",
  otp.status === 200 && ["dev", "sms", "whatsapp", "auto", "off"].includes(otp.json?.mode) && Boolean(otp.json?.channel),
  JSON.stringify(otp.json)
);
const verify = await call("/api/customer/otp/verify", {
  method: "POST",
  body: { phone, businessId, code: otp.json?.devCode, name: "Login Guest" },
});
const token = verify.json?.token;
check("OTP verify creates one customer session", verify.status === 200 && Boolean(token) && token.includes("."), JSON.stringify(verify.json).slice(0, 160));
check("mobile is masked", /••••\d{4}/.test(verify.json?.mobileMasked || ""), JSON.stringify(verify.json?.mobileMasked));

const replay = await call("/api/customer/otp/verify", { method: "POST", body: { phone, businessId, code: otp.json?.devCode } });
check("OTP cannot be replayed", replay.status === 401, JSON.stringify(replay.json));
const session = await call("/api/customer/session", { token });
check("same session reused without another OTP", session.status === 200 && session.json?.customerId === verify.json?.customerId, JSON.stringify(session.json));
const access = await call(`/api/customer/access?businessId=${businessId}`, { token });
check("session sees only bought features", JSON.stringify(access.json?.products) === JSON.stringify(["review", "queue"]), JSON.stringify(access.json?.products));
const missing = await call("/api/customer/access?businessId=does-not-exist", { token });
check("unknown business answers 404 instead of hanging", missing.status === 404, JSON.stringify(missing.json));
check("no plaintext mobile in login responses", !JSON.stringify({ otp: otp.json, verify: verify.json, session: session.json }).includes(phone), "phone leaked");

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
