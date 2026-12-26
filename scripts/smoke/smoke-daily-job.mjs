// The daily Netlify job, called the way Netlify calls it, and what it leaves
// behind: grace days still count, and a renewed client gets back in.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-daily-"));
for (const key of ["SMTP_USER", "SMTP_PASS", "RESEND_API_KEY", "MAIL_WEBHOOK_URL", "NETLIFY", "NETLIFY_BLOBS_CONTEXT", "LOCAL_STORE_FILE", "CRON_SECRET"]) {
  delete process.env[key];
}
Object.assign(process.env, {
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "daily.db"),
  ADMIN_EMAIL: "admin@example.test",
  ADMIN_PASSWORD: "smoke-admin-password",
  AUTH_RATE_LIMIT: "300",
});

let pass = 0;
let fail = 0;
function check(name, ok, extra) {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${!ok && extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`);
}

const { app } = await import("../../server/app.js");
const { handler } = await import("../../netlify/functions/expire-subscriptions.js");
const server = app.listen(0, "127.0.0.1");
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
async function call(url, { method = "GET", token, body } = {}) {
  const res = await fetch(`${base}${url}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const blobs = Buffer.from(JSON.stringify({ url: "http://127.0.0.1:9", token: "t" })).toString("base64");
const job = (headers = {}, extra = {}) =>
  handler({ httpMethod: "POST", headers, queryStringParameters: {}, body: JSON.stringify({ next_run: "2030-01-01T00:00:00.000Z" }), blobs, ...extra });
const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);

try {
  const admin = (await call("/api/auth/login", { method: "POST", body: { email: "admin@example.test", password: "smoke-admin-password" } })).json.token;
  const shop = async (name, days) =>
    (await call("/api/admin/restaurants", {
      method: "POST",
      token: admin,
      body: { name, googleUrl: "https://maps.example.com/m", ownerEmail: `${name.toLowerCase()}@example.test`, ownerPassword: "secret123", plan: "starter-review", endDate: inDays(days) },
    })).json.restaurant;
  const canUse = async (name) => {
    const login = await call("/api/auth/login", { method: "POST", body: { email: `${name.toLowerCase()}@example.test`, password: "secret123" } });
    if (!login.json?.token) return `login ${login.status}`;
    const res = await call("/api/owner/scans", { token: login.json.token });
    return res.status === 200 ? "open" : `owner ${res.status}`;
  };
  await call("/api/admin/settings", { method: "PUT", token: admin, body: { graceDays: 3 } });
  await shop("Ingrace", -2);
  const ended = await shop("Ended", -10);
  await shop("Running", 30);
  check("a client in the grace days has access before the job", (await canUse("Ingrace")) === "open", await canUse("Ingrace"));

  check("a stranger's call is refused", (await job()).statusCode === 401);
  const run = await job({ "x-nf-event": "schedule", "user-agent": "Netlify Clockwork" });
  const result = JSON.parse(run.body.startsWith("{") ? run.body : "{}");
  check("Netlify's daily call runs the job", run.statusCode === 200 && result.checked === 3, run);
  check("the reminder step ran too", Boolean(result.reminders) && "on" in result.reminders, result);

  check("grace days still count after the job", (await canUse("Ingrace")) === "open", await canUse("Ingrace"));
  check("a client past the grace days is stopped", (await canUse("Ended")) !== "open");
  check("a running client is untouched", (await canUse("Running")) === "open");

  await call(`/api/admin/restaurants/${ended.id}`, { method: "PATCH", token: admin, body: { endDate: inDays(30) } });
  check("a renewed client gets back in", (await canUse("Ended")) === "open", await canUse("Ended"));
  const again = JSON.parse((await job({ "x-nf-event": "schedule" })).body);
  check("a second run does not stop the renewed client", again.expired === 0 && (await canUse("Ended")) === "open", again);
} catch (error) {
  check("daily job test runs", false, error.message);
}
server.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
