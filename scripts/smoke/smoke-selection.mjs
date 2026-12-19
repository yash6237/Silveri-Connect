// Local-only: a signup's chosen combo/product becomes the owner's exact module set.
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

const admin = await call("/api/admin/login", {
  method: "POST",
  body: { password: PASSWORD },
});
const token = admin.json?.token;
check("admin login", admin.status === 200 && Boolean(token), String(admin.status));

async function approveAndRead(selectedProduct, label) {
  const email = `smoke-${selectedProduct}-${Date.now()}@example.com`;
  const signup = await call("/api/signup", {
    method: "POST",
    body: {
      businessName: `${label} Cafe`,
      ownerName: "Selection Owner",
      email,
      password: "secret123",
      type: "restaurant",
      selectedPlan: "starter",
      selectedProduct,
    },
  });
  check(`${label}: signup accepted`, signup.status === 201, JSON.stringify(signup.json));
  const request = signup.json?.request;
  // Landing product ids are normalized to module ids on ingestion (qr-menu -> menu).
  const expectedProduct = selectedProduct === "qr-menu" ? "menu" : selectedProduct;
  check(
    `${label}: selection stored on request`,
    request?.selectedPlan === "starter" && request?.selectedProduct === expectedProduct,
    JSON.stringify(request)
  );

  const approved = await call(`/api/admin/signups/${request?.id}/approve`, {
    method: "POST",
    token,
  });
  check(`${label}: approved`, approved.status === 200, JSON.stringify(approved.json));

  const owner = await call("/api/owner/login", {
    method: "POST",
    body: { email, password: "secret123" },
  });
  check(`${label}: owner can sign in`, owner.status === 200, String(owner.status));

  const view = await call("/api/owner", { token: owner.json?.token });
  return view.json?.restaurant || {};
}

const comboA = await approveAndRead("combo-a", "Combo A");
check(
  "Combo A buys Waiting Queue + Digital Menu only",
  JSON.stringify([...(comboA.features || [])].sort()) === JSON.stringify(["menu", "queue"]),
  JSON.stringify(comboA.features)
);
check(
  "Combo A leaves review and rewards off",
  comboA.modules?.review === false &&
    comboA.modules?.menu === true &&
    comboA.modules?.queue === true &&
    comboA.modules?.rewards === false,
  JSON.stringify(comboA.modules)
);

const comboB = await approveAndRead("combo-b", "Combo B");
check(
  "Combo B buys QR Review + Waiting Queue only",
  JSON.stringify([...(comboB.features || [])].sort()) === JSON.stringify(["queue", "review"]),
  JSON.stringify(comboB.features)
);
check(
  "Combo B leaves menu and rewards off",
  comboB.modules?.queue === true &&
    comboB.modules?.review === true &&
    comboB.modules?.menu === false &&
    comboB.modules?.rewards === false,
  JSON.stringify(comboB.modules)
);

const single = await approveAndRead("qr-menu", "QR Menu");
check(
  "Buy now product id maps to one feature",
  JSON.stringify(single.features || []) === JSON.stringify(["menu"]),
  JSON.stringify(single.features)
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
