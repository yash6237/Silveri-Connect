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
  AUTH_RATE_LIMIT: "300",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "mail.db"),
  MAIL_WEBHOOK_URL: `http://127.0.0.1:${inbox.address().port}/`,
};
for (const key of ["RESEND_API_KEY", "NETLIFY", "NETLIFY_BLOBS_CONTEXT", "AWS_LAMBDA_FUNCTION_NAME", "LOCAL_STORE_FILE"]) {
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
  /* @@NEXT@@ */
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
