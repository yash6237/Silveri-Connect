#!/usr/bin/env node
/**
 * Run every API smoke test against a throwaway server + throwaway database.
 *
 *   npm run test:smoke
 *   npm run test:smoke -- --keep      # keep the temp DB so you can inspect it
 *
 * Nothing here touches your real `server/.data/silveri.db` or the live site.
 * A fresh SQLite file is created in the OS temp folder, the API boots on a free
 * port, the tests run in order, and everything is removed at the end.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const keep = process.argv.includes("--keep");
const port = Number(process.env.SMOKE_PORT) || 4199;
const base = `http://127.0.0.1:${port}`;
const password = process.env.ADMIN_PASSWORD || "smoke-test-password";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-smoke-"));
const dbFile = path.join(dir, "smoke.db");

const env = {
  ...process.env,
  PORT: String(port),
  QUEUE_OTP_MODE: "dev",
  ADMIN_PASSWORD: password,
  // All suites share one loopback IP; the tighter production auth cap is not
  // what these tests are verifying.
  AUTH_RATE_LIMIT: "300",
  SMOKE_BASE: base,
  STORE_DRIVER: "sqlite",
  LOCAL_DB_FILE: dbFile,
};
delete env.LOCAL_STORE_FILE;
delete env.NETLIFY;
delete env.NETLIFY_BLOBS_CONTEXT;
delete env.AWS_LAMBDA_FUNCTION_NAME;

const serverLog = [];
const server = spawn(process.execPath, [path.join(root, "server", "index.js")], {
  cwd: root,
  env,
  stdio: ["ignore", "pipe", "pipe"],
});
server.stdout.on("data", (chunk) => serverLog.push(chunk.toString()));
server.stderr.on("data", (chunk) => serverLog.push(chunk.toString()));

function stopServer() {
  if (server.exitCode !== null) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, 5000);
    server.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    server.kill();
  });
}

/* Windows keeps the SQLite file locked for a moment after the child exits, so
 * removing the temp folder needs a short retry loop instead of a hard crash. */
async function removeTempDir(target) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    try {
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
      return;
    } catch (error) {
      if (attempt === 9) {
        console.warn(`Could not remove temp folder ${target}: ${error.message}`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }
}

process.on("SIGINT", () => {
  stopServer();
  process.exit(130);
});

async function waitForHealth(timeoutMs = 20000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(`${base}/api/health`);
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`The API did not answer on ${base} within ${timeoutMs}ms`);
}

function run(file) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [path.join(import.meta.dirname, file)], {
    cwd: root,
    env,
    stdio: "inherit",
  });
  return { file, ok: result.status === 0, ms: Date.now() - started };
}

const results = [];
let health = null;

try {
  health = await waitForHealth();
  console.log(`API on ${base} · health ok=${health.ok}`);

  // The store driver test needs no server, so it runs on its own temp files.
  results.push(run("smoke-sqlite.mjs"));
  results.push(run("smoke-netlify-binary.mjs"));
  results.push(run("smoke-daily-job.mjs"));
  results.push(run("smoke-resolve.mjs"));
  results.push(run("smoke-search.mjs"));
  results.push(run("smoke-queue.mjs"));
  results.push(run("smoke-queue-lifecycle.mjs"));
  results.push(run("smoke-queue-off.mjs"));
  results.push(run("smoke-rewards.mjs"));
  results.push(run("smoke-user-pages.mjs"));
  results.push(run("smoke-entitlements.mjs"));
  results.push(run("smoke-insights.mjs"));
  results.push(run("smoke-migration.mjs"));
  results.push(run("smoke-security.mjs"));
  results.push(run("smoke-demo-removal.mjs"));
  results.push(run("smoke-pricing.mjs"));
  results.push(run("smoke-pin-login.mjs"));
  results.push(run("smoke-customer-login.mjs"));
  results.push(run("smoke-client-pages.mjs"));
  results.push(run("smoke-client-pins.mjs"));
  results.push(run("smoke-client-emails.mjs"));
  results.push(run("smoke-test-logins.mjs"));
  results.push(run("smoke-custom-plan.mjs"));
  results.push(run("smoke-sitemap.mjs"));
  results.push(run("smoke-mail.mjs"));
  results.push(run("smoke-signup.mjs"));
  results.push(run("smoke-selection.mjs"));
  results.push(run("smoke-pins.mjs"));
  results.push(run("smoke-customer-auth.mjs"));
  results.push(run("smoke-prod-otp.mjs"));
  results.push(run("smoke-otp-cap.mjs"));
  results.push(run("smoke-dec13.mjs"));
  results.push(run("smoke-owner-history.mjs"));
  results.push(run("smoke-activity-log.mjs"));
  results.push(run("smoke-client-changes.mjs"));
  results.push(run("smoke-admin-manage.mjs"));
  results.push(run("smoke-mail-flows.mjs"));
  results.push(run("smoke-smtp.mjs"));
  results.push(run("smoke-email-otp.mjs"));
  results.push(run("smoke-linked-businesses.mjs"));
  results.push(run("smoke-console-subtabs.mjs"));
  results.push(run("smoke-admin-roles.mjs"));
  results.push(run("smoke-request-checklist.mjs"));
  results.push(run("smoke-business-fixes.mjs"));
  results.push(run("smoke-mirror.mjs"));
} catch (error) {
  console.error(String(error.message || error));
  console.error("\n--- server output ---\n" + serverLog.join(""));
  process.exitCode = 1;
} finally {
  await stopServer();
}

if (results.length) {
  const failed = results.filter((r) => !r.ok);
  console.log("\n=== smoke summary ===");
  for (const r of results) {
    console.log(`${r.ok ? "PASS" : "FAIL"}  ${r.file}  (${(r.ms / 1000).toFixed(1)}s)`);
  }
  if (failed.length) {
    console.error(`\n${failed.length} test file(s) failed.`);
    process.exitCode = 1;
  } else {
    console.log("\nAll smoke tests passed.");
  }
}

if (keep) {
  console.log(`Temp database kept: ${dbFile}`);
} else {
  await removeTempDir(dir);
}
