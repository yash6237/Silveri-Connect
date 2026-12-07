import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const siteId = process.env.NETLIFY_SITE_ID ?? "54a1bdb0-f1e4-49d7-b5a8-8a7f54a74bc6";
const token = process.env.NETLIFY_AUTH_TOKEN;

if (!token) {
  console.error("NETLIFY_AUTH_TOKEN is not set.");
  process.exit(1);
}

if (!existsSync("dist/index.html")) {
  console.error("dist/index.html is missing. Run npm run build first.");
  process.exit(1);
}

const npx = process.platform === "win32" ? "npx.cmd" : "npx";
const result = spawnSync(
  npx,
  [
    "--yes",
    "netlify-cli@latest",
    "deploy",
    "--json",
    "--no-build",
    "--dir=dist",
    "--functions=netlify/functions",
    `--site=${siteId}`,
  ],
  {
    stdio: ["ignore", "pipe", "inherit"],
    env: process.env,
    encoding: "utf8",
    shell: process.platform === "win32",
  },
);

if (result.status !== 0) {
  process.exit(result.status ?? 1);
}

let deploy;
try {
  deploy = JSON.parse(result.stdout);
} catch {
  console.error(result.stdout);
  process.exit(1);
}

const response = await fetch(
  `https://api.netlify.com/api/v1/sites/${siteId}/deploys/${deploy.deploy_id}/restore`,
  {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: "{}",
  },
);

if (!response.ok) {
  console.error(`Publish failed: ${response.status}`);
  process.exit(1);
}

console.log(`Draft: ${deploy.deploy_url}`);
console.log("Live: https://silveri-connect.netlify.app");
