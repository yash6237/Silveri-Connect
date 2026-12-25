// Email OTP for the queue and reward pages, with a local webhook as the mailbox.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-email-otp-"));
const port = Number(process.env.SMOKE_PORT || 4199) + 300;
const base = `http://127.0.0.1:${port}`;
const mails = [];
let failMail = false;
const inbox = http.createServer((req, res) => {
  let body = "";
  req.on("data", (chunk) => (body += chunk));
  req.on("end", () => {
    if (!failMail) mails.push(JSON.parse(body));
    res.writeHead(failMail ? 500 : 200).end("{}");
  });
});
await new Promise((resolve) => inbox.listen(0, "127.0.0.1", resolve));
const env = {
  ...process.env,
  PORT: String(port),
  ADMIN_PASSWORD: "smoke-admin-password",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "otp.db"),
  QUEUE_OTP_MODE: "email",
  QUEUE_OTP_EMAIL_CAP: "12",
  MAIL_WEBHOOK_URL: `http://127.0.0.1:${inbox.address().port}/`,
};
for (const key of ["RESEND_API_KEY", "SMTP_USER", "SMTP_PASS", "NETLIFY", "NETLIFY_BLOBS_CONTEXT", "AWS_LAMBDA_FUNCTION_NAME", "LOCAL_STORE_FILE"]) delete env[key];
const server = spawn(process.execPath, [path.join(root, "server", "index.js")], { cwd: root, env, stdio: "ignore" });

let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` - ${JSON.stringify(extra)}` : ""}`);
}
let ip = 1;
async function call(method, url, body, token) {
  ip += 1;
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { "Content-Type": "application/json", "x-forwarded-for": `10.0.${ip >> 8}.${ip & 255}`, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const post = (url, body, token) => call("POST", url, body, token);
const codeFor = (email) => mails.filter((row) => row.to === email).at(-1)?.subject.match(/^\d{6}/)?.[0] || "";

try {
  for (let i = 0; i < 80; i += 1) {
    if (await fetch(`${base}/api/health`).then((res) => res.ok, () => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const admin = (await post("/api/admin/login", { password: "smoke-admin-password" })).json?.token;
  const shop = (
    await post("/api/admin/restaurants", { name: "Otp Cafe", storeCode: "otpcafe", type: "restaurant", googleUrl: "https://maps.example.com/o", ownerEmail: "o@example.test", ownerPassword: "secret123", modules: { review: true, menu: true, queue: true, rewards: true }, plan: "growth-all" }, admin)
  ).json.restaurant;
  const businessId = shop.id;
  const ask = (phone, email) => post("/api/customer/otp/request", { phone, email, businessId });
  const verify = (phone, email, code) => post("/api/customer/otp/verify", { phone, email, code, name: "Asha", businessId });

  const page = (await call("GET", "/api/public/queue/otpcafe")).json;
  check("the page is told to ask for an email", page?.otp?.required === true && page.otp.email === true, page?.otp);
  check("no email is refused", (await ask("9876500001")).status === 400);
  check("a broken email is refused", (await ask("9876500001", "a@b,c@d.com")).status === 400 && (await ask("9876500001", "x@y")).status === 400);
  check("nothing was mailed for those", mails.length === 0);

  const asked = await ask("9876500001", "asha@example.test");
  const code = codeFor("asha@example.test");
  check("code goes to the email", asked.status === 200 && asked.json.channel === "email" && /^\d{6}$/.test(code), asked.json);
  check("the code is never in the API answer", !JSON.stringify(asked.json).includes(code), asked.json);
  check("a second code has to wait", (await ask("9876500001", "asha@example.test")).status === 429);
  check("wrong code stays out", (await verify("9876500001", "asha@example.test", code === "111111" ? "222222" : "111111")).status === 401);
  check("the code does not work for another number", (await verify("9876500009", "asha@example.test", code)).status === 401);
  check("the code does not work for another email", (await verify("9876500001", "thief@example.test", code)).status === 401);
  const session = await verify("9876500001", "asha@example.test", code);
  check("right code signs in", session.status === 200 && Boolean(session.json?.token), session.json);
  check("a code works once", (await verify("9876500001", "asha@example.test", code)).status === 401);
  check("signed-in customer gets a token", (await post("/api/public/queue/otpcafe/join", { name: "Asha", phone: "9876500001" }, session.json.token)).status === 201);
  check("no token without signing in", (await post("/api/public/queue/otpcafe/join", { name: "X", phone: "9876500002" })).status === 400);

  // Someone who knows the number tries it with an email of their own.
  await ask("9876500001", "thief@example.test");
  const stolen = await verify("9876500001", "thief@example.test", codeFor("thief@example.test"));
  check("own email does not open another person's number", stolen.status === 401 && !stolen.json?.token && /another email/.test(stolen.json?.error), stolen.json);
  // One person tries to collect rewards with a second number.
  await post("/api/public/reward/otp", { phone: "9876500003", email: "asha@example.test", businessId });
  const second = await post("/api/public/reward/verify", { phone: "9876500003", email: "asha@example.test", code: codeFor("asha@example.test"), businessId });
  check("one email works with one number", second.status === 401 && /another mobile/.test(second.json?.error), second.json);

  await post("/api/public/reward/otp", { phone: "9876500004", email: "r.a.vi+one@gmail.com", businessId });
  const ravi = await post("/api/public/reward/verify", { phone: "9876500004", email: "ravi@gmail.com", code: codeFor("ravi@gmail.com"), businessId });
  check("gmail dots and plus are the same mailbox", ravi.status === 200, ravi.json);
  const claim = await post("/api/public/reward/claim", { businessId, source: "take-reward", otpVerificationId: ravi.json?.otpVerificationId }, ravi.json?.token);
  check("reward works after email OTP", claim.status === 200 || claim.status === 201, claim.json);
  const again = await verifyAgain();
  check("the same pair signs in again and keeps its account", again.status === 200 && again.json.customerId === ravi.json.customerId, again.json);
  async function verifyAgain() {
    await ask("9876500004", "ravi@gmail.com");
    return verify("9876500004", "ravi@gmail.com", codeFor("ravi@gmail.com"));
  }

  failMail = true;
  check("a mail that fails is not reported as sent", (await ask("9876500005", "fail@example.test")).status === 502);
  failMail = false;
  let last;
  for (let i = 0; i < 12; i += 1) last = await ask(`98765001${String(i).padStart(2, "0")}`, `many${i}@example.test`);
  check("codes stop before the mailbox is used up", last.status === 429 && mails.length <= 12, [last.status, mails.length]);
} catch (error) {
  check("email otp test runs", false, error.message);
} finally {
  server.kill();
  inbox.close();
  await new Promise((resolve) => setTimeout(resolve, 400));
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
