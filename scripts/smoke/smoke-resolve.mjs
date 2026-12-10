// Local-only: proves a PVG Pune rating can never land in PVG Mumbai.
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
check("admin login", admin.status === 200 && Boolean(token));

const base = {
  brandName: "PVG College Cafe",
  ownerEmail: "pvg@test.com",
  ownerPassword: "test1234",
  googleUrl: "https://maps.google.com/?q=PVG",
  modules: { review: true, menu: true, queue: true },
  avgServiceMin: 5,
  hours: "9am – 9pm",
};

const puneRes = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    ...base,
    name: "PVG College Cafe Pune",
    storeCode: "pvg-pune-101",
    storeNumber: "101",
    city: "Pune",
    area: "Parvati",
    address: "PVG College Road, Pune",
  },
});
const mumbaiRes = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    ...base,
    name: "PVG College Cafe Mumbai",
    storeCode: "pvg-mumbai-202",
    storeNumber: "202",
    city: "Mumbai",
    area: "Andheri",
    address: "PVG Campus, Andheri, Mumbai",
  },
});
const pune = puneRes.json?.restaurant;
const mumbai = mumbaiRes.json?.restaurant;
check("created both PVG stores", Boolean(pune?.id && mumbai?.id));
check("same brand id", pune?.brandId === mumbai?.brandId, `${pune?.brandId} vs ${mumbai?.brandId}`);

const brand = await call(`/api/public/brand/${encodeURIComponent(pune.brandId)}`);
check("brand lists 2 stores", brand.json?.stores?.length === 2);

const puneRow = brand.json.stores.find((s) => s.storeCode === "pvg-pune-101");
const mumbaiRow = brand.json.stores.find((s) => s.storeCode === "pvg-mumbai-202");
check(
  "review links point at each store code",
  puneRow?.links.review.includes("/r/pvg-pune-101?") &&
    mumbaiRow?.links.review.includes("/r/pvg-mumbai-202?"),
  `${puneRow?.links.review} | ${mumbaiRow?.links.review}`
);
check(
  "menu/queue links use store codes",
  puneRow?.links.menu === "/m/pvg-pune-101" && mumbaiRow?.links.queue === "/q/pvg-mumbai-202"
);

// The exact question: brand link + ?store= must resolve the right city.
const puneLookup = await call(
  `/api/public/restaurant/${encodeURIComponent(pune.slug)}?store=pvg-pune-101`
);
const mumbaiLookup = await call(
  `/api/public/restaurant/${encodeURIComponent(mumbai.slug)}?store=pvg-mumbai-202`
);
check("?store= resolves Pune", puneLookup.json?.restaurant?.id === pune.id,
  puneLookup.json?.restaurant?.storeCode);
check("?store= resolves Mumbai", mumbaiLookup.json?.restaurant?.id === mumbai.id,
  mumbaiLookup.json?.restaurant?.storeCode);
check(
  "?store= carries city (Pune)",
  puneLookup.json?.restaurant?.city === "Pune" && puneLookup.json?.restaurant?.area === "Parvati"
);

const wrong = await call(
  `/api/public/restaurant/${encodeURIComponent(pune.slug)}?store=pvg-does-not-exist`
);
check("unknown ?store= is a 404, not a silent fallback", wrong.status === 404, String(wrong.status));

// A brand-level review link with ?store= must record the rating on that store.
const ratePune = await call("/api/events", {
  method: "POST",
  body: {
    slug: pune.brandId,
    store: "pvg-pune-101",
    brandId: pune.brandId,
    type: "rate",
    rating: 5,
  },
});
const rateMumbai = await call("/api/events", {
  method: "POST",
  body: {
    slug: mumbai.brandId,
    store: "pvg-mumbai-202",
    brandId: mumbai.brandId,
    type: "rate",
    rating: 2,
  },
});
check("event with ?store= accepted for Pune", ratePune.status === 201);
check("event with ?store= accepted for Mumbai", rateMumbai.status === 201);

const badEvent = await call("/api/events", {
  method: "POST",
  body: { slug: pune.brandId, store: "pvg-nope", type: "scan" },
});
check("event with unknown store is rejected", badEvent.status === 404, String(badEvent.status));

const feedback = await call("/api/feedback", {
  method: "POST",
  body: {
    slug: mumbai.brandId,
    store: "pvg-mumbai-202",
    rating: 2,
    message: "Mumbai outlet was slow today.",
  },
});
check("private feedback with ?store= accepted", feedback.status === 201, String(feedback.status));

const adminList = await call("/api/admin/restaurants", { token });
const puneAdmin = adminList.json.restaurants.find((r) => r.id === pune.id);
const mumbaiAdmin = adminList.json.restaurants.find((r) => r.id === mumbai.id);
check("Pune holds the 5-star", puneAdmin?.stats?.byRating?.["5"] >= 1,
  JSON.stringify(puneAdmin?.stats?.byRating));
