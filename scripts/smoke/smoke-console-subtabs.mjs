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
const owner = read("src/components/product/OwnerPage.tsx") + read("src/components/product/owner/ProductSection.tsx");
const admin = read("src/components/product/AdminPage.tsx");
const history = read("src/components/product/owner/HistoryPanel.tsx");
const reviews = read("src/components/product/admin/ReviewsPanel.tsx");
const menuManager = read("src/components/product/owner/MenuManager.tsx");
const customers = read("src/components/product/owner/CustomersPanel.tsx");
const ownerReviews = read("src/components/product/owner/OwnerReviewsPanel.tsx");

check("sidebar supports nested children", shell.includes("children?: ConsoleNavChild[]"));
check("sidebar renders a child list", shell.includes("aria-label={`${item.label} sections`}"));

check("sidebar children open on click, not hover", shell.includes("setOpenParent(item.id)") && !shell.includes("onMouseEnter"));
check("owner Dashboard → My plan", owner.includes('id: "my-plan"') && owner.includes("<OwnerPlanPanel"));
check("owner Reviews → Categories", owner.includes('id: "texts-categories"'));
check("owner Digital Menu has preset categories", owner.includes("<MenuManager") && menuManager.includes("MENU_PRESETS"));
check(
  "owner Digital Menu → Category, Menu items, Activity log",
  ['id: "menu-categories"', 'id: "menu"', 'id: "menu-activity"'].every((id) => owner.includes(id))
);
check(
  "owner Waiting Queue → Live queue, Queue users, Waiting list, Activity log",
  ['id: "queue"', 'id: "queue-users"', 'id: "queue-waiting"', 'id: "queue-activity"'].every((id) => owner.includes(id)) &&
    owner.includes("<QueueConsole credential={credential} />") && owner.includes("<QueueUsers")
);
check(
  "owner Digital Rewards → User rewards, Activity log",
  owner.includes('id: "rewards-activity"') && owner.includes("<RewardConsole credential={credential} />")
);
check("single product plan opens its own read-only page", owner.includes('tier === "single"') && owner.includes("<SingleOwnerPage"));

check("admin Reviews → Categories", admin.includes('id: "reviews-categories"') && admin.includes('section={view === "reviews-categories"'));
check(
  "admin Plans → Plans, Activity log, Notifications",
  admin.includes('id: "plans-activity"') && admin.includes('id: "plans-notifications"') && admin.includes("<PlansPanel") && admin.includes("<LiveSubscriptions")
);
check("admin Digital Menu → Activity log", admin.includes('id: "business-menu-activity"') && admin.includes('module="menu"'));
check("admin Waiting Queue → Activity log", admin.includes('id: "business-queue-activity"') && admin.includes('module="queue"'));

check("owner activity can lock to one product", history.includes("kindFilter?: Kind"));
check("owner history shows all rows by default with sort", history.includes('side: kindFilter ? undefined : "client"') && history.includes("Newest first") && history.includes("Oldest first"));
check(
  "owner dashboard reuses the admin rating donut",
  owner.includes("<RatingDonut") && owner.includes("My products")
);
check(
  "owner search follows the super-admin pattern",
  [customers, ownerReviews, reviews].every((page) => page.includes("<ListLayout") && page.includes("<FilterDates"))
);
check(
  "owner customer tables carry scan metadata",
  customers.includes("Scans") && customers.includes("Device") && ownerReviews.includes("Scans")
);
check("admin reviews tab follows the sidebar", reviews.includes('section: "reviews" | "categories"'));
check(
  "child panels exist",
  fs.existsSync(path.join(root, "src/components/product/owner/OwnerPlanPanel.tsx")) &&
    fs.existsSync(path.join(root, "src/components/product/admin/ModuleActivityPanel.tsx"))
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
