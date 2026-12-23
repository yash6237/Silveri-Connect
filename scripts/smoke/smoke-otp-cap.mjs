// Every OTP that can cost money counts towards the per-business daily limit,
// on the queue, customer sign-in and reward endpoints alike.
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-otp-cap-"));
const port = 4213;
const base = `http://127.0.0.1:${port}`;
let delivered = 0;
const sms = http.createServer((req, res) => {
  req.resume();
  req.on("end", () => {
    delivered += 1;
    res.end("{}");
  });
});
await new Promise((resolve) => sms.listen(0, "127.0.0.1", resolve));

const env = {
  ...process.env,
  PORT: String(port),
  QUEUE_OTP_MODE: "sms",
  QUEUE_OTP_STORE_CAP: "2",
  SMS_PROVIDER: "webhook",
  SMS_WEBHOOK_URL: `http://127.0.0.1:${sms.address().port}`,
  AUTH_SECRET: "smoke-secret-not-a-real-key",
  ADMIN_EMAIL: "admin@example.test",
  ADMIN_PASSWORD: "smoke-admin-password",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "cap.db"),
};
for (const key of ["NETLIFY", "NETLIFY_BLOBS_CONTEXT", "AWS_LAMBDA_FUNCTION_NAME", "WHATSAPP_PROVIDER"]) delete env[key];
const server = spawn(process.execPath, [path.join(root, "server", "index.js")], { cwd: root, env, stdio: "ignore" });

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) { pass += 1; console.log(`PASS  ${name}`); }
  else { fail += 1; console.log(`FAIL  ${name}${extra ? ` - ${JSON.stringify(extra)}` : ""}`); }
}
async function post(url, body, token = "") {
  const res = await fetch(`${base}${url}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

try {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    if (await fetch(`${base}/api/health`).then((res) => res.ok, () => false)) break;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  const admin = (await post("/api/auth/login", { email: env.ADMIN_EMAIL, password: env.ADMIN_PASSWORD })).json.token;
  const store = (
    await post(
      "/api/admin/restaurants",
      {
        name: "Cap Cafe",
        storeCode: "cap-cafe",
        googleUrl: "https://maps.example.com/x",
        modules: { review: true, menu: true, queue: true, rewards: true },
        plan: "growth-all",
      },
      admin
    )
  ).json.restaurant;
  const first = await post("/api/customer/otp/request", { phone: "9811100001", businessId: store.id });
  check("sign-in OTP is delivered without showing the code", first.status === 200 && !("devCode" in first.json) && delivered === 1, first);
  const second = await post("/api/public/reward/otp", { phone: "9811100002", businessId: store.id });
  check("reward OTP is delivered", second.status === 200 && delivered === 2, second);
  const third = await post("/api/customer/otp/request", { phone: "9811100003", businessId: store.id });
  check("sign-in OTP stops at the daily limit", third.status === 429 && delivered === 2, third);
  const fourth = await post("/api/public/queue/cap-cafe/otp", { phone: "9811100004" });
  check("queue OTP shares the same limit", fourth.status === 429 && delivered === 2, fourth);
} catch (error) {
  check("OTP limit server runs", false, error.message);
} finally {
  server.kill();
  sms.close();
  await new Promise((resolve) => setTimeout(resolve, 300));
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail > 0 ? 1 : 0);
