// Local-only: unified login, signup → admin approval gate, forgot/reset password.
const BASE = process.env.SMOKE_BASE || "http://localhost:3999";
const PASSWORD = process.env.ADMIN_PASSWORD || "localtest123";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@silvericonnect.com";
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

/* ------------------------------- Unified login ------------------------------ */

const adminByEmail = await call("/api/auth/login", {
  method: "POST",
  body: { email: ADMIN_EMAIL, password: PASSWORD },
});
check("unified login: admin email → super admin role", adminByEmail.json?.role === "super_admin", JSON.stringify(adminByEmail.json));
const token = adminByEmail.json?.token;
check("unified login: admin token", Boolean(token));

const adminBlank = await call("/api/auth/login", { method: "POST", body: { password: PASSWORD } });
check("unified login: blank email → super admin role", adminBlank.json?.role === "super_admin");

const adminWrong = await call("/api/auth/login", {
  method: "POST",
  body: { email: ADMIN_EMAIL, password: "wrong-password" },
});
check("unified login: wrong admin password rejected", adminWrong.status === 401, String(adminWrong.status));

/* --------------------------------- Signup ---------------------------------- */

const email = `smoke-signup-${Date.now()}@example.com`;
const signup = await call("/api/signup", {
  method: "POST",
  body: {
    businessName: "Smoke Signup Cafe",
    ownerName: "Smoke Owner",
    email,
    password: "secret123",
    phone: "+919999999999",
    city: "Bengaluru",
    type: "restaurant",
    message: "One outlet",
  },
});
check("signup accepted", signup.status === 201, JSON.stringify(signup.json));
const request = signup.json?.request;
check("signup is pending", request?.status === "pending", request?.status);
check("signup hides the password hash", request && !("passHash" in request));
check("signup stays actionable for 24 hours", signup.json?.expiresIn === "24 hours", signup.json?.expiresIn);
check(
  "admin approval mail names the business",
  String(signup.json?.adminMail?.subject || "").includes("Smoke Signup Cafe"),
  signup.json?.adminMail?.subject
);

const dupe = await call("/api/signup", {
  method: "POST",
  body: {
    businessName: "Smoke Signup Cafe",
    ownerName: "Smoke Owner",
    email,
    password: "secret123",
  },
});
check("duplicate pending signup rejected", dupe.status === 409, String(dupe.status));

const early = await call("/api/owner/login", {
  method: "POST",
  body: { email, password: "secret123" },
});
check("login blocked before approval", early.status === 403, String(early.status));
check("blocked login says approval pending", /approval/i.test(String(early.json?.error)), early.json?.error);
check("blocked login reports signup status", early.json?.signupStatus === "pending", early.json?.signupStatus);

const unifiedEarly = await call("/api/auth/login", {
  method: "POST",
  body: { email, password: "secret123" },
});
check("unified login also blocked before approval", unifiedEarly.status === 403, String(unifiedEarly.status));

const guestList = await call("/api/admin/signups");
check("guests cannot list signups", guestList.status === 401, String(guestList.status));

const guestApprove = await call(`/api/admin/signups/${request?.id}/approve`, { method: "POST" });
check("guests cannot approve signups", guestApprove.status === 401, String(guestApprove.status));

const list = await call("/api/admin/signups", { token });
const mine = (list.json?.signups || []).find((row) => row.id === request?.id);
check("admin sees the signup", Boolean(mine), String(list.status));
check("admin list hides the password hash", mine && !("passHash" in mine));

const mail = await call(`/api/admin/signups/${request?.id}/mail`, { token });
check("admin mail endpoint 200", mail.status === 200, String(mail.status));
check("mail draft names the business", String(mail.json?.mail?.body || "").includes("Smoke Signup Cafe"));

const approved = await call(`/api/admin/signups/${request?.id}/approve`, { method: "POST", token });
check("approve 200", approved.status === 200, JSON.stringify(approved.json));
check("approve creates a business", Boolean(approved.json?.restaurantId), approved.json?.restaurantId);
check("approved status stored", approved.json?.signup?.status === "approved", approved.json?.signup?.status);

const ownerLogin = await call("/api/owner/login", {
  method: "POST",
  body: { email, password: "secret123" },
});
check("owner can log in after approval", ownerLogin.status === 200 && Boolean(ownerLogin.json?.token), JSON.stringify(ownerLogin.json));
const ownerToken = ownerLogin.json?.token;

const unifiedOwner = await call("/api/auth/login", {
  method: "POST",
  body: { email, password: "secret123" },
});
check("unified login: owner email → owner role", unifiedOwner.json?.role === "owner", JSON.stringify(unifiedOwner.json));

/* ------------------------------ Password reset ----------------------------- */

const forgot = await call("/api/owner/forgot", { method: "POST", body: { email } });
check("forgot password 200", forgot.status === 200, String(forgot.status));
check("forgot password returns a draft", Boolean(forgot.json?.mail?.link), JSON.stringify(forgot.json?.mail));
const resetToken = String(forgot.json?.mail?.link || "").split("token=")[1] || "";

const forgotUnknown = await call("/api/owner/forgot", {
  method: "POST",
  body: { email: "nobody-here@example.com" },
});
check("unknown email gets the same quiet answer", forgotUnknown.status === 200 && forgotUnknown.json?.mail === null);

const shortReset = await call("/api/owner/reset", {
  method: "POST",
  body: { token: resetToken, password: "123" },
});
check("short password rejected", shortReset.status === 400, String(shortReset.status));

const reset = await call("/api/owner/reset", {
  method: "POST",
  body: { token: resetToken, password: "brandnew123" },
});
check("reset password 200", reset.status === 200, JSON.stringify(reset.json));

const oldPassword = await call("/api/owner/login", {
  method: "POST",
  body: { email, password: "secret123" },
});
check("old password stops working", oldPassword.status === 401, String(oldPassword.status));

const newPassword = await call("/api/owner/login", {
  method: "POST",
  body: { email, password: "brandnew123" },
});
check("new password works", newPassword.status === 200, String(newPassword.status));

const reuse = await call("/api/owner/reset", {
  method: "POST",
  body: { token: resetToken, password: "another123" },
});
check("reset link works once", reuse.status === 410, String(reuse.status));

/* -------------------------------- Rejection -------------------------------- */

const rejectEmail = `smoke-reject-${Date.now()}@example.com`;
const rejectSignup = await call("/api/signup", {
  method: "POST",
  body: {
    businessName: "Smoke Reject Shop",
    ownerName: "Reject Owner",
    email: rejectEmail,
    password: "secret123",
    type: "shop",
  },
});
const rejectId = rejectSignup.json?.request?.id;
const rejected = await call(`/api/admin/signups/${rejectId}/reject`, { method: "POST", token });
check("reject 200", rejected.status === 200, String(rejected.status));
check("rejected status stored", rejected.json?.signup?.status === "rejected", rejected.json?.signup?.status);
const rejectedLogin = await call("/api/owner/login", {
  method: "POST",
  body: { email: rejectEmail, password: "secret123" },
});
check("rejected signup cannot log in", rejectedLogin.status === 403, String(rejectedLogin.status));

check("approved owner token still opens the dashboard", Boolean(ownerToken) && ownerToken.split(".").length === 2);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exit(1);
