// Local-only: renewal mail draft + send-once-configured behaviour.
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
    console.log(`FAIL  ${name}${extra ? ` - ${extra}` : ""}`);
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

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const token = admin.json?.token;
check("admin login", Boolean(token));

const created = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: "Mail Test Cafe",
    googleUrl: "https://maps.google.com/?q=mail",
    modules: { review: true, menu: true, queue: false },
    type: "restaurant",
    ownerName: "Ravi",
    ownerEmail: "ravi@mailtest.example",
    ownerPassword: "secret123",
    plan: "1m",
    amount: 799,
    startDate: "2026-01-01",
    endDate: "2026-01-31",
  },
});
const business = created.json?.restaurant;
check("business created with a plan", Boolean(business?.id && business?.subscription?.plan), JSON.stringify(created.json));
check("business carries owner email", business?.owner?.email === "ravi@mailtest.example");

const status = await call("/api/admin/mail/status", { token });
check("mail status endpoint", status.status === 200 && Boolean(status.json?.mail));
check(
  "no provider configured in smoke env",
  status.json?.mail?.configured === false && status.json?.mail?.provider === "none",
  JSON.stringify(status.json?.mail)
);

const draft = await call(`/api/admin/restaurants/${business.id}/renewal-mail?status=soon`, { token });
const d = draft.json?.draft;
check("draft endpoint 200", draft.status === 200);
check("draft goes to the owner", d?.to === "ravi@mailtest.example", String(d?.to));
check("subject names the business", String(d?.subject).includes("Mail Test Cafe"), d?.subject);
check("subject asks to renew", /renew/i.test(String(d?.subject)), d?.subject);
check("body names the business", String(d?.body).includes("Mail Test Cafe"));
check("body has the renew line", /renew the subscription/i.test(String(d?.body)));
check("body mentions the modules", /QR reviews/i.test(String(d?.body)));
check("body is plain text (no HTML)", !/<[a-z][\s\S]*>/i.test(String(d?.body)));

const sent = await call(`/api/admin/restaurants/${business.id}/send-renewal-mail`, {
  method: "POST",
  token,
  body: { status: "soon", subject: "Custom subject", body: "Custom body line" },
});
check("send endpoint 200 in draft mode", sent.status === 200, String(sent.status));
check("send reports not sent without a provider", sent.json?.result?.sent === false, JSON.stringify(sent.json?.result));
check("custom subject is kept", sent.json?.draft?.subject === "Custom subject", sent.json?.draft?.subject);
check("custom body is kept", sent.json?.draft?.body === "Custom body line", sent.json?.draft?.body);

const expired = await call(`/api/admin/restaurants/${business.id}/renewal-mail?status=expired`, { token });
check("expired copy says expired", /expired/i.test(String(expired.json?.draft?.subject)), expired.json?.draft?.subject);

const guest = await call(`/api/admin/restaurants/${business.id}/renewal-mail?status=soon`);
check("guests cannot read the draft", guest.status === 401, String(guest.status));
const guestSend = await call(`/api/admin/restaurants/${business.id}/send-renewal-mail`, {
  method: "POST",
  body: { status: "soon" },
});
check("guests cannot send mail", guestSend.status === 401, String(guestSend.status));

const noEmail = await call("/api/admin/restaurants", {
  method: "POST",
  token,
  body: {
    name: "No Email Shop",
    googleUrl: "https://maps.google.com/?q=nomail",
    modules: { review: true, menu: false, queue: false },
    type: "shop",
  },
});
const noEmailDraft = await call(`/api/admin/restaurants/${noEmail.json?.restaurant?.id}/renewal-mail?status=soon`, {
  token,
});
check("business without owner email still builds a draft", noEmailDraft.status === 200);
check("draft has an empty To", noEmailDraft.json?.draft?.to === "");
const noEmailSend = await call(`/api/admin/restaurants/${noEmail.json?.restaurant?.id}/send-renewal-mail`, {
  method: "POST",
  token,
  body: { status: "soon" },
});
check(
  "send without an email is an honest failure",
  noEmailSend.json?.result?.sent === false && /email/i.test(String(noEmailSend.json?.result?.error)),
  JSON.stringify(noEmailSend.json?.result)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
