// Local-only: Phase M/1 — no user-visible Demo strings or /demo route.
// Internal `silveri-demo` / `demoRating` flags and the "Sample" honesty label
// on a not-yet-rated store are documented exceptions, not demo CTAs.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (/\.(tsx?|html)$/.test(entry.name)) out.push(full);
  }
  return out;
}

// Capitalised "Demo" in copy, or a lowercase marketing phrase. Internal flags
// use lowercase `demo` identifiers/values and are deliberately not matched.
const VISIBLE_DEMO = /\bDemo\b|\bBook (a )?demo\b|\bTry (the )?demo\b|\bStart demo\b|\bLive demo\b/;
const INTERNAL = /silveri-demo|demoRating|demo_business|isDemo|sample score|Sample/;
const offenders = [];
for (const file of walk(path.join(ROOT, "src"))) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    if (/^(\/\/|\*|\/\*)/.test(trimmed)) return;
    if (INTERNAL.test(line)) return;
    if (VISIBLE_DEMO.test(line)) offenders.push(`${path.relative(ROOT, file)}:${index + 1}`);
  });
}
const indexHtml = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
if (VISIBLE_DEMO.test(indexHtml)) offenders.push("index.html");

check("no user-visible demo strings", offenders.length === 0, offenders.join(", "));

// The API builds public rating labels that land in page meta and JSON-LD, so
// the server side of that copy is checked too (source-only scan skipped it).
const serverApp = fs.readFileSync(path.join(ROOT, "server", "app.js"), "utf8");
check("no Demo label in public API copy", !/`Demo\s*·/.test(serverApp));
check(
  "no visible Demo copy in the built-in preview store",
  !/["'][^"'\n]*\bDemo\b[^"'\n]*["']/.test(serverApp)
);
check("built-in preview store code is not 'demo'", !/storeCode:\s*["']demo["']/.test(serverApp));

const routes = fs.readFileSync(path.join(ROOT, "src", "lib", "routes.ts"), "utf8");
check("no /demo route", !/["']\/demo["']/.test(routes) && !/name:\s*["']demo["']/.test(routes));

const app = fs.readFileSync(path.join(ROOT, "src", "App.tsx"), "utf8");
check("no demo page component wired", !/DemoPage|DemoLink|BookDemo/.test(app));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
