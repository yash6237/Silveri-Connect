// Local-only: Phase L — migration on a throwaway DB, twice, with a rerun check.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "silveri-migrate-"));
process.env.STORE_DRIVER = "sqlite";
process.env.LOCAL_DB_FILE = path.join(dir, "migrate.db");
delete process.env.LOCAL_STORE_FILE;
delete process.env.NETLIFY;
delete process.env.NETLIFY_BLOBS_CONTEXT;
delete process.env.AWS_LAMBDA_FUNCTION_NAME;

const { dbGet, dbList, dbSet } = await import("../../server/store.js");
const { productsFrom, tierFrom, migrate } = await import("../migrate-2026-12-21.mjs");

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

check("modules derive bought products", JSON.stringify(productsFrom({ modules: { review: true, queue: true } })) === JSON.stringify(["review", "queue"]));
check("loyalty alias means reward", JSON.stringify(productsFrom({ features: ["loyalty"] })) === JSON.stringify(["rewards"]));
check("reward stays off by default", !productsFrom({ features: ["review"] }).includes("rewards"));
check("one product is starter", tierFrom({}, null, ["review"]) === "starter");
check("two products are growth", tierFrom({}, null, ["review", "menu"]) === "growth");
check("no products is free", tierFrom({}, null, []) === "free");
check("explicit scale tier wins", tierFrom({ subscription: { tier: "scale" } }, null, ["review"]) === "scale");

await dbSet("rest/a", {
  id: "a",
  name: "Legacy Modules",
  modules: { review: true, menu: false, queue: true, rewards: false },
  subscription: { plan: "1m" },
  ownerToken: "legacy-a",
  owner: { token: "legacy-a" },
});
await dbSet("rest/b", {
  id: "b",
  name: "Legacy Alias",
  features: ["loyalty", "review"],
  modules: { review: false, menu: true, queue: false, rewards: false },
  subscription: { plan: "1m" },
  ownerToken: "legacy-b",
  owner: { token: "legacy-b" },
});
await dbSet("rest/c", {
  id: "c",
  name: "Already Current",
  features: ["review", "menu", "queue", "rewards"],
  modules: { review: true, menu: true, queue: true, rewards: true },
  subscription: { plan: "growth-all", tier: "growth" },
  tier: "growth",
  ownerToken: "legacy-c",
  owner: { token: "legacy-c" },
});

const first = await migrate();
check("all businesses were scanned", first.businesses === 3, JSON.stringify(first));
check("plan catalogue seeded", first.plans >= 19, JSON.stringify(first));
check("products and tiers were written", first.productWrites >= 1 && first.tierWrites >= 2, JSON.stringify(first));

const a = await dbGet("rest/a");
check("modules become enabledProducts", JSON.stringify(a?.enabledProducts) === JSON.stringify(["review", "queue"]), JSON.stringify(a?.enabledProducts));
check("legacy plan tier normalised", a?.subscription?.tier === "custom", JSON.stringify(a?.subscription));
check("old fields kept", a?.modules?.review === true && a?.ownerToken === "legacy-a", JSON.stringify({ modules: a?.modules, ownerToken: a?.ownerToken }));

const b = await dbGet("rest/b");
check("loyalty alias becomes rewards", JSON.stringify(b?.enabledProducts) === JSON.stringify(["review", "menu", "rewards"]), JSON.stringify(b?.enabledProducts));
check("alias preserved, not deleted", Array.isArray(b?.legacyFeatureAliases) && b.legacyFeatureAliases.includes("loyalty"), JSON.stringify(b?.legacyFeatureAliases));

const c = await dbGet("rest/c");
check("current business unchanged", JSON.stringify(c?.enabledProducts) === JSON.stringify(["review", "menu", "queue", "rewards"]) && c?.subscription?.tier === "growth", JSON.stringify(c?.enabledProducts));

const second = await migrate();
check("rerun writes nothing", second.productWrites === 0 && second.tierWrites === 0 && second.aliasWrites === 0, JSON.stringify(second));
check("rerun still scans every business", second.businesses === 3, JSON.stringify(second));
check("reward families stay lazy", (await dbList("reward")).length === 0, "reward keys were created");

// Windows keeps the SQLite file locked briefly after the last handle closes.
for (let attempt = 0; attempt < 10; attempt += 1) {
  try {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 150 });
    break;
  } catch {
    if (attempt === 9) console.warn("Could not remove migration temp DB; leaving it in the temp folder.");
    else await new Promise((resolve) => setTimeout(resolve, 250));
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
