// Local-only: Phase M/2 — catalogue shape, Starter singles, Growth combos, Scale.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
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

const res = await fetch(`${BASE}/api/public/plans`);
const plans = (await res.json()).plans || [];
check("public plan catalogue loads", res.status === 200 && plans.length > 10, `${plans.length} plans`);

const singles = plans.filter((plan) => plan.tier === "starter" && (plan.products || []).length === 1);
const singleLabels = singles.map((plan) => plan.label.replace(/^Starter\s*-\s*/i, "")).sort();
check(
  "Starter sells exactly four single products",
  singles.length === 4 &&
    JSON.stringify(singleLabels) ===
      JSON.stringify(["Digital Menu", "Digital Reward", "Waiting Queue", "QR Review"].sort()),
  JSON.stringify(singleLabels)
);
check("Starter singles are priced", singles.every((plan) => plan.price > 0), JSON.stringify(singles.map((p) => p.price)));

const growth = plans.filter((plan) => plan.tier === "growth");
const pairs = growth.filter((plan) => (plan.products || []).length === 2);
check("Growth has all six combos", pairs.length >= 6, JSON.stringify(pairs.map((p) => p.products)));
check(
  "Growth combos contain only the four products",
  growth.every((plan) => (plan.products || []).every((p) => ["review", "menu", "queue", "rewards"].includes(p))),
  JSON.stringify(growth.map((p) => p.products))
);
check("Growth combos are priced", growth.every((plan) => plan.price > 0));

const scale = plans.filter((plan) => plan.tier === "scale");
check(
  "Scale is the all-products custom plan",
  scale.length > 0 && scale.every((plan) => (plan.products || []).length === 4),
  JSON.stringify(scale)
);

const requiredLabels = [
  "Growth - QR Review + Digital Menu + Waiting Queue",
  "Growth - QR Review + Digital Menu + Digital Reward",
  "Growth - QR Review + Waiting Queue + Digital Reward",
];
check(
  "growth combo labels are complete, not truncated",
  requiredLabels.every((label) => plans.some((plan) => plan.label === label)),
  JSON.stringify(plans.map((plan) => plan.label))
);

const forbidden = /\b(order|orders|nfc|hardware|appointment|private feedback)\b/i;
check(
  "no retired product appears in pricing",
  plans.every((plan) => !forbidden.test(plan.label)),
  JSON.stringify(plans.filter((p) => forbidden.test(p.label)).map((p) => p.label))
);

// Regression: live sites already had a stored catalogue containing only the
// four legacy plans. Public reads must merge in the shipped plans without an
// admin visit, and must not overwrite admin-edited legacy entries.
const { dbGet, dbSet, dbDel } = await import("../../server/store.js");
const PLAN_KEY = "plans/catalogue";
const previous = await dbGet(PLAN_KEY);
try {
  const legacyOnly = (previous?.items || []).filter((plan) => ["1m", "2m", "3m", "12m"].includes(plan.id));
  await dbSet(PLAN_KEY, {
    items: legacyOnly.length ? legacyOnly : [{ id: "1m", label: "1 month", months: 1, price: 0, active: true, tier: "custom" }],
    updatedAt: new Date().toISOString(),
  });
  const legacyRes = await fetch(`${BASE}/api/public/plans`);
  const legacyPlans = (await legacyRes.json()).plans || [];
  check(
    "legacy catalogue still surfaces current plans",
    legacyPlans.length > 10 && legacyPlans.some((plan) => plan.tier === "starter") && legacyPlans.some((plan) => plan.tier === "growth"),
    `${legacyPlans.length} plans`
  );
  // A catalogue saved under the old cap must get its full label back on read.
  if ((previous?.items || []).length) {
    const cut = previous.items.map((item) =>
      item.id === "growth-review-menu-queue" ? { ...item, label: item.label.slice(0, 40) } : item
    );
    await dbSet(PLAN_KEY, { ...previous, items: cut });
    const restoredRes = await fetch(`${BASE}/api/public/plans`);
    const restored = (await restoredRes.json()).plans || [];
    check(
      "truncated stored labels are restored",
      restored.some(
        (plan) =>
          plan.id === "growth-review-menu-queue" &&
          plan.label === "Growth - QR Review + Digital Menu + Waiting Queue"
      ),
      JSON.stringify(restored.find((plan) => plan.id === "growth-review-menu-queue")?.label)
    );
  }
  // A live catalogue from before the longer durations: blanks get a starting
  // price once, prices set by an admin stay.
  const stored = (yearly) => ({
    id: "starter-menu", label: "Starter - Digital Menu", months: 1, price: 1000, tier: "starter", features: ["menu"], active: true,
    ...(yearly === undefined ? {} : { prices: { monthly: 1000, quarterly: null, halfYearly: null, yearly } }),
  });
  const pricesAfter = async (doc) => {
    await dbSet(PLAN_KEY, doc);
    return (await (await fetch(`${BASE}/api/public/plans`)).json()).plans.find((plan) => plan.id === "starter-menu").prices;
  };
  const filled = await pricesAfter({ version: 2, items: [stored()] });
  check("older live catalogue gets longer durations from its own monthly price", filled.monthly === 1000 && filled.quarterly === 2849 && filled.halfYearly === 5399 && filled.yearly === 9599, JSON.stringify(filled));
  const kept = await pricesAfter({ version: 3, items: [stored(7777)] });
  check("a price set by an admin is not changed", kept.monthly === 1000 && kept.yearly === 7777, JSON.stringify(kept));
  const emptied = await pricesAfter({ version: 4, items: [stored(null)] });
  check("a price emptied later is not filled again", emptied.yearly === null, JSON.stringify(emptied));
} finally {
  if (previous) await dbSet(PLAN_KEY, previous);
  else await dbDel(PLAN_KEY);
}

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
