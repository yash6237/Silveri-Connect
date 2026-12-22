// Source-level guard for the high-level requests that are easy to regress.
// It does not replace the API suites; it checks the exact wiring the user asked for.
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..", "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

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

const routes = read("src/lib/routes.ts");
const login = read("src/components/product/LoginPage.tsx");
const ownerLogin = read("src/components/product/OwnerLoginPage.tsx");
const pricing = read("src/components/Pricing.tsx");
const netlify = read("netlify.toml");
const signup = read("server/signup.js");
const leads = read("src/components/product/admin/LeadsPanel.tsx");
const admin = read("src/components/product/AdminPage.tsx");
const owner = read("src/components/product/OwnerPage.tsx");

check("admin route exists", routes.includes('pathPart === "admin"') && routes.includes('return { name: "admin" }'));
check("owner login route exists", routes.includes('pathPart === "owner/login"') && routes.includes('name: "owner-login"'));
check("Scale form route exists", routes.includes('first === "contact" && second === "scale"') && routes.includes('name: "scale-contact"'));
check("login page has one email-first form", login.includes('type="email"') && login.includes('type="password"') && login.includes('unifiedLogin('));
check("login page has no role selector", !login.includes('Sign in as') && !login.includes('Select account type'));
check("login detects admin and owner from the response", login.includes('super_admin') && login.includes('/owner/'));
check("direct owner login uses the same email-detected page", ownerLogin.includes('LoginPage') && !ownerLogin.includes('defaultRole'));
check("Scale plan points to /contact/scale", pricing.includes('href="/contact/scale"') || pricing.includes("href='/contact/scale'"));

check("Netlify redirects cover /admin", netlify.includes('from = "/admin"'));
check("Netlify redirects cover /login", netlify.includes('from = "/login"'));
check("Netlify redirects cover /contact/scale", netlify.includes('from = "/contact/scale"'));
check("Netlify redirects cover owner routes", netlify.includes('from = "/owner/*"'));
check(
  "Netlify redirects cover customer home, reward and history routes",
  netlify.includes('from = "/u/*"') &&
    netlify.includes('from = "/reward/*"') &&
    netlify.includes('from = "/customer/*"') &&
    netlify.includes('from = "/unavailable/*"') &&
    netlify.includes('from = "/thanks/*"')
);
check(
  "routes resolve both /c/:id and /customer/:id",
  routes.includes('first === "c" && second') && routes.includes('first === "customer" && second')
);

check("signup approval default is 24 hours", signup.includes('ttlMinutes("TOKEN_TTL_MINUTES", 1440)'));
check("password reset default is 15 minutes", signup.includes('ttlMinutes("RESET_TOKEN_TTL_MINUTES")') && signup.includes("fallback = 15"));

check("Leads Need reads message before why", leads.includes('return lead.message || lead.why || "";'));

check("admin QR review keeps the scoped stat grid", admin.includes('QR Review overview') && admin.includes("scopeStats.map"));
check("admin business list exposes linked-business editor", admin.includes("<LinkedBusinessEditor"));
check("owner history is wired", owner.includes("<HistoryPanel") && owner.includes('id: "history"'));
check("owner review categories child exists", owner.includes('id: "texts-categories"'));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
