// Local-only: Phase G rewards — OTP, one-time QR, approval, wallet and audit.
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
  try { json = text ? JSON.parse(text) : null; } catch { json = { raw: text }; }
  return { status: res.status, json };
}

async function rewardLogin(phone, businessId, name) {
  const otp = await call("/api/public/reward/otp", { method: "POST", body: { phone, businessId } });
  const verify = await call("/api/public/reward/verify", {
    method: "POST",
    body: { phone, code: otp.json?.devCode, businessId, name },
  });
  return { ...verify.json, status: verify.status, otp };
}

const admin = await call("/api/admin/login", { method: "POST", body: { password: PASSWORD } });
const adminToken = admin.json?.token;
check("admin login for rewards", Boolean(adminToken), JSON.stringify(admin.json).slice(0, 160));

const stamp = Date.now().toString(36);
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Reward Cafe ${stamp}`,
    brandName: `Reward ${stamp}`,
    storeCode: `rwd${stamp.slice(-6)}`,
    googleUrl: "https://maps.example.com/reward-cafe",
    type: "restaurant",
    modules: { review: false, menu: false, queue: true, rewards: true },
    plan: "1m",
  },
});
const store = created.json?.restaurant;
const ownerToken = store?.owner?.token;
const businessId = store?.id;
const slug = store?.slug;
check("reward business created", Boolean(businessId && ownerToken && slug), JSON.stringify(created.json).slice(0, 200));

const info = await call(`/api/public/reward/${encodeURIComponent(slug)}`);
check("public reward info is enabled", info.status === 200 && info.json?.enabled === true, JSON.stringify(info.json));
check(
  "public reward info asks for OTP in dev mode",
  info.json?.otp?.required === true && info.json?.otp?.mode === "dev",
  JSON.stringify(info.json?.otp)
);

const first = await rewardLogin("9100000001", businessId, "Reward Guest One");
check("reward OTP verifies into a customer session", first.status === 200 && Boolean(first.token), JSON.stringify(first));
check("OTP response masks the mobile", first.mobileMasked === "••••0001", JSON.stringify(first.mobileMasked));
check("verification id is returned for the claim", Boolean(first.otpVerificationId), JSON.stringify(first));

const replay = await call("/api/public/reward/verify", {
  method: "POST",
  body: { phone: "9100000001", code: first.otp?.json?.devCode, businessId },
});
check("OTP cannot be replayed", replay.status === 401, JSON.stringify(replay.json));

const qr = await call(`/api/owner/reward/qr?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { campaignId: `campaign-${stamp}`, maxClaims: 5 },
});
check("owner can issue a signed reward QR", qr.status === 201 && Boolean(qr.json?.token), JSON.stringify(qr.json));
check("QR token is signed", typeof qr.json?.signature === "string" && qr.json.signature.length > 20, JSON.stringify(qr.json));

const claimBody = {
  businessId,
  qr: qr.json?.token,
  source: "qr",
  idempotencyKey: `idem-first-${stamp}`,
  otpVerificationId: first.otpVerificationId,
};
const claimed = await call("/api/public/reward/claim", { method: "POST", token: first.token, body: claimBody });
const claim = claimed.json?.claim;
check(
  "QR claim is pending approval with no points yet",
  claimed.status === 201 && claim?.status === "pending_approval" && claim?.points === 10,
  JSON.stringify(claimed.json)
);
check("claim response never leaks the phone", !("phone" in (claim || {})) && !("mobileHash" in (claim || {})), JSON.stringify(claim));

const idem = await call("/api/public/reward/claim", { method: "POST", token: first.token, body: claimBody });
check("same idempotency key returns the same claim", idem.status === 200 && idem.json?.idempotent === true && idem.json?.claim?.id === claim?.id, JSON.stringify(idem.json));

const duplicate = await call("/api/public/reward/claim", {
  method: "POST",
  token: first.token,
  body: { ...claimBody, idempotencyKey: `idem-dup-${stamp}` },
});
check("duplicate claim is rejected", duplicate.status === 409, JSON.stringify(duplicate.json));

