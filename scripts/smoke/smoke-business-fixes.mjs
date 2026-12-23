// Admin Business tab fixes (Dec 22-23, 2026):
// - >32kb logo uploads for admin + owner (global 32kb parser used to win)
// - owner profile accepts the same brand/store fields as the admin editor
// - module-scoped QR/link/action view + store details only in All Business
// - client/owner profile store fields + logo upload hardening
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.SMOKE_BASE || "http://127.0.0.1:4199";
const PASSWORD = process.env.ADMIN_PASSWORD || "smoke-test-password";
const ROOT = path.resolve(import.meta.dirname, "..", "..");

let pass = 0;
let fail = 0;
function check(name, ok, extra = "") {
  if (ok) {
    pass += 1;
    console.log(`PASS  ${name}`);
  } else {
    fail += 1;
    console.log(`FAIL  ${name}${extra ? ` - ${String(extra).slice(0, 220)}` : ""}`);
  }
}

async function call(pathname, { method = "GET", token, body } = {}) {
  const res = await fetch(`${BASE}${pathname}`, {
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
const adminToken = admin.json?.token;
check("admin login", Boolean(adminToken), JSON.stringify(admin.json).slice(0, 160));

const stamp = Date.now().toString(36);
const storeCode = `fix${stamp.slice(-6)}`;
const created = await call("/api/admin/restaurants", {
  method: "POST",
  token: adminToken,
  body: {
    name: `Fixes ${stamp}`,
    brandName: "Fixes Brand",
    storeCode,
    type: "restaurant",
    googleUrl: "https://maps.google.com/?q=fixes",
    modules: { review: true, menu: true, queue: true, rewards: false },
    ownerName: "Fix Owner",
    ownerEmail: `fix${stamp}@example.com`,
    ownerPassword: "smoke-pass-123",
    city: "Pune",
    area: "Kothrud",
    phone: "9876543210",
    hours: "9am - 9pm",
    avgServiceMin: 8,
    geo: { lat: 18.5, lng: 73.8 },
  },
});
const store = created.json?.restaurant;
const businessId = store?.id;
const ownerToken = store?.owner?.token;
check(
  "business created for fix checks",
  created.status === 201 && Boolean(businessId && ownerToken),
  JSON.stringify(created.json).slice(0, 200)
);

if (businessId && ownerToken) {
  // ~53kb of base64 JSON: well over the 32kb global parser limit, under the
  // 900k media ceiling. The upload routes must parse this with their own 3mb
  // parser instead of failing with 413 before the handler runs.
  const dataUrl = `data:image/png;base64,${Buffer.alloc(40_000, 7).toString("base64")}`;
  check("test image payload is over 32kb", JSON.stringify({ dataUrl }).length > 32 * 1024);

  const adminLogo = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}/logo`, {
    method: "POST",
    token: adminToken,
    body: { dataUrl },
  });
  const adminLogoUrl = adminLogo.json?.url;
  check(
    "admin logo upload over 32kb succeeds",
    adminLogo.status === 201 && /^\/api\/media2\/img_[a-z0-9]+$/.test(adminLogoUrl || ""),
    JSON.stringify(adminLogo.json)
  );

  const ownerLogo = await call(`/api/owner/profile/logo?token=${encodeURIComponent(ownerToken)}`, {
    method: "POST",
    body: { dataUrl },
  });
  const ownerLogoUrl = ownerLogo.json?.url;
  check(
    "owner logo upload over 32kb succeeds",
    ownerLogo.status === 201 && /^\/api\/media2\/img_[a-z0-9]+$/.test(ownerLogoUrl || ""),
    JSON.stringify(ownerLogo.json)
  );

  if (adminLogoUrl) {
    const media = await fetch(`${BASE}${adminLogoUrl}`);
    const bytes = Buffer.from(await media.arrayBuffer());
    check(
      "uploaded logo is served as an image",
      media.status === 200 &&
        (media.headers.get("content-type") || "").startsWith("image/png") &&
        bytes.length === 40_000,
      `status=${media.status} type=${media.headers.get("content-type")} bytes=${bytes.length}`
    );
  }

  const ownerStoreCode = `own${stamp.slice(-6)}`;
  const ownerPatch = await call(`/api/owner/profile?token=${encodeURIComponent(ownerToken)}`, {
    method: "PATCH",
    body: {
      name: store.name,
      brandName: "Owner Brand",
      storeCode: ownerStoreCode,
      storeNumber: "42",
      avgServiceMin: 7,
      city: "Mumbai",
      area: "Bandra",
      phone: "9123456780",
      hours: "10am - 11pm",
      geo: { lat: 19.06, lng: 72.83 },
    },
  });
  const ownerSaved = ownerPatch.json?.restaurant;
  check(
    "owner profile accepts store details",
    ownerPatch.status === 200 &&
      ownerSaved?.brandName === "Owner Brand" &&
      ownerSaved?.storeCode === ownerStoreCode &&
      ownerSaved?.storeNumber === "42" &&
      ownerSaved?.avgServiceMin === 7 &&
      ownerSaved?.city === "Mumbai" &&
      ownerSaved?.area === "Bandra" &&
      ownerSaved?.geo?.lat === 19.06 &&
      ownerSaved?.geo?.lng === 72.83,
    JSON.stringify(ownerPatch.json).slice(0, 240)
  );

  // A changed store code must resolve for public links.
  const ownerGet = await call(`/api/owner?token=${encodeURIComponent(ownerToken)}`);
  check(
    "owner save persists and is returned",
    ownerGet.status === 200 &&
      ownerGet.json?.restaurant?.storeCode === ownerStoreCode &&
      ownerGet.json?.restaurant?.storeNumber === "42" &&
      ownerGet.json?.restaurant?.avgServiceMin === 7,
    JSON.stringify(ownerGet.json?.restaurant || {}).slice(0, 200)
  );

  if (ownerLogoUrl) {
    const ownerLogoPatch = await call(`/api/owner/profile?token=${encodeURIComponent(ownerToken)}`, {
      method: "PATCH",
      body: { logo: ownerLogoUrl },
    });
    const ownerStores = await call(`/api/owner/stores?token=${encodeURIComponent(ownerToken)}`);
    const ownerStore = (ownerStores.json?.stores || []).find((item) => item.id === businessId);
    const adminAfterOwner = await call("/api/admin/restaurants", { token: adminToken });
    const adminAfterOwnerRow = (adminAfterOwner.json?.restaurants || []).find((item) => item.id === businessId);
    const publicAfterOwner = await call(`/api/public/restaurant/${encodeURIComponent(ownerStoreCode)}`);
    check(
      "owner logo propagates to owner stores, admin list and public page",
      ownerLogoPatch.status === 200 &&
        ownerLogoPatch.json?.restaurant?.logo === ownerLogoUrl &&
        ownerStore?.logo === ownerLogoUrl &&
        adminAfterOwnerRow?.logo === ownerLogoUrl &&
        publicAfterOwner.json?.restaurant?.logo === ownerLogoUrl,
      JSON.stringify({
        patch: ownerLogoPatch.json?.restaurant?.logo,
        store: ownerStore?.logo,
        admin: adminAfterOwnerRow?.logo,
        public: publicAfterOwner.json?.restaurant?.logo,
      }).slice(0, 240)
    );
  }

  const adminPatch = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}`, {
    method: "PATCH",
    token: adminToken,
    body: {
      brandName: "Admin Brand",
      storeNumber: "77",
      avgServiceMin: 6,
      geo: { lat: 12.97, lng: 77.59 },
      // Old stored path must be accepted and emitted via the binary-safe v2 path.
      logo: (adminLogoUrl || "").replace("/api/media2/", "/api/media/"),
    },
  });
  const adminSaved = adminPatch.json?.restaurant;
  check(
    "admin store details + logo patch work",
    adminPatch.status === 200 &&
      adminSaved?.brandName === "Admin Brand" &&
      adminSaved?.storeNumber === "77" &&
      adminSaved?.avgServiceMin === 6 &&
      adminSaved?.geo?.lat === 12.97 &&
      adminSaved?.logo === adminLogoUrl,
    JSON.stringify(adminPatch.json).slice(0, 240)
  );

  const list = await call("/api/admin/restaurants", { token: adminToken });
  const listed = (list.json?.restaurants || []).find((item) => item.id === businessId);
  check(
    "admin list reflects saved store details",
    list.status === 200 &&
      listed?.brandName === "Admin Brand" &&
      listed?.storeNumber === "77" &&
      listed?.logo === adminLogoUrl,
    JSON.stringify(listed || {}).slice(0, 200)
  );

  if (adminLogoUrl) {
    const ownerGetAfterAdmin = await call(`/api/owner?token=${encodeURIComponent(ownerToken)}`);
    const ownerStoresAfterAdmin = await call(`/api/owner/stores?token=${encodeURIComponent(ownerToken)}`);
    const publicRestaurant = await call(`/api/public/restaurant/${encodeURIComponent(ownerStoreCode)}`);
    const publicMenuLogo = await call(`/api/public/menu/${encodeURIComponent(ownerStoreCode)}`);
    const publicQueueLogo = await call(`/api/public/queue/${encodeURIComponent(ownerStoreCode)}`);
    const ownerStoreLogo = (ownerStoresAfterAdmin.json?.stores || []).find(
      (item) => item.id === businessId
    )?.logo;
    check(
      "admin logo propagates to owner console and public pages",
      ownerGetAfterAdmin.json?.restaurant?.logo === adminLogoUrl &&
        ownerStoreLogo === adminLogoUrl &&
        publicRestaurant.json?.restaurant?.logo === adminLogoUrl &&
        publicMenuLogo.json?.restaurant?.logo === adminLogoUrl &&
        publicQueueLogo.json?.restaurant?.logo === adminLogoUrl,
      JSON.stringify({
        owner: ownerGetAfterAdmin.json?.restaurant?.logo,
        stores: ownerStoreLogo,
        restaurant: publicRestaurant.json?.restaurant?.logo,
        menu: publicMenuLogo.json?.restaurant?.logo,
        queue: publicQueueLogo.json?.restaurant?.logo,
      }).slice(0, 260)
    );
  }

  // Other endpoints must keep the small JSON parser (no accidental global lift).
  const bigOther = await call(`/api/owner/profile?token=${encodeURIComponent(ownerToken)}`, {
    method: "PATCH",
    body: { name: "x".repeat(40_000) },
  });
  check("ordinary routes keep the 32kb JSON limit", bigOther.status === 413, `status=${bigOther.status}`);

  // Menu photo upload must return and persist the binary-safe URL too.
  const menuDataUrl = `data:image/jpeg;base64,${Buffer.alloc(35_000, 9).toString("base64")}`;
  const menuUpload = await call(`/api/owner/menu/image?token=${encodeURIComponent(ownerToken)}`, {
    method: "POST",
    body: { dataUrl: menuDataUrl },
  });
  const menuUrl = menuUpload.json?.url;
  check(
    "owner menu photo upload returns media2 URL",
    menuUpload.status === 201 && /^\/api\/media2\/img_[a-z0-9]+$/.test(menuUrl || ""),
    JSON.stringify(menuUpload.json).slice(0, 160)
  );
  if (menuUrl) {
    const menuSave = await call(`/api/owner/menu?token=${encodeURIComponent(ownerToken)}`, {
      method: "PUT",
      body: { sections: [{ name: "Chai", items: [{ name: "Cutting", price: "20", image: menuUrl }] }] },
    });
    const savedImage = menuSave.json?.sections?.[0]?.items?.[0]?.image;
    const publicMenu = await call(`/api/public/menu/${encodeURIComponent(ownerStoreCode)}`);
    const publicImage = publicMenu.json?.sections?.[0]?.items?.[0]?.image;
    check(
      "menu save and public menu keep the canonical media2 image URL",
      menuSave.status === 200 && savedImage === menuUrl && publicImage === menuUrl,
      JSON.stringify({ savedImage, publicImage }).slice(0, 200)
    );
  }

  // Admin review-texts editor: reads the seeded pool and saves edits back.
  const textsGet = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}/review-texts`, {
    token: adminToken,
  });
  const seededTexts = textsGet.json?.texts || {};
  const fiveStar = Array.isArray(seededTexts["5"]) ? seededTexts["5"] : [];
  check(
    "admin review texts load populated saved pools",
    textsGet.status === 200 && fiveStar.length > 0 && typeof textsGet.json?.poolSource === "string",
    JSON.stringify(textsGet.json).slice(0, 200)
  );
  const customText = "Smoke-edited review text for the admin editor";
  const savedTexts = {
    ...seededTexts,
    "5": [customText, ...fiveStar.slice(0, 1)],
  };
  const textsPut = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}/review-texts`, {
    method: "PUT",
    token: adminToken,
    body: { texts: savedTexts },
  });
  const textsReread = await call(`/api/admin/restaurants/${encodeURIComponent(businessId)}/review-texts`, {
    token: adminToken,
  });
  check(
    "admin review texts save and read back after reload",
    textsPut.status === 200 &&
      textsPut.json?.poolSource === "manual" &&
      textsPut.json?.texts?.["5"]?.[0] === customText &&
      textsReread.status === 200 &&
      textsReread.json?.texts?.["5"]?.[0] === customText,
    JSON.stringify({ put: textsPut.json?.poolSource, reread: textsReread.json?.texts?.["5"]?.[0] }).slice(0, 200)
  );
}

