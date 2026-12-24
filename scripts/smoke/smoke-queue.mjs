// Local-only: a public queue page must never leak another guest's phone or
// full name, while the owner console still sees everything it needs.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const PHONE = "9876543210";
const GUEST = "Private Person";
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
const token = admin.json?.token;
check("admin login", Boolean(token));

const created = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: "Queue Privacy Smoke",
    brandName: "Queue Smoke",
    storeCode: "queue-smoke-01",
    city: "Pune",
    area: "Baner",
    address: "Baner, Pune",
    avgServiceMin: 5,
    // Store contact number stays public; the guest's own number must never be.
    phone: "9123456780",
    type: "salon",
    googleUrl: "https://maps.google.com/?q=queue-smoke",
    modules: { review: false, menu: false, queue: true },
  },
});
const store = created.json?.restaurant;
check("store created", Boolean(store?.id && store?.slug), String(created.status));
const ownerToken = store?.owner?.token;
check("owner token available for owner-side checks", Boolean(ownerToken));

const otp = await call(`/api/public/queue/${encodeURIComponent(store.slug)}/otp`, {
  method: "POST",
  body: { phone: PHONE },
});
check("demo OTP issued", Boolean(otp.json?.devCode), JSON.stringify(otp.json));

const missingGuestName = await call(`/api/public/queue/${encodeURIComponent(store.slug)}/join`, {
  method: "POST",
  body: { phone: PHONE, code: otp.json?.devCode },
});
check(
  "guest join without a name gets a specific name error",
  missingGuestName.status === 400 && /name/i.test(missingGuestName.json?.error || ""),
  JSON.stringify(missingGuestName.json)
);

const joined = await call(`/api/public/queue/${encodeURIComponent(store.slug)}/join`, {
  method: "POST",
  body: { name: GUEST, phone: PHONE, code: otp.json?.devCode },
});
const entry = joined.json?.entry;
check("guest joined", joined.status === 201 && Boolean(entry?.id), String(joined.status));

const pub = await call(`/api/public/queue/${encodeURIComponent(store.slug)}`);
// Only the entry-shaped fields; the store's own contact number is public by
// design, so a whole-payload regex would test the wrong thing.
const entryPayload = JSON.stringify({
  current: pub.json?.current,
  previous: pub.json?.previous,
  entry: pub.json?.entry,
});
// A random entry id can be ten digits by chance (about 1 in 110), so ids are left out.
const withoutIds = (json) => String(json).replace(/"qe_[0-9a-f]+"/g, '"id"');
check("public snapshot loads", pub.status === 200);
check("public entries contain no 10-digit phone", !/\d{10}/.test(withoutIds(entryPayload)), entryPayload.slice(0, 200));
check("public entries carry no phone key", !entryPayload.includes('"phone"'), entryPayload.slice(0, 200));
check(
  "public entries carry no server-only fields",
  !entryPayload.includes("joinedAtMs") && !entryPayload.includes('"source"') && !entryPayload.includes('"day"'),
  entryPayload.slice(0, 200)
);
check("public snapshot hides other names", !entryPayload.includes(GUEST) && !entryPayload.includes("Private P"));
check("public snapshot has no entry until asked", pub.json?.entry === null);

const mine = await call(
  `/api/public/queue/${encodeURIComponent(store.slug)}?entry=${encodeURIComponent(entry.id)}`
);
check("own token is returned", mine.json?.entry?.id === entry.id);
check("own token still hides the phone", !("phone" in (mine.json?.entry || {})));
check("own token has no verified phone digits", !/\d{10}/.test(withoutIds(JSON.stringify(mine.json?.entry))));
check(
  "own token hides server-only fields",
  !JSON.stringify(mine.json?.entry).includes("joinedAtMs") &&
    !JSON.stringify(mine.json?.entry).includes('"day"')
);
check(
  "booked token gets an ETA from avg service time",
  mine.json?.entry?.status === "booked" && mine.json?.estimateMin === 0,
  JSON.stringify({ status: mine.json?.entry?.status, estimateMin: mine.json?.estimateMin })
);

// Owner view keeps the phone so staff can call the right person.
const ownerQueue = await call(`/api/owner/queue?token=${encodeURIComponent(ownerToken)}`);
const ownerWaiting = ownerQueue.json?.waiting?.find((item) => item.id === entry.id);
check("owner still sees the phone", ownerWaiting?.phone === PHONE, JSON.stringify(ownerWaiting));

// Staff walk-ins: name required, phone optional.
const walkIn = await call(`/api/owner/queue/add?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { name: "Counter Guest", phone: "9123456780" },
});
check("walk-in added", walkIn.status === 201 && Boolean(walkIn.json?.entry?.id), String(walkIn.status));
check("walk-in gets the next token", walkIn.json?.entry?.token > entry.token);

const missingName = await call(`/api/owner/queue/add?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { phone: "9123456780" },
});
check("walk-in without a name is rejected", missingName.status === 400, String(missingName.status));

// Call the first guest to the counter, then check the public "Now serving".
const next = await call(`/api/owner/queue/next?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
});
check("owner can call next", Boolean(next.json?.current?.id));
const after = await call(`/api/public/queue/${encodeURIComponent(store.slug)}`);
const current = after.json?.current;
check("public now-serving is a token + initial", current?.token === next.json?.current?.token);
check(
  "public now-serving has only the allowed fields",
  current &&
    Object.keys(current).sort().join(",") === "calledAt,nameInitial,status,token",
  JSON.stringify(current)
);
check("now-serving shows the first initial", current?.nameInitial === "P", JSON.stringify(current));

// Health: public endpoint must stay a bare ok flag.
const health = await call("/api/health");
check(
  "public health has no config details",
  health.status === 200 &&
    Object.keys(health.json || {}).sort().join(",") === "ok,service",
  JSON.stringify(health.json)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