const myWallet = await call(`/api/public/reward/me?businessId=${encodeURIComponent(businessId)}`, { token: first.token });
check("wallet starts with zero points and one pending claim", myWallet.json?.points === 0 && myWallet.json?.claims?.length === 1, JSON.stringify(myWallet.json));
check("wallet response never contains the phone", !JSON.stringify(myWallet.json).includes("9100000001"), JSON.stringify(myWallet.json));

const pending = await call(`/api/owner/reward/claims?token=${encodeURIComponent(ownerToken)}`);
const pendingClaim = pending.json?.claims?.find((row) => row.id === claim?.id);
check("owner sees the pending claim with masked mobile", pendingClaim?.status === "pending_approval" && pendingClaim?.mobileMasked === "••••0001", JSON.stringify(pending.json));
check("owner claim view has no plaintext mobile", !JSON.stringify(pending.json).includes("9100000001"), JSON.stringify(pending.json));

const noReason = await call(`/api/owner/reward/${encodeURIComponent(claim?.id || "")}/reject?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: {},
});
check("reject requires a reason", noReason.status === 400, JSON.stringify(noReason.json));

const approved = await call(`/api/owner/reward/${encodeURIComponent(claim?.id || "")}/approve?token=${encodeURIComponent(ownerToken)}`, { method: "POST" });
check("client can approve the claim", approved.status === 200 && approved.json?.claim?.status === "approved", JSON.stringify(approved.json));
check("approved claim credits points", approved.json?.wallet?.points === 10, JSON.stringify(approved.json?.wallet));

const approveAgain = await call(`/api/owner/reward/${encodeURIComponent(claim?.id || "")}/approve?token=${encodeURIComponent(ownerToken)}`, { method: "POST" });
check("claim cannot be approved twice", approveAgain.status === 409, JSON.stringify(approveAgain.json));

const walletAfter = await call(`/api/public/reward/me?businessId=${encodeURIComponent(businessId)}`, { token: first.token });
check("wallet credits points exactly once", walletAfter.json?.points === 10 && walletAfter.json?.approved === 1, JSON.stringify(walletAfter.json));

const qrReuse = await call("/api/public/reward/claim", {
  method: "POST",
  token: first.token,
  body: { ...claimBody, idempotencyKey: `idem-reuse-${stamp}` },
});
check("same mobile cannot reuse the QR after approval", qrReuse.status === 409, JSON.stringify(qrReuse.json));

const second = await rewardLogin("9100000002", businessId, "Reward Guest Two");
const rejectedClaim = await call("/api/public/reward/claim", {
  method: "POST",
  token: second.token,
  body: {
    businessId,
    source: "take-reward",
    idempotencyKey: `idem-second-${stamp}`,
    otpVerificationId: second.otpVerificationId,
  },
});
check("Take a Reward creates a pending claim", rejectedClaim.status === 201 && rejectedClaim.json?.claim?.status === "pending_approval", JSON.stringify(rejectedClaim.json));

const rejected = await call(`/api/owner/reward/${encodeURIComponent(rejectedClaim.json?.claim?.id || "")}/reject?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { reason: "Did not meet the offer terms" },
});
check("client can reject with a reason", rejected.status === 200 && rejected.json?.claim?.status === "rejected", JSON.stringify(rejected.json));

const rejectedWallet = await call(`/api/public/reward/me?businessId=${encodeURIComponent(businessId)}`, { token: second.token });
check("rejected claim gives no points", rejectedWallet.json?.points === 0 && rejectedWallet.json?.rejected === 1, JSON.stringify(rejectedWallet.json));

