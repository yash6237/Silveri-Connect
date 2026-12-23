// Local-only: with QUEUE_OTP_MODE=off (the production fallback when no SMS
// provider is usable) a guest can join with just name + phone, no code, and
// can still leave while the queue is paused.
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-queue-off-"));
const port = 4212;
const base = `http://127.0.0.1:${port}`;
const env = {
  ...process.env,
  PORT: String(port),
  QUEUE_OTP_MODE: "off",
  ADMIN_PASSWORD: "smoke-admin-password",
  AUTH_SECRET: "smoke-secret-not-a-real-key",
  AUTH_RATE_LIMIT: "300",
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: path.join(dir, "queue-off.db"),
};
delete env.SMS_PROVIDER;
delete env.FAST2SMS_API_KEY;
delete env.WHATSAPP_PROVIDER;
delete env.NETLIFY;
delete env.NETLIFY_BLOBS_CONTEXT;
delete env.AWS_LAMBDA_FUNCTION_NAME;

const server = spawn(process.execPath, [path.join(root, "server", "index.js")], {
  cwd: root,
  env,
  stdio: "ignore",
});

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` - ${extra}` : ""}`);
  }
}

async function call(urlPath, { method = "GET", token, body } = {}) {
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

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
  throw new Error("queue-off smoke server did not start");
}

try {
  await waitForHealth();
  const admin = await call("/api/admin/login", {
    method: "POST",
    body: { password: env.ADMIN_PASSWORD },
  });
  const token = admin.json?.token;
  check("admin login", Boolean(token));

  const created = await call("/api/admin/restaurants", {
    method: "POST",
    token,
    body: {
      name: "Queue Off Smoke",
      brandName: "Queue Off",
      storeCode: "queue-off-01",
      city: "Pune",
      area: "Baner",
      address: "Baner, Pune",
      avgServiceMin: 7,
      phone: "9123456781",
      type: "salon",
      googleUrl: "https://maps.google.com/?q=queue-off",
      modules: { review: false, menu: false, queue: true },
    },
  });
  const store = created.json?.restaurant;
  check("store created", Boolean(store?.slug && store?.owner?.token), String(created.status));
  const slug = encodeURIComponent(store.slug);

  const before = await call(`/api/public/queue/${slug}`);
  check(
    "queue snapshot does not require OTP when mode is off",
    before.status === 200 && before.json?.loginRequired === false && before.json?.otp?.required === false,
    JSON.stringify(before.json?.otp)
  );

  const joined = await call(`/api/public/queue/${slug}/join`, {
    method: "POST",
    body: { name: "Walk In Guest", phone: "9876501234", partySize: 2 },
  });
  const entry = joined.json?.entry;
  check(
    "guest joins without a code and gets a token",
    joined.status === 201 && Boolean(entry?.id) && entry?.token === 1 && entry?.partySize === 2,
    JSON.stringify(joined.json)
  );
  check("join returns a customer session", Boolean(joined.json?.customerToken));

  const paused = await call(`/api/owner/queue/open?token=${encodeURIComponent(store.owner.token)}`, {
    method: "POST",
    body: { open: false },
  });
  check("owner can pause the queue", paused.status === 200 && paused.json?.open === false);

  const left = await call(`/api/public/queue/${slug}/leave`, {
    method: "POST",
    body: { entryId: entry?.id, reason: "Cancelled by customer" },
  });
  check(
    "guest can leave even while the queue is paused",
    left.status === 200 && left.json?.entry?.status === "cancelled",
    JSON.stringify(left.json)
  );
} catch (error) {
  check("queue-off server starts", false, error.message);
} finally {
  server.kill();
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
