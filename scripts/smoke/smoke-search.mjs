// Local-only: search + ratings must never invent a score.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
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

async function call(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: res.status, json };
}

const admin = await call("/api/admin/login", {
  method: "POST",
  body: { password: PASSWORD },
});
const token = admin.json.token;
check("admin login", Boolean(token));

const base = {
  googleUrl: "https://maps.google.com/?q=x",
  modules: { review: true, menu: true, queue: false },
  type: "restaurant",
};

async function makeStore(name, storeCode, brandName, city, area) {
  const res = await call("/api/admin/restaurants", {
    method: "POST",
    token,
    body: { ...base, name, brandName, storeCode, city, area, address: `${area}, ${city}` },
  });
  return res.json?.restaurant;
}

const amazonBlr = await makeStore("Amazon Fresh Koramangala", "amazon-koramangala-01", "Amazon Fresh", "Bengaluru", "Koramangala");
const amazonHyd = await makeStore("Amazon Fresh Gachibowli", "amazon-gachibowli-02", "Amazon Fresh", "Hyderabad", "Gachibowli");
const amazonMum = await makeStore("Amazon Fresh Andheri", "amazon-andheri-03", "Amazon Fresh", "Mumbai", "Andheri");
const solo = await makeStore("Solo Chai", "solo-chai-01", "Solo Chai", "Pune", "Kothrud");
check("stores created", Boolean(amazonBlr?.id && amazonHyd?.id && amazonMum?.id && solo?.id));

// Three real ratings on Koramangala, none anywhere else.
for (const rating of [5, 4, 4]) {
  const res = await call("/api/events", {
    method: "POST",
    body: { slug: "amazon-koramangala-01", type: "rate", rating },
  });
  check(`rate ${rating} accepted`, res.status === 201, String(res.status));
}

const search = await call("/api/public/search?q=amazon");
check("search finds the brand", search.json?.brands?.[0]?.name === "Amazon Fresh", JSON.stringify(search.json?.brands?.[0]?.name));
check(
  "brand says how many outlets",
  search.json?.brands?.[0]?.storeCount === 3,
  String(search.json?.brands?.[0]?.storeCount)
);
check(
  "brand rating aggregates the outlets",
  search.json?.brands?.[0]?.rating?.count === 3 && search.json?.brands?.[0]?.rating?.avg === 4.3,
  JSON.stringify(search.json?.brands?.[0]?.rating)
);
check("outlets returned", search.json?.stores?.length === 3, String(search.json?.stores?.length));

const rated = search.json.stores.find((s) => s.storeCode === "amazon-koramangala-01");
const unrated = search.json.stores.find((s) => s.storeCode === "amazon-gachibowli-02");
check("rated outlet carries its score", rated?.rating?.count === 3 && rated?.rating?.avg === 4.3);
check(
  "unrated outlet says no ratings yet",
  unrated?.rating?.count === 0 && unrated?.rating?.avg === null && unrated?.rating?.label === "No ratings yet",
  JSON.stringify(unrated?.rating)
);
check(
  "best rated sort puts the rated outlet first",
  search.json.stores[0].storeCode === "amazon-koramangala-01",
  search.json.stores[0].storeCode
);

const byArea = await call("/api/public/search?q=gachibowli");
check("search works on an area", byArea.json?.stores?.length === 1, String(byArea.json?.stores?.length));
const byCity = await call("/api/public/search?q=hyderabad");
check("search works on a city", byCity.json?.totals?.stores >= 1);

const brandPage = await call("/api/public/brand/amazon-fresh");
check("brand page lists 3 stores", brandPage.json?.stores?.length === 3);
check(
  "brand page shows the aggregate",
  brandPage.json?.brand?.rating?.count === 3 && brandPage.json?.brand?.rating?.avg === 4.3,
  JSON.stringify(brandPage.json?.brand?.rating)
);

const rest = await call("/api/public/restaurant/amazon-koramangala-01");
check(
  "review page gets the outlet rating",
  rest.json?.restaurant?.rating?.count === 3 && rest.json?.restaurant?.rating?.avg === 4.3,
  JSON.stringify(rest.json?.restaurant?.rating)
);

const soloSearch = await call("/api/public/search?q=solo");
check(
  "a brand nobody rated says no ratings yet",
  soloSearch.json?.brands?.[0]?.rating?.label === "No ratings yet",
  JSON.stringify(soloSearch.json?.brands?.[0]?.rating)
);
check(
  "no-ratings brand is not ranked as 0 stars in the brand list",
  soloSearch.json?.brands?.[0]?.rating?.avg === null
);

// A new star must be visible on the very next request.
await call("/api/events", {
  method: "POST",
  body: { slug: "amazon-andheri-03", type: "rate", rating: 2 },
});
const after = await call("/api/public/search?q=amazon");
const andheri = after.json.stores.find((s) => s.storeCode === "amazon-andheri-03");
check("a fresh rating shows up immediately", andheri?.rating?.count === 1 && andheri?.rating?.avg === 2,
  JSON.stringify(andheri?.rating));

const reviewsSort = await call("/api/public/search?q=amazon&sort=reviews");
check("most-reviewed sort works", reviewsSort.json?.stores?.[0]?.storeCode === "amazon-koramangala-01");
const nameSort = await call("/api/public/search?q=amazon&sort=name");
check(
  "A-Z sort works",
  nameSort.json?.stores?.[0]?.name === "Amazon Fresh Andheri",
  nameSort.json?.stores?.[0]?.name
);

const empty = await call("/api/public/search?q=zzzznothing");
check(
  "no match is an honest empty result",
  empty.json?.brands?.length === 0 && empty.json?.stores?.length === 0 && empty.json?.totals?.stores === 0
);

// A demo store may carry a sample score, but it must be labelled as such and a
// single real star must replace it.
const demoStore = await makeStore("Demo Sample Kitchen", "demo-sample-01", "Demo Sample", "Pune", "Baner");
const seeded = await call(`/api/admin/restaurants/${demoStore.id}`, {
  method: "PATCH",
  token,
  body: { demoRating: { avg: 4.6, count: 128 } },
});
check("demo rating saved", seeded.json?.restaurant?.demoRating?.count === 128, JSON.stringify(seeded.json?.restaurant?.demoRating));

const demoSearch = await call("/api/public/search?q=demo-sample-01");
const demoHit = demoSearch.json?.stores?.[0];
check(
  "sample score is shown with a demo flag",
  demoHit?.rating?.count === 128 && demoHit?.rating?.avg === 4.6 && demoHit?.rating?.demo === true,
  JSON.stringify(demoHit?.rating)
);
check(
  "sample score is labelled Sample and never Demo",
  String(demoHit?.rating?.label).startsWith("Sample") && !/\bDemo\b/.test(String(demoHit?.rating?.label)),
  demoHit?.rating?.label
);

await call("/api/events", {
  method: "POST",
  body: { slug: "demo-sample-01", type: "rate", rating: 2 },
});
const realAfterDemo = await call("/api/public/search?q=demo-sample-01");
const realHit = realAfterDemo.json?.stores?.[0];
check(
  "one real rating replaces the sample score",
  realHit?.rating?.count === 1 && realHit?.rating?.avg === 2 && realHit?.rating?.demo === false,
  JSON.stringify(realHit?.rating)
);

const badSeed = await call(`/api/admin/restaurants/${demoStore.id}`, {
  method: "PATCH",
  token,
  body: { demoRating: { avg: 9, count: 10 } },
});
check("an impossible sample score is rejected", badSeed.status === 400, String(badSeed.status));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
