// Mail-dependent flows with a local webhook standing in for the mail provider:
// signup email confirmation. No real mail leaves this machine.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-mail-"));
const port = Number(process.env.SMOKE_PORT || 4199) + 100;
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
  ADMIN_EMAIL: "admin@example.test",
  ADMIN_NOTIFY_EMAIL: "alerts@example.test",
  AUTH_RATE_LIMIT: "300",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "mail.db"),
  MAIL_WEBHOOK_URL: `http://127.0.0.1:${inbox.address().port}/`,
};
for (const key of ["RESEND_API_KEY", "SMTP_USER", "SMTP_PASS", "NETLIFY", "NETLIFY_BLOBS_CONTEXT", "AWS_LAMBDA_FUNCTION_NAME", "LOCAL_STORE_FILE"]) {
  delete env[key];
}
const server = spawn(process.execPath, [path.join(root, "server", "index.js")], { cwd: root, env, stdio: "ignore" });

let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`);
}
async function call(url, { method = "GET", token, body } = {}) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const post = (url, body, token) => call(url, { method: "POST", body, token });

try {
  for (let i = 0; i < 80; i += 1) {
    if (await fetch(`${base}/api/health`).then((res) => res.ok, () => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const admin = (await post("/api/admin/login", { password: "smoke-admin-password" })).json?.token;
  const signup = (email) =>
    post("/api/signup", { email, password: "secret123", businessName: "Mail Cafe", ownerName: "Mail Owner", selectedProduct: "all" });
  const login = (email) => post("/api/auth/login", { email, password: "secret123" });

  const one = "confirm@example.test";
  const created = await signup(one);
  const mail = mails.find((row) => row.to === one);
  const token = decodeURIComponent(mail?.text?.match(/token=([^\s]+)/)?.[1] || "");
  check("signup sends a confirmation link", created.json?.emailSent === true && Boolean(token), created.json);
  check("signup alert goes to the alert inbox", mails.some((row) => row.to === "alerts@example.test"), mails.map((row) => row.to));
  check("nothing is mailed to the admin login name", !mails.some((row) => row.to === "admin@example.test"));
  check("the link token is never in the API answer", !JSON.stringify(created.json).includes(token));
  await post(`/api/admin/signups/${created.json.request.id}/approve`, {}, admin);
  const early = await login(one);
  check("approved but unconfirmed owner cannot sign in", early.status === 403 && early.json?.signupStatus === "email_unconfirmed", early);
  check("wrong token is refused", (await post("/api/signup/confirm", { token: "nope" })).status === 400);
  check("right token confirms", (await post("/api/signup/confirm", { token })).status === 200);
  check("token works once", (await post("/api/signup/confirm", { token })).status === 400);
  check("confirmed and approved owner signs in", (await login(one)).status === 200);

  const two = "waiting@example.test";
  const second = await signup(two);
  const secondToken = decodeURIComponent(mails.find((row) => row.to === two).text.match(/token=([^\s]+)/)[1]);
  await post("/api/signup/confirm", { token: secondToken });
  check("confirmed but unapproved owner cannot sign in", (await login(two)).status === 403);
  const count = mails.length;
  await post("/api/signup/resend", { email: two });
  await post("/api/signup/resend", { email: "nobody@example.test" });
  check("resend sends nothing to a confirmed or unknown email", mails.length === count);

  failMail = true;
  const three = "broken@example.test";
  const third = await signup(three);
  check("a failed mail is not reported as sent", third.json?.emailSent === false, third.json);
  failMail = false;
  await post(`/api/admin/signups/${third.json.request.id}/approve`, {}, admin);
  check("a failed mail never locks an approved owner out", (await login(three)).status === 200);
  const rows = (await call("/api/admin/signups", { token: admin })).json;
  check("admin list has no token hash", !JSON.stringify(rows).includes("emailTokenHash") && rows.mailConfigured === true);
  check("second signup stays pending", rows.signups.find((row) => row.id === second.json.request.id)?.status === "pending");
  const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
  const shop = (name, days) =>
    post("/api/admin/restaurants", { name, googleUrl: "https://maps.example.com/m", ownerEmail: `${name.toLowerCase()}@example.test`, ownerPassword: "secret123", plan: "starter-review", endDate: inDays(days) }, admin);
  const near = (await shop("Nearend", 4)).json.restaurant;
  await shop("Farend", 40);
  const run = async () => (await post("/api/admin/expire-subscriptions", {}, admin)).json;
  const reminded = () => mails.filter((row) => row.to === "nearend@example.test").length;
  const defaults = (await call("/api/admin/settings", { token: admin })).json.settings;
  check("reminders are off by default", defaults.remindersOn === false);
  await run();
  check("no reminder goes out while it is off", reminded() === 0);
  const put = (body) => call("/api/admin/settings", { method: "PUT", token: admin, body });
  check("reminder days are checked", (await put({ reminderDays: 0 })).status === 400);
  await put({ reminderDays: 5, remindersOn: true });
  failMail = true;
  await run();
  const failed = (await call("/api/admin/reminders", { token: admin })).json.reminders[near.id];
  check("a failed reminder is recorded", Boolean(failed?.error) && !failed.sentAt, failed);
  failMail = false;
  await run();
  await run();
  check("a failed reminder is retried and then sent only once", reminded() === 1, mails.map((row) => row.to));
  check("a plan outside the window gets no mail", !mails.some((row) => row.to === "farend@example.test"));
  await call(`/api/admin/restaurants/${near.id}`, { method: "PATCH", token: admin, body: { endDate: inDays(3) } });
  await run();
  check("a new end date gets its own reminder", reminded() === 2);

  const known = await post("/api/owner/forgot", { email: one });
  const unknown = await post("/api/owner/forgot", { email: "nobody@example.test" });
  const resetToken = decodeURIComponent(
    mails.filter((row) => row.to === one).at(-1).text.match(/reset\?token=([^\s]+)/)?.[1] || ""
  );
  check("reset link goes to the owner inbox", Boolean(resetToken));
  check("reset link is never in the API answer", !JSON.stringify(known.json).includes(resetToken), known.json);
  check("known and unknown emails get the same answer", JSON.stringify(known.json) === JSON.stringify(unknown.json));
  check("unknown email gets no mail", !mails.some((row) => row.to === "nobody@example.test"));
  check("short password rejected", (await post("/api/owner/reset", { token: resetToken, password: "123" })).status === 400);
  check("reset password works", (await post("/api/owner/reset", { token: resetToken, password: "brandnew123" })).status === 200);
  check("old password stops working", (await login(one)).status === 401);
  check("new password works", (await post("/api/auth/login", { email: one, password: "brandnew123" })).status === 200);
  check("reset link works once", (await post("/api/owner/reset", { token: resetToken, password: "another123" })).status === 410);
} catch (error) {
  check("mail flow test runs", false, error.message);
} finally {
  server.kill();
  inbox.close();
  await new Promise((resolve) => setTimeout(resolve, 400));
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