/* ------------------------------------------------------------------ */
/* Source guards for the UI fixes                                      */
/* ------------------------------------------------------------------ */
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const adminSrc = read("src/components/product/AdminPage.tsx");
const clientSrc = read("src/components/product/admin/ClientProfilePanel.tsx");
const ownerSrc = read("src/components/product/owner/OwnerProfilePanel.tsx");
const serverSrc = read("server/app.js");

check(
  "business header + row share one grid constant",
  (adminSrc.match(/BUSINESS_ROW_GRID/g) || []).length >= 3 &&
    !adminSrc.includes("lg:grid-cols-[2fr_1.1fr_1fr_0.9fr_auto]")
);
check(
  "business rows replace ambiguous dashes",
  adminSrc.includes('"Owner not added"') &&
    adminSrc.includes('"No expiry"') &&
    adminSrc.includes('"No amount"')
);
const reviewModalSrc = read("src/components/product/admin/ReviewTextsModal.tsx");
const reviewEditorSrc = read("src/components/product/admin/ReviewTextsEditor.tsx");
const linksSrc = read("src/components/product/admin/BusinessLinks.tsx");
const accessCodesSrc = read("src/components/product/admin/AccessCodesPanel.tsx");
check(
  "module pages scope QR tabs, links and review actions",
  adminSrc.includes("const inScope = (module: ModuleScope)") &&
    adminSrc.includes('modules.review && inScope("review")') &&
    adminSrc.includes("scope={businessScope}") &&
    linksSrc.includes("!scope || item.id === scope") &&
    adminSrc.includes("<ReviewTextsModal") &&
    adminSrc.includes('aria-haspopup="dialog"') &&
    !adminSrc.includes("<ReviewTextsEditor")
);
check(
  "edit review texts opens a visible modal editor with loading/error states",
  reviewModalSrc.includes('role="dialog"') &&
    reviewModalSrc.includes('aria-modal="true"') &&
    reviewModalSrc.includes("ReviewTextsEditor") &&
    reviewModalSrc.includes('event.key === "Escape"') &&
    reviewEditorSrc.includes("Loading saved texts") &&
    reviewEditorSrc.includes("loadError") &&
    reviewEditorSrc.includes("Try again")
);
check(
  "access codes panel offers cancel revoke for revoked codes",
  accessCodesSrc.includes("restoreAccessCode") &&
    accessCodesSrc.includes("Cancel revoke") &&
    accessCodesSrc.includes("Undo2")
);
check(
  "assistant client screen explains revoke vs the owner's own login",
  accessCodesSrc.includes("without sharing the owner&apos;s email or password") &&
    accessCodesSrc.includes("own login is separate and keeps working") &&
    accessCodesSrc.includes("Extend access") &&
    adminSrc.includes('title: "Assistant Client"')
);
check(
  "store details form lives in All Business only (not module tabs)",
  /\{!businessScope \? \([\s\S]{0,220}<StoreDetailsForm/.test(adminSrc) &&
    (adminSrc.match(/<StoreDetailsForm/g) || []).length === 1 &&
    !/businessScope[^\n]*<StoreDetailsForm/.test(adminSrc)
);
check(
  "client profile has full store fields and upload hardening",
  clientSrc.includes('label="Brand"') &&
    clientSrc.includes('label="Store code"') &&
    clientSrc.includes('label="Store no."') &&
    clientSrc.includes('label="Avg min / guest"') &&
    clientSrc.includes('label="Latitude"') &&
    clientSrc.includes('label="Longitude"') &&
    clientSrc.includes("brandName: form.brandName.trim()") &&
    clientSrc.includes("geo: { lat, lng }") &&
    clientSrc.includes('role="alert"') &&
    clientSrc.includes("logoInputRef.current.value = \"\"") &&
    clientSrc.includes("data-logo-upload=\"client\"")
);
check(
  "owner profile has matching store fields and upload error",
  ownerSrc.includes('label="Brand"') &&
    ownerSrc.includes('label="Store code"') &&
    ownerSrc.includes('label="Store no."') &&
    ownerSrc.includes('label="Avg min / guest"') &&
    ownerSrc.includes('label="Latitude"') &&
    ownerSrc.includes('label="Longitude"') &&
    ownerSrc.includes("brandName: form.brandName.trim()") &&
    ownerSrc.includes("geo: { lat, lng }") &&
    ownerSrc.includes('role="alert"') &&
    ownerSrc.includes("fileRef.current.value = \"\"") &&
    ownerSrc.includes("data-logo-upload=\"owner\"")
);
check(
  "server parses both logo routes with the larger limit",
  serverSrc.includes('"/api/owner/profile/logo"') &&
    serverSrc.includes("usesLargeJsonBody(req.path)") &&
    /\\\/api\\\/admin\\\/restaurants\\\/\[\^\/\]\+\\\/logo/.test(serverSrc) &&
    /LARGE_JSON_PATHS\.has\(pathname\)/.test(serverSrc)
);
check(
  "owner profile schema accepts store fields",
  /const ownerProfileSchema = z\.object\(\{[\s\S]{0,700}brandName:[\s\S]{0,900}geo:/.test(serverSrc) &&
    serverSrc.includes("applyRestaurantPatch(business, parsed.data)")
);

const shareSrc = read("src/components/product/LinkShareActions.tsx");
const ownerPageSrc = read("src/components/product/OwnerPage.tsx");
const qrBundleSrc = read("src/components/product/QrBundle.tsx");
const rewardSrc = read("src/components/product/owner/RewardConsole.tsx");
const insightsSrc = read("src/components/product/owner/InsightsPanel.tsx");
const menuSrc = read("src/components/product/owner/MenuManager.tsx");

check(
  "shared LinkShareActions provides copy + WhatsApp/Email/native share",
  shareSrc.includes("export function LinkShareActions") &&
    shareSrc.includes("copyText(url)") &&
    shareSrc.includes("https://wa.me/?text=") &&
    shareSrc.includes("mailto:?subject=") &&
    shareSrc.includes("navigator.share") &&
    shareSrc.includes("data-link-actions")
);
check(
  "admin purpose link + QR rows use shared copy/share (no base page link)",
  adminSrc.includes("<BusinessLinks") &&
    !adminSrc.includes("Base page") &&
    ["Owner login link", "User review page", "User menu page", "User queue page", "User reward page"].every(
      (label) => linksSrc.includes(label)
    ) &&
    ["Copy QR code", "Download QR code", "<LinkShareActions"].every((text) => linksSrc.includes(text))
);
check(
  "owner module tabs + QrBundle + reward link use shared copy/share",
  ownerPageSrc.includes('<LinkShareActions url={url}') &&
    qrBundleSrc.includes("<LinkShareActions") &&
    qrBundleSrc.includes('copyLabel="Copy link"') &&
    qrBundleSrc.includes("downloadQr(") &&
    rewardSrc.includes("<LinkShareActions")
);
check(
  "owner sidebar icons match admin (QR Review / Menu / Queue)",
  /id: "texts",[\s\S]{0,120}icon: QrCode/.test(ownerPageSrc) &&
    /id: "menu",[\s\S]{0,120}icon: UtensilsCrossed/.test(ownerPageSrc) &&
    /id: "queue",[\s\S]{0,120}icon: ListOrdered/.test(ownerPageSrc) &&
    !/id: "queue",[\s\S]{0,120}icon: Scissors/.test(ownerPageSrc) &&
    !/id: "texts",[\s\S]{0,120}icon: MessageSquare/.test(ownerPageSrc)
);
check(
  "owner keeps dead quick-links block and dashboard links box removed",
  !ownerPageSrc.includes('className="mt-2 hidden"') &&
    !ownerPageSrc.includes("function OwnerLinksBox") &&
    !ownerPageSrc.includes("data-owner-links") &&
    !/activeTabAllowed && !hasOwnLinkCard/.test(ownerPageSrc) &&
    ownerPageSrc.includes("rewardLink(storeRef)") &&
    ownerPageSrc.includes("data-tab-link")
);
check(
  "admin removes Base page link and keeps billing fields out of module tabs",
  !adminSrc.includes("Base page") &&
    !adminSrc.includes("Copy base") &&
    adminSrc.includes("BUSINESS_ROW_GRID_SCOPED") &&
    /\{!businessScope \? \(\s*<div className="mt-3 rounded-xl[\s\S]{0,500}Subscription/.test(adminSrc) &&
    /\{!businessScope \? \(\s*<div className="min-w-0">[\s\S]{0,300}Owner not added/.test(adminSrc)
);
check(
  "setup checklist removed from owner insights UI",
  !insightsSrc.includes("Setup checklist") &&
    !insightsSrc.includes("data.checklist.map") &&
    !insightsSrc.includes("stateTone")
);
check(
  "digital menu is category-first with add item inside category",
  menuSrc.includes("MENU_PRESETS") &&
    menuSrc.includes("data-menu-categories") &&
    menuSrc.includes("data-menu-suggestions") &&
    menuSrc.includes("data-preset-category") &&
    menuSrc.includes("data-add-category") &&
    menuSrc.includes("data-menu-category-editor") &&
    menuSrc.includes("data-add-item") &&
    menuSrc.includes("Suggested categories") &&
    menuSrc.includes("Choose a category to see its items") &&
    menuSrc.indexOf("data-menu-categories") < menuSrc.indexOf("data-menu-category-editor") &&
    menuSrc.indexOf("data-menu-category-editor") < menuSrc.indexOf("data-add-item")
);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
