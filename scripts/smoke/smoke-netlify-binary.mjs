// Regression guard for the Netlify function binary adapter:
// Express sends uploaded logos/menu photos as raw image Buffers. serverless-http
// must base64-encode them (isBase64Encoded=true); otherwise Netlify receives a
// UTF-8 decoded string with replacement characters and every uploaded image is
// broken in production even though the local Express server looks fine.
import fs from "node:fs";
import path from "node:path";
import express from "express";
import serverless from "serverless-http";
import { normalizeBusiness } from "../../server/business.js";
import { cleanLogoUrl, normalizeMediaUrl } from "../../server/media-url.js";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` - ${String(extra).slice(0, 220)}` : ""}`);
  }
}

const apiFnSource = fs.readFileSync(path.join(ROOT, "netlify/functions/api.js"), "utf8");
check(
  "Netlify API function marks image responses as binary",
  /serverless\(app,\s*\{[\s\S]{0,500}binary:\s*\[["']image\/\*["']\]/.test(apiFnSource)
);

const sample = Buffer.from(
  "89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489",
  "hex"
);
const app = express();
app.get("/api/media2/:id", (_req, res) => {
  res.set("Content-Type", "image/png");
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  res.send(sample);
});
const handler = serverless(app, { binary: ["image/*"] });
const event = {
  httpMethod: "GET",
  path: "/api/media2/img_test123",
  headers: { host: "localhost" },
  queryStringParameters: {},
  body: null,
  isBase64Encoded: false,
};
const out = await handler(event, {});
const decoded = Buffer.from(String(out.body || ""), "base64");
check(
  "binary adapter returns base64-encoded image bytes",
  out.statusCode === 200 &&
    out.isBase64Encoded === true &&
    String(out.headers?.["content-type"] || "").startsWith("image/png") &&
    decoded.equals(sample),
  `status=${out.statusCode} b64=${out.isBase64Encoded} type=${out.headers?.["content-type"]} bytes=${decoded.length}`
);

check(
  "media URL helper canonicalizes old paths to /api/media2 and keeps https",
  normalizeMediaUrl("/api/media/img_old123") === "/api/media2/img_old123" &&
    normalizeMediaUrl("/api/media2/img_new123") === "/api/media2/img_new123" &&
    normalizeMediaUrl("javascript:alert(1)") === "" &&
    cleanLogoUrl("https://cdn.example.com/logo.png") === "https://cdn.example.com/logo.png" &&
    cleanLogoUrl("http://insecure.example/logo.png") === ""
);

const legacy = normalizeBusiness({
  name: "Legacy Logo Store",
  logo: "/api/media/img_legacy123",
  menu: {
    sections: [
      {
        id: "sec_1",
        name: "Chai",
        items: [
          {
            id: "itm_1",
            name: "Cutting",
            image: "/api/media/img_menu123",
          },
        ],
      },
    ],
  },
});
check(
  "stored legacy media URLs are emitted through the binary-safe path",
  legacy.logo === "/api/media2/img_legacy123" &&
    legacy.menu.sections[0].items[0].image === "/api/media2/img_menu123"
);
// Menu saves use the same helper; external https links are preserved and
// unsafe schemes are stripped.
check(
  "menu image URLs canonicalize through the same helper",
  cleanLogoUrl("/api/media/img_menu123") === "/api/media2/img_menu123" &&
    cleanLogoUrl("/api/media2/img_menu123") === "/api/media2/img_menu123" &&
    cleanLogoUrl("https://cdn.example.com/dish.jpg") === "https://cdn.example.com/dish.jpg" &&
    cleanLogoUrl("data:image/svg+xml,<svg>") === ""
);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);