check("Mumbai holds the 2-star", mumbaiAdmin?.stats?.byRating?.["2"] >= 1,
  JSON.stringify(mumbaiAdmin?.stats?.byRating));
check(
  "Pune did not receive Mumbai's rating",
  puneAdmin?.stats?.byRating?.["2"] === 0 && mumbaiAdmin?.stats?.byRating?.["5"] === 0
);

// Queue via the store-code links the finder hands out.
async function otpFor(slug, phone) {
  const res = await call(`/api/public/queue/${slug}/otp`, {
    method: "POST",
    body: { phone },
  });
  return res.json?.devCode || "";
}
const mumbaiCode = await otpFor("pvg-mumbai-202", "9000000123");
const puneCode = await otpFor("pvg-pune-101", "9000000124");
const join = await call("/api/public/queue/pvg-mumbai-202/join", {
  method: "POST",
  body: { name: "Resolve Test", phone: "9000000123", code: mumbaiCode },
});
const joinPune = await call("/api/public/queue/pvg-pune-101/join", {
  method: "POST",
  body: { name: "Resolve Test Pune", phone: "9000000124", code: puneCode },
});
const mumbaiQueue = await call(
  `/api/public/queue/pvg-mumbai-202?entry=${encodeURIComponent(join.json?.entry?.id ?? "")}`
);
const puneQueue = await call(
  `/api/public/queue/pvg-pune-101?entry=${encodeURIComponent(joinPune.json?.entry?.id ?? "")}`
);
check("queue join via store code works (Mumbai)", join.status === 201, String(join.status));
check("queue join via store code works (Pune)", joinPune.status === 201, String(joinPune.status));
check(
  "queues are per store",
  mumbaiQueue.json?.waiting === 1 && puneQueue.json?.waiting === 1 &&
    mumbaiQueue.json?.entry?.name !== puneQueue.json?.entry?.name,
  `${mumbaiQueue.json?.waiting}/${puneQueue.json?.waiting}`
);
check(
  "queue snapshot names the right store",
  mumbaiQueue.json?.restaurant?.storeCode === "pvg-mumbai-202" &&
    puneQueue.json?.restaurant?.storeCode === "pvg-pune-101",
  `${mumbaiQueue.json?.restaurant?.storeCode}/${puneQueue.json?.restaurant?.storeCode}`
);

const menuLookup = await call(`/api/public/menu/${pune.slug}?store=pvg-mumbai-202`);
check(
  "menu ?store= switches outlet",
  menuLookup.json?.restaurant?.id === mumbai.id,
  menuLookup.json?.restaurant?.storeCode
);

// Owner: one login, both stores, scoped switch.
const ownerLogin = await call("/api/owner/login", {
  method: "POST",
  body: { email: "pvg@test.com", password: "test1234" },
});
check("chain owner login", ownerLogin.status === 200, String(ownerLogin.status));
const ownerToken = ownerLogin.json?.token || ownerLogin.json?.credential || "";
const ownerStores = await call("/api/owner/stores", { token: ownerToken });
check(
  "owner sees both PVG stores",
  ownerStores.json?.stores?.length === 2,
  JSON.stringify(ownerStores.json?.stores?.map((s) => s.storeCode))
);
const switchMumbai = await call("/api/owner/switch", {
  method: "POST",
  token: ownerToken,
  body: { restaurantId: mumbai.id },
});
check("owner switches to Mumbai", switchMumbai.status === 200, String(switchMumbai.status));
check(
  "switch returns a Mumbai-scoped token",
  Boolean(switchMumbai.json?.token) && switchMumbai.json?.restaurantId === mumbai.id,
  JSON.stringify(switchMumbai.json?.restaurantId)
);

const mumbaiView = await call("/api/owner", { token: switchMumbai.json.token });
check(
  "Mumbai owner sees the private feedback",
  (mumbaiView.json?.restaurant?.feedback || []).some((f) => /Mumbai outlet/.test(f.message || ""))
);
const switchPune = await call("/api/owner/switch", {
  method: "POST",
  token: ownerToken,
  body: { restaurantId: pune.id },
});
const puneView = await call("/api/owner", { token: switchPune.json.token });
check(
  "Pune owner does not see Mumbai feedback or rating",
  !(puneView.json?.restaurant?.feedback || []).some((f) => /Mumbai outlet/.test(f.message || "")) &&
    !(puneView.json?.restaurant?.entries || []).some((e) => e.restaurantId === mumbai.id)
);

// Store code works as the path too.
const byCode = await call("/api/public/store/pvg-pune-101");
check(
  "store code endpoint knows the city",
  byCode.json?.store?.city === "Pune" && byCode.json?.links?.review.includes("pvg-pune-101")
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
