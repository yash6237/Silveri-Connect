#!/usr/bin/env node
/** Role detection + super-admin approval replay, against the shared smoke API. */
const base = process.env.SMOKE_BASE || "http://127.0.0.1:4199";
const password = process.env.ADMIN_PASSWORD || "smoke-test-password";
const superEmail = process.env.ADMIN_EMAIL || "admin@silvericonnect.com";
const stamp = Date.now().toString(36);
const staffEmail = `admin-${stamp}@example.com`;
const queuedEmail = `queued-${stamp}@example.com`;

async function call(path, { method = "GET", token, body } = {}) {
  const res = await fetch(`${base}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const superLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: superEmail, password },
});
assert(superLogin.status === 200, `super login failed: ${JSON.stringify(superLogin)}`);
assert(superLogin.data.role === "super_admin", `super role wrong: ${superLogin.data.role}`);
const superToken = superLogin.data.token;

const hired = await call("/api/admin/team", {
  method: "POST",
  token: superToken,
  body: { email: staffEmail, password: "staff-password-123", name: "Staff" },
});
assert(hired.status === 200 && hired.data.admin?.email === staffEmail, `hire failed: ${JSON.stringify(hired)}`);

const staffLogin = await call("/api/auth/login", {
  method: "POST",
  body: { email: staffEmail, password: "staff-password-123" },
});
assert(staffLogin.status === 200, `staff login failed: ${JSON.stringify(staffLogin)}`);
assert(staffLogin.data.role === "admin", `staff role wrong: ${staffLogin.data.role}`);
const staffToken = staffLogin.data.token;

const session = await call("/api/admin/session", { token: staffToken });
assert(session.data.role === "admin", `staff session wrong: ${JSON.stringify(session)}`);

const read = await call("/api/admin/health", { token: staffToken });
assert(read.status === 200, `staff read should work: ${read.status}`);

const queued = await call("/api/admin/team", {
  method: "POST",
  token: staffToken,
  body: { email: queuedEmail, password: "queued-password-123", name: "Queued" },
});
assert(queued.status === 202 && queued.data.approvalRequired, `write should queue: ${JSON.stringify(queued)}`);

const approvals = await call("/api/admin/approvals", { token: superToken });
const pending = approvals.data.approvals?.find(
  (item) => item.status === "pending" && item.body?.email === queuedEmail
);
assert(Boolean(pending), "pending approval not listed for super admin");

const approved = await call(`/api/admin/approvals/${pending.id}/approve`, {
  method: "POST",
  token: superToken,
  body: {},
});
assert(approved.status === 200, `approval replay failed: ${JSON.stringify(approved)}`);

const team = await call("/api/admin/team", { token: superToken });
assert(
  team.data.admins?.some((item) => item.email === queuedEmail),
  "approved admin was not created by replay"
);

// Unread badges: a fresh lead/signup is unseen, and viewing the panel clears it.
const leadEmail = `lead-${stamp}@example.com`;
const createdLead = await call("/api/lead", {
  method: "POST",
  body: { name: "Smoke Lead", email: leadEmail, message: "Need a demo" },
});
assert(createdLead.status === 201, `lead create failed: ${JSON.stringify(createdLead)}`);

const beforeLeads = await call("/api/admin/leads", { token: superToken });
const freshLead = beforeLeads.data.leads?.find((item) => item.email === leadEmail);
assert(Boolean(freshLead), "new lead was not listed for the admin");
assert(!freshLead.seenAt, "new lead should start unseen");

const seenLeads = await call("/api/admin/leads/mark-seen", { method: "POST", token: superToken });
assert(seenLeads.status === 200, `mark leads seen failed: ${JSON.stringify(seenLeads)}`);
const afterLeads = await call("/api/admin/leads", { token: superToken });
assert(
  afterLeads.data.leads?.find((item) => item.id === freshLead.id)?.seenAt,
  "lead was not marked seen"
);

const signupEmail = `signup-${stamp}@example.com`;
const createdSignup = await call("/api/signup", {
  method: "POST",
  body: {
    businessName: "Smoke Signup",
    ownerName: "Smoke Owner",
    email: signupEmail,
    password: "signup-password-123",
    type: "restaurant",
  },
});
assert(createdSignup.status === 201, `signup create failed: ${JSON.stringify(createdSignup)}`);
const beforeSignups = await call("/api/admin/signups", { token: superToken });
const freshSignup = beforeSignups.data.signups?.find((item) => item.email === signupEmail);
assert(Boolean(freshSignup) && !freshSignup.seenAt, "new signup should start unseen");

const seenSignups = await call("/api/admin/signups/mark-seen", {
  method: "POST",
  token: superToken,
});
assert(seenSignups.status === 200, `mark signups seen failed: ${JSON.stringify(seenSignups)}`);
const afterSignups = await call("/api/admin/signups", { token: superToken });
assert(
  afterSignups.data.signups?.find((item) => item.id === freshSignup.id)?.seenAt,
  "signup was not marked seen"
);

console.log("admin roles, approval replay, unread badges OK");
