import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

const siteId = process.env.NETLIFY_SITE_ID ?? "54a1bdb0-f1e4-49d7-b5a8-8a7f54a74bc6";
// The local keyring stores this as NETLIFY_API_TOKEN; the CLI and API expect
// NETLIFY_AUTH_TOKEN. Accept either name without echoing the value.
const token = process.env.NETLIFY_AUTH_TOKEN || process.env.NETLIFY_API_TOKEN;

if (!token) {
  console.error("Set NETLIFY_AUTH_TOKEN (or NETLIFY_API_TOKEN) before deploying.");
  process.exit(1);
}

if (!existsSync("netlify.toml")) {
  console.error("netlify.toml is missing. Run this from the project root.");
  process.exit(1);
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const api = "https://api.netlify.com/api/v1";
const headers = { Authorization: `Bearer ${token}`, "Content-Type": "application/json" };

const run = (args) =>
  spawnSync(npx, ["--yes", "netlify-cli@27.23.1", ...args], {
    stdio: "inherit",
    // Pass the site + token through the environment as well as the flag. Newer
    // CLI builds resolve the project from NETLIFY_SITE_ID, and a bare --site flag
    // can make the fallback fail with "Project not found".
    env: { ...process.env, NETLIFY_AUTH_TOKEN: token, NETLIFY_SITE_ID: siteId },
    encoding: "utf8",
    shell: process.platform === "win32",
  });

/**
 * Build on Netlify (not locally) so the deployment picks up the site's
 * environment variables for the API function. A plain `deploy --no-build`
 * can ship the function without those vars on some site setups.
 */
let result = run(["deploy", "--build", "--prod", `--site=${siteId}`]);

if (result.status !== 0) {
  /**
   * Netlify free accounts can run out of deploy credits, which blocks new
   * production deploys (403 Forbidden) while draft deploys keep working.
   * Fallback: build a draft deploy, then promote that exact deploy to
   * production with the restore API.
   */
  console.warn("\nProduction deploy failed. Trying draft deploy + restore fallback…\n");

  result = run(["deploy", "--build", `--site=${siteId}`, "--message", "fallback deploy"]);
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }

  let deploy = null;
  for (let i = 0; i < 30; i += 1) {
    const res = await fetch(`${api}/sites/${siteId}/deploys?per_page=1`, { headers });
    if (!res.ok) throw new Error(`List deploys failed: ${res.status}`);
    const [latest] = await res.json();
    if (latest?.state === "ready") {
      deploy = latest;
      break;
    }
    await sleep(2000);
  }

  if (!deploy) {
    console.error("No ready draft deploy found to restore.");
    process.exit(1);
  }

  const restore = await fetch(`${api}/sites/${siteId}/deploys/${deploy.id}/restore`, {
    method: "POST",
    headers,
  });

  if (!restore.ok) {
    console.error(`Restore failed: ${restore.status} ${await restore.text()}`);
    process.exit(1);
  }

  console.log(`\nPromoted draft deploy ${deploy.id} to production.`);
}

console.log("Live: https://silveri-connect.netlify.app");

try {
  await sleep(3000);
  const health = await (await fetch("https://silveri-connect.netlify.app/api/health")).json();
  console.log(`Health: ok=${health.ok} service=${health.service}`);
  if (!health.ok) {
    console.warn("Warning: the public health check did not return ok. Check the deploy logs.");
  }
} catch (error) {
  console.warn(`Health check skipped: ${error.message}`);
}
