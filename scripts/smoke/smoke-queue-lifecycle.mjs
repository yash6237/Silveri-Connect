// Local-only: queue lifecycle, unique daily tokens, audit and guest privacy.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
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
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

async function customerLogin(phone, businessId) {
  const otp = await call("/api/customer/otp/request", {
    method: "POST",
    body: { phone, businessId },
  });
  const login = await call("/api/customer/otp/verify", {
    method: "POST",
    body: { phone, code: otp.json?.devCode, businessId },
  });
  return { token: login.json?.token, id: login.json?.customerId, masked: login.json?.mobileMasked };
}

const admin = await call("/api/admin/login", {
  method: "POST",
  body: { password: ADMIN_PASSWORD },
});
const adminToken = admin.json?.token;
check("admin login for queue lifecycle", Boolean(adminToken));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Queue Lifecycle ${stamp}`,
    brandName: `Lifecycle ${stamp}`,
    storeCode: `life${stamp.slice(-6)}`,
    googleUrl: "https://maps.example.com/lifecycle",
    type: "restaurant",
    modules: { review: false, menu: false, queue: true },
  },
});
const store = created.json?.restaurant;
const ownerToken = store?.owner?.token;
const slug = store?.slug;
check("queue business created", Boolean(store?.id && ownerToken && slug), JSON.stringify(created.json).slice(0, 200));

const first = await customerLogin("9000000001", store?.id);
const joinedFirst = await call(`/api/public/queue/${encodeURIComponent(slug)}/join`, {
  method: "POST",
  token: first.token,
  body: { name: "Hidden Guest One", phone: "9000000001", partySize: 3 },
});
const firstEntry = joinedFirst.json?.entry;
check(
  "customer token issues a booked token with party size",
  joinedFirst.status === 201 && firstEntry?.status === "booked" && firstEntry?.partySize === 3,
  JSON.stringify(joinedFirst.json)
);
check("join response does not leak the phone", firstEntry && !("phone" in firstEntry), JSON.stringify(firstEntry));

const duplicate = await call(`/api/public/queue/${encodeURIComponent(slug)}/join`, {
  method: "POST",
  token: first.token,
  body: { name: "Hidden Guest One", phone: "9000000001" },
});
check("same customer gets no second active token", duplicate.json?.duplicate === true && duplicate.json?.entry?.token === firstEntry?.token, JSON.stringify(duplicate.json));

const second = await customerLogin("9000000002", store?.id);
const joinedSecond = await call(`/api/public/queue/${encodeURIComponent(slug)}/join`, {
  method: "POST",
  token: second.token,
  body: { name: "Hidden Guest Two", phone: "9000000002", partySize: 1 },
});
check("second guest gets the next daily token", joinedSecond.json?.entry?.token === firstEntry.token + 1, JSON.stringify(joinedSecond.json));

const cancelled = await call(`/api/public/queue/${encodeURIComponent(slug)}/leave`, {
  method: "POST",
  token: first.token,
  body: { entryId: firstEntry.id, customerId: first.id, reason: "Cancelled by customer" },
});
check("customer can cancel before being called", cancelled.status === 200, JSON.stringify(cancelled.json));

const third = await customerLogin("9000000003", store?.id);
const joinedThird = await call(`/api/public/queue/${encodeURIComponent(slug)}/join`, {
  method: "POST",
  token: third.token,
  body: { name: "Hidden Guest Three", phone: "9000000003" },
});
check("cancelled token is not reused", joinedThird.json?.entry?.token === firstEntry.token + 2, JSON.stringify(joinedThird.json));

const ownerQueue = () => call(`/api/owner/queue?token=${encodeURIComponent(ownerToken)}`);
const beforeNext = await ownerQueue();
check("staff sees full name, phone and party size", beforeNext.json?.waiting?.some((item) => item.name === "Hidden Guest Two" && item.phone === "9000000002" && item.partySize === 1), JSON.stringify(beforeNext.json?.waiting));

const next = await call(`/api/owner/queue/next?token=${encodeURIComponent(ownerToken)}`, { method: "POST" });
check("call next marks the first guest notified", next.json?.current?.status === "notified", JSON.stringify(next.json?.current));

const nextAgain = await call(`/api/owner/queue/next?token=${encodeURIComponent(ownerToken)}`, { method: "POST" });
check("call next waits for visited confirmation", nextAgain.status === 409, JSON.stringify(nextAgain.json));

const marked = await call(`/api/owner/queue/${encodeURIComponent(next.json?.current?.id || "")}/visited?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { reason: "Guest arrived" },
});
check("staff can mark visited", marked.status === 200 && marked.json?.entry?.status === "visited", JSON.stringify(marked.json));

const reopen = await call(`/api/owner/queue/${encodeURIComponent(next.json?.current?.id || "")}/recall?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { reason: "Trying to reopen" },
});
check("visited token cannot be reopened", reopen.status === 409, JSON.stringify(reopen.json));

const noReason = await call(`/api/owner/queue/${encodeURIComponent(joinedThird.json?.entry?.id || "")}/no_show?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: {},
});
check("no-show requires a reason", noReason.status === 400, JSON.stringify(noReason.json));

const noShow = await call(`/api/owner/queue/${encodeURIComponent(joinedThird.json?.entry?.id || "")}/no_show?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { reason: "Did not arrive" },
});
check("no-show stores the reason", noShow.status === 200 && noShow.json?.entry?.status === "no_show" && noShow.json?.entry?.noShowReason === "Did not arrive", JSON.stringify(noShow.json));

const after = await ownerQueue();
check("staff console shows cancellation and no-show reasons", after.json?.done?.some((item) => item.status === "cancelled") && after.json?.done?.some((item) => item.status === "no_show" && item.noShowReason === "Did not arrive"), JSON.stringify(after.json?.done));

const audit = await call(`/api/owner/queue/audit?token=${encodeURIComponent(ownerToken)}`);
const transitions = JSON.stringify(audit.json?.rows || []);
check(
  "audit records previous/new status and staff id",
  audit.status === 200 &&
    transitions.includes("notified") &&
    transitions.includes("visited") &&
    transitions.includes("no_show") &&
    transitions.includes("actorId"),
  transitions.slice(0, 300)
);

const publicQueue = await call(`/api/public/queue/${encodeURIComponent(slug)}?entry=${encodeURIComponent(joinedThird.json?.entry?.id || "")}`);
const publicPayload = JSON.stringify({
  current: publicQueue.json?.current,
  previous: publicQueue.json?.previous,
  entry: publicQueue.json?.entry,
});
check("public queue still hides other guests", !publicPayload.includes("Hidden Guest One") && !publicPayload.includes("Hidden Guest Two") && !publicPayload.includes("9000000002"), publicPayload.slice(0, 300));
check("public queue carries no phone field", !publicPayload.includes('"phone"'), publicPayload.slice(0, 300));

const history = await call("/api/customer/history", { token: first.token });
const historyPayload = JSON.stringify(history.json);
check("history requires the customer session", history.status === 200 && Array.isArray(history.json?.visits), JSON.stringify(history.json).slice(0, 200));
check("history shows own token and masked phone only", historyPayload.includes(String(firstEntry.token)) && historyPayload.includes(first.masked || "••••") && !historyPayload.includes("Hidden Guest Two") && !historyPayload.includes("9000000002"), historyPayload.slice(0, 300));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
