// Console child tabs: verify the sidebar model is nested and every requested
// child tab is actually wired to a panel. No server calls; this runs with the
// other smoke suites but is a source-level guard against a missing nav link.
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
    console.log(`FAIL  ${name}${extra ? ` — ${extra}` : ""}`);
  }
}

const shell = read("src/components/product/ConsoleShell.tsx");
const owner = read("src/components/product/OwnerPage.tsx");
const admin = read("src/components/product/AdminPage.tsx");
const history = read("src/components/product/owner/HistoryPanel.tsx");
const reviews = read("src/components/product/admin/ReviewsPanel.tsx");

check("sidebar supports nested children", shell.includes("children?: ConsoleNavChild[]"));
check("sidebar renders a child list", shell.includes("aria-label={`${item.label} sections`}"));

check("owner Dashboard → My plan", owner.includes('id: "my-plan"') && owner.includes("<OwnerPlanPanel"));
check("owner Reviews → Categories", owner.includes('id: "texts-categories"'));
check("owner Digital Menu → Activity log", owner.includes('id: "menu-activity"') && owner.includes('kindFilter="menu"'));
check("owner Waiting Queue → Activity log", owner.includes('id: "queue-activity"') && owner.includes('kindFilter="queue"'));

check("admin Reviews → Categories", admin.includes('id: "reviews-categories"') && admin.includes('section={view === "reviews-categories"'));
check("admin Plans → Editable plan", admin.includes('id: "plans-editable"') && admin.includes('<LiveSubscriptions'));
check("admin Digital Menu → Activity log", admin.includes('id: "business-menu-activity"') && admin.includes('module="menu"'));
check("admin Waiting Queue → Activity log", admin.includes('id: "business-queue-activity"') && admin.includes('module="queue"'));

check("owner activity can lock to one product", history.includes("kindFilter?: Kind"));
check(
  "menu and queue activity do not share panel state",
  owner.includes('key="menu-activity"') && owner.includes('key="queue-activity"')
);
check("admin reviews tab follows the sidebar", reviews.includes('section?: "reviews" | "categories"'));
check(
  "child panels exist",
  fs.existsSync(path.join(root, "src/components/product/owner/OwnerPlanPanel.tsx")) &&
    fs.existsSync(path.join(root, "src/components/product/admin/ModuleActivityPanel.tsx"))
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
