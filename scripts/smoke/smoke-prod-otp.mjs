// Local-only: a dev OTP mode must never return the code on a hosted server.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-prod-otp-"));
const port = 4211;
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(port),
  QUEUE_OTP_MODE: "dev",
  AUTH_SECRET: "smoke-secret-not-a-real-key",
  ADMIN_PASSWORD: "smoke-admin-password",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "prod.db"),
};
delete env.NETLIFY;
delete env.NETLIFY_BLOBS_CONTEXT;
delete env.AWS_LAMBDA_FUNCTION_NAME;

const server = spawn(process.execPath, [path.join(root, "server", "index.js")], {
  cwd: root,
  env,
  stdio: "ignore",
});

async function waitForHealth() {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return;
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("production-mode smoke server did not start");
}

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) { pass += 1; console.log(`PASS  ${name}`); }
  else { fail += 1; console.log(`FAIL  ${name}${extra ? ` - ${extra}` : ""}`); }
}

try {
  await waitForHealth();
  for (const endpoint of ["/api/customer/otp/request", "/api/public/queue/silveri-demo/otp"]) {
    const res = await fetch(`${base}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone: "9876543210" }),
    });
    const json = await res.json().catch(() => ({}));
    check(
      `${endpoint} never leaks a dev code in production`,
      res.status === 200 && !("devCode" in json),
      JSON.stringify(json)
    );
  }
} catch (error) {
  check("production OTP server starts", false, error.message);
} finally {
  server.kill();
  fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
