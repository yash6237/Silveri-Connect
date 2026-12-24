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
const owner = read("src/components/product/OwnerPage.tsx") + read("src/components/product/owner/ProductSection.tsx");
const nav = read("src/components/Nav.tsx");
const testimonials = read("src/components/Testimonials.tsx");
const css = read("src/index.css");
const menuManager = read("src/components/product/owner/MenuManager.tsx");
const insightsPanel = read("src/components/product/owner/InsightsPanel.tsx");
const publicReview = read("src/components/product/PublicReviewPage.tsx");
const publicMenu = read("src/components/product/PublicMenuPage.tsx");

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

check("admin QR review keeps the scoped stat grid", admin.includes('"QR review clients"') && admin.includes("cards={") && admin.includes("scopeStats.map"));
check("All Business has count cards on top, before the linked businesses", admin.includes('label: "Plan expired", value: expired') && admin.indexOf("cards={") < admin.indexOf("<LinkedBusinessEditor"));
check("admin business list exposes linked-business editor", admin.includes("<LinkedBusinessEditor"));
check("owner history is wired", owner.includes("<HistoryPanel") && owner.includes('id: "history"'));
check("owner review categories child exists", owner.includes('id: "texts-categories"'));

check(
  "header has a static Book now button left of Start now",
  nav.indexOf("Book now") > -1 &&
    nav.indexOf("Book now") < nav.indexOf("Start now") &&
    /href="#start"[^>]*>\s*Book now/.test(nav)
);
check(
  "landing copy fixes broken spellings",
  !/\b(ialon|iilveri|itart)\b/i.test(testimonials) &&
    testimonials.includes("Salon · Mumbai") &&
    testimonials.includes("subject=Silveri%20Connect%20enquiry") &&
    testimonials.includes("Start now")
);
check("dashboard panels can shrink inside grids", /\.panel\s*\{[^}]*min-width:\s*0/.test(css));
check(
  "owner menu lists share the wrapping list layout",
  menuManager.includes("<ListLayout") &&
    menuManager.includes("<DataTable") &&
    menuManager.includes("flex flex-wrap gap-1.5") &&
    !menuManager.includes("â€")
);
check(
  "owner dashboard shows the user experience funnel",
  insightsPanel.includes("User experience") &&
    insightsPanel.includes("Was it easy?") &&
    insightsPanel.includes("data.ux.review") &&
    insightsPanel.includes("data.ux.queue") &&
    insightsPanel.includes("data.ux.menu")
);
check(
  "public flows send menu opens and one-tap ease answers",
  publicMenu.includes('type: "menu_view"') &&
    publicMenu.includes('type: "ease"') &&
    publicMenu.includes("eventSlugFor") &&
    publicMenu.includes("Was this menu easy to use?") &&
    !publicMenu.includes("placeOrder") &&
    publicReview.includes('type: "ease"') &&
    publicReview.includes("Was this easy to use?")
);

// A page without its rule works locally but is a 404 on the live site.
const pages = [...new Set([...routes.matchAll(/first === "([a-z-]+)"/g)].map((match) => match[1]))];
const unserved = pages.filter((page) => !new RegExp(`from = "/${page}(/[^"]*)?"`).test(netlify));
check(`every page of the app is served on the live site${unserved.length ? ` (missing: ${unserved.join(", ")})` : ""}`, pages.length > 20 && unserved.length === 0);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