const third = await rewardLogin("9100000003", businessId, "Reward Guest Three");
const thirdClaim = await call("/api/public/reward/claim", {
  method: "POST",
  token: third.token,
  body: {
    businessId,
    qr: qr.json?.token,
    source: "qr",
    idempotencyKey: `idem-third-${stamp}`,
    otpVerificationId: third.otpVerificationId,
  },
});
check("a different mobile can use the same QR", thirdClaim.status === 201, JSON.stringify(thirdClaim.json));
const thirdReject = await call(`/api/owner/reward/${encodeURIComponent(thirdClaim.json?.claim?.id || "")}/reject?token=${encodeURIComponent(ownerToken)}`, {
  method: "POST",
  body: { reason: "Left before collection" },
});
check("staff can reject the second QR claim", thirdReject.status === 200, JSON.stringify(thirdReject.json));
const thirdAfter = await call("/api/public/reward/me?businessId=" + encodeURIComponent(businessId), { token: third.token });
check("rejected QR claim gives no points", thirdAfter.json?.points === 0, JSON.stringify(thirdAfter.json));

const summary = await call(`/api/owner/reward/summary?token=${encodeURIComponent(ownerToken)}`);
check("reward summary counts real claims and points", summary.json?.approved === 1 && summary.json?.rejected === 2 && summary.json?.pointsIssued === 10, JSON.stringify(summary.json));

const audit = await call(`/api/owner/reward/audit?token=${encodeURIComponent(ownerToken)}`);
check("audit records approval with actor", audit.json?.rows?.some((row) => row.action === "approved" && row.claimId === claim?.id && row.actorId), JSON.stringify(audit.json));
check("audit records rejection reason", audit.json?.rows?.some((row) => row.action === "rejected" && row.reason === "Left before collection"), JSON.stringify(audit.json));

const noReward = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `No Reward Cafe ${stamp}`,
    storeCode: `nrwd${stamp.slice(-6)}`,
    type: "restaurant",
    modules: { review: false, menu: false, queue: true, rewards: false },
  },
});
const noRewardStore = noReward.json?.restaurant;
check("control business without reward created", Boolean(noRewardStore?.id), JSON.stringify(noReward.json).slice(0, 160));
const blockedInfo = await call(`/api/public/reward/${encodeURIComponent(noRewardStore?.slug || "missing")}`);
check("public reward page is blocked without entitlement", blockedInfo.status === 403, JSON.stringify(blockedInfo.json));
const blockedOwner = await call(`/api/owner/reward/summary?token=${encodeURIComponent(noRewardStore?.owner?.token || "")}`);
check("owner reward API is blocked without entitlement", blockedOwner.status === 403, JSON.stringify(blockedOwner.json));

const queuePin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "queue", pin: "2222", label: "Queue tablet" },
});
check("queue PIN created", queuePin.status === 201, JSON.stringify(queuePin.json));
const pinLogin = await call("/api/client/pin-login", {
  method: "POST",
  body: { id: queuePin.json?.entry?.id, pin: "2222" },
});
check("queue PIN login works", pinLogin.status === 200 && Boolean(pinLogin.json?.token), JSON.stringify(pinLogin.json));
const scoped = await call("/api/owner/reward/summary", { token: pinLogin.json?.token });
check("PIN without reward scope cannot approve claims", scoped.status === 403, JSON.stringify(scoped.json));

const rewardPin = await call("/api/admin/pins", {
  method: "POST",
  token: adminToken,
  body: { businessId, scope: "reward", pin: "3333", label: "Reward tablet" },
});
check("reward PIN created", rewardPin.status === 201, JSON.stringify(rewardPin.json));
const rewardPinLogin = await call("/api/client/pin-login", {
  method: "POST",
  body: { id: rewardPin.json?.entry?.id, pin: "3333" },
});
check("reward PIN login works", rewardPinLogin.status === 200 && Boolean(rewardPinLogin.json?.token), JSON.stringify(rewardPinLogin.json));
const allowed = await call("/api/owner/reward/summary", { token: rewardPinLogin.json?.token });
check("PIN with reward scope can read reward summary", allowed.status === 200, JSON.stringify(allowed.json));

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
