import { randomBytes, randomInt, createHash, createHmac, timingSafeEqual } from "node:crypto";
import cors from "cors";
import express from "express";
import { z } from "zod";
import { dbGet, dbSet, dbList, dbDel, storageDriver, storageLocation } from "./store.js";
import {
  businessView as entitlementBusinessView,
  can as entitlementCan,
  normaliseProduct as normaliseEntitlementProduct,
  isSingleProduct,
  visibleProducts as entitlementVisibleProducts,
} from "../src/lib/entitlement-engine.mjs";
import {
  addStats,
  blankStats,
  hydrateReviews,
  qrStatsFrom,
  readEventEntries,
  readEvents,
  readFeedback,
  readScans,
  recordEvent,
  recordFeedback,
  recordScan,
  restEventPrefix,
  scanStats,
  summarize,
} from "./events.js";
import { buildReviewPool, categoryPool, fallbackPool } from "./reviews.js";
import { MAX_PLANS, PLAN_DURATIONS, ensurePlans, findPlan, listPlans, planDuration, readPlanDoc, savePlans } from "./plans.js";
import { listReminders, markReminderSent, sendExpiryReminders } from "./reminders.js";
import { createPin, extendPin, rotatePin, revokePin, restorePin, listPins, checkPin, checkPinSession } from "./pins.js";
import { TEST_LOGINS, TEST_OWNER_PASSWORD, TEST_CUSTOMER_PHONE, testLoginById } from "./test-logins.js";
import { buildSitemap } from "./sitemap.js";
import {
  leadMail,
  mailStatus,
  renewalMail,
  sendMail,
  signupApprovedMail,
  signupRejectedMail,
} from "./mail.js";
import {
  ACTIVITY_MODULES,
  ACTIVITY_ROLES,
  logActivity,
  listActivity,
  listBusinessActivity,
  queryActivity,
  runAsActor,
} from "./activity.js";
import {
  businessDetailChanges,
  businessPlanChanges,
  categoryChanges,
  menuChanges,
  planCatalogueChanges,
  reviewTextChanges,
} from "./activity-changes.js";
import { createLead, listLeads, markAllLeadsSeen, updateLead } from "./leads.js";
import { expireSubscriptions } from "./expiry.js";
import {
  approveSignup,
  consumePasswordReset,
  createPasswordReset,
  createSignupRequest,
  findSignupByEmail,
  getSignup,
  getSignupSecret,
  listSignups,
  markAllSignupsSeen,
  markPasswordResetUsed,
  passwordResetMail,
  rejectSignup,
  setSignupBusinessId,
  signupApprovalMail,
  signupExpiryLabel,
  signupSelection,
  confirmSignupEmail,
  sendSignupConfirmation,
} from "./signup.js";
import { MAX_REMINDER_DAYS, readPlatformSettings, savePlatformSettings, RETENTION_CHOICES } from "./settings.js";
import {
  createAdminAccount,
  createApprovalRequest,
  deleteAdminAccount,
  findAdminAccount,
  getAdminAccount,
  getApprovalRequest,
  listAdminAccounts,
  listApprovalRequests,
  resolveApprovalRequest,
  touchAdminLogin,
  updateAdminAccount,
  verifyAdminCredentials,
} from "./admin-access.js";
import {
  closeRenewalRequests,
  createRenewalRequest,
  dismissRenewalRequest,
  listRenewalRequests,
  removeRenewalRequests,
} from "./renewals.js";
import {
  QUEUE_LINK_DAYS,
  VISITOR_EVENT_CAP,
  browserOf,
  buildVisitorProfiles,
  filterVisitors,
  platformOf,
  readQueueCustomers,
  visitorPageParams,
} from "./visitors.js";
import {
  deliverOtp,
  notifyQueueTurn,
  otpRequired,
  queueChannels,
  queueOtpMode,
} from "./notify.js";
import {
  addOwnerStore,
  ensureBrand,
  getBrand,
  getBusiness,
  getBusinessByOwnerEmail,
  getBusinessByOwnerToken,
  getBusinessBySlug,
  hashPassword,
  listBrandStores,
  listBusinesses,
  listOwnerBusinesses,
  migrateAllBusinesses,
  normalizeBusiness,
  normalizeDemoRating,
  publicStore,
  sanitizeReviewTexts,
  saveBusiness,
  seedReviewTexts,
  slugify,
  uniqueSlug,
  updateReviewTexts,
  verifyPassword,
} from "./business.js";
import { describeApproval } from "./approval-summary.js";
import { cleanLogoUrl } from "./media-url.js";
import {
  ALL_CATEGORY,
  CATEGORY_TYPES,
  addCategory,
  categoryType,
  deleteCategory,
  ensureCategories,
  knownCategory,
  listCategories,
  publicCategoryLabels,
  updateCategory,
} from "./categories.js";

export const app = express();

/* ------------------------------------------------------------------ */
/* Config                                                              */
/* ------------------------------------------------------------------ */

const DEFAULT_AUTH_SECRET = "dev-secret-change-me-in-prod";
const DEFAULT_ADMIN_PASSWORD = "silveri-admin";
const IS_HOSTED =
  process.env.NODE_ENV === "production" ||
  Boolean(process.env.NETLIFY) ||
  Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);

const AUTH_SECRET = process.env.AUTH_SECRET || DEFAULT_AUTH_SECRET;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD;
const TOKEN_TTL_MS = 1000 * 60 * 60 * 12; // 12h

/* A public repo means the fallback secret and password above are known to
 * everyone. On a hosted deploy those must never be used, otherwise anyone can
 * mint an admin token or open the admin console with a guessed password. */
function assertSecureConfig() {
  if (!IS_HOSTED) return;
  const problems = [];
  if (!process.env.AUTH_SECRET || process.env.AUTH_SECRET === DEFAULT_AUTH_SECRET) {
    problems.push("AUTH_SECRET is missing or still the public fallback");
  }
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === DEFAULT_ADMIN_PASSWORD) {
    problems.push("ADMIN_PASSWORD is missing or still the public fallback");
  }
  if (problems.length > 0) {
    throw new Error(
      `Refusing to start on a hosted deploy: ${problems.join("; ")}. ` +
        "Set both in the hosting environment before deploying."
    );
  }
}
assertSecureConfig();

/**
 * Built-in demo business used by the landing page "Try demo QR". It runs the
 * real review flow (including the private-feedback popup) but never writes
 * analytics or feedback into a real business.
 */
const DEMO_SLUG = "silveri-demo";
const DEMO_BUSINESS = {
  id: "demo_business",
  slug: DEMO_SLUG,
  schemaVersion: 3,
  name: "Silveri Café",
  address: "Preview mode · nothing is saved",
  type: "restaurant",
  brandId: "silveri-demo",
  brandName: "Silveri",
  storeCode: "preview",
  storeNumber: "1",
  city: "Pune",
  area: "Preview counter",
  phone: "",
  hours: "9:00 am – 11:00 pm",
  avgServiceMin: 8,
  geo: { lat: null, lng: null },
  googleUrl: "https://www.google.com/maps",
  modules: { review: true, menu: true, queue: true },
  review: {
    googleUrl: "https://www.google.com/maps",
    poolSource: "curated",
    texts: fallbackPool("Silveri Café", "restaurant"),
  },
  menu: {
    updatedAt: null,
    sections: [
      {
        id: "demo_menu_1",
        name: "Coffee & Chai",
        items: [
          {
            id: "demo_item_1",
            name: "Filter Coffee",
            price: "₹70",
            description: "Strong decoction, hot milk, served in a steel tumbler.",
            image: null,
            active: true,
          },
          {
            id: "demo_item_2",
            name: "Masala Chai",
            price: "₹40",
            description: "Ginger, cardamom and a proper boil.",
            image: null,
            active: true,
          },
          {
            id: "demo_item_3",
            name: "Cold Coffee",
            price: "₹110",
            description: "Blended with ice cream, no extra sugar needed.",
            image: null,
            active: true,
          },
        ],
      },
      {
        id: "demo_menu_2",
        name: "All-Day Breakfast",
        items: [
          {
            id: "demo_item_4",
            name: "Masala Omelette Toast",
            price: "₹120",
            description: "Two eggs, onion, chilli, buttered toast.",
            image: null,
            active: true,
          },
          {
            id: "demo_item_5",
            name: "Poha",
            price: "₹60",
            description: "Light, lemony, with peanuts and sev on top.",
            image: null,
            active: true,
          },
          {
            id: "demo_item_6",
            name: "Cheese Sandwich",
            price: "₹90",
            description: "Grilled, with mint chutney on the side.",
            image: null,
            active: true,
          },
        ],
      },
      {
        id: "demo_menu_3",
        name: "Something Sweet",
        items: [
          {
            id: "demo_item_7",
            name: "Chocolate Brownie",
            price: "₹95",
            description: "Warm, dense, served with a scoop of vanilla.",
            image: null,
            active: true,
          },
          {
            id: "demo_item_8",
            name: "Gulab Jamun (2 pc)",
            price: "₹70",
            description: "Fresh from the syrup, not too sweet.",
            image: null,
            active: true,
          },
        ],
      },
    ],
  },
};

function isDemoRequest(slug, restaurantId) {
  return slug === DEMO_SLUG || restaurantId === DEMO_BUSINESS.id;
}

/* Demo queue: the whole OTP + token flow runs for real, but codes are returned
 * in the response and entries live in memory, so nothing is stored and no SMS
 * is ever sent. */
const demoOtps = new Map();

function demoQueueEntry(phone, name) {
  const now = Date.now();
  return {
    id: "demo_entry",
    token: 4,
    name: (name || "").trim() || "Guest",
    phone: phone ? phone.slice(-4) : "",
    status: "waiting",
    joinedAt: new Date(now).toISOString(),
    joinedAtMs: now,
    calledAt: null,
    day: queueToday(),
  };
}

function demoQueueSnapshot(entryId) {
  const now = Date.now();
  const minutesAgo = (minutes) => new Date(now - minutes * 60000).toISOString();
  const day = queueToday();
  const current = {
    id: "demo_serving",
    token: 1,
    name: "Aarav",
    phone: "",
    status: "serving",
    joinedAt: minutesAgo(18),
    joinedAtMs: now - 18 * 60000,
    calledAt: minutesAgo(2),
    day,
  };
  const waiting = [
    {
      id: "demo_wait_2",
      token: 2,
      name: "Priya",
      phone: "",
      status: "waiting",
      joinedAt: minutesAgo(11),
      joinedAtMs: now - 11 * 60000,
      calledAt: null,
      day,
    },
    {
      id: "demo_wait_3",
      token: 3,
      name: "Rohit",
      phone: "",
      status: "waiting",
      joinedAt: minutesAgo(6),
      joinedAtMs: now - 6 * 60000,
      calledAt: null,
      day,
    },
  ];
  const mine = entryId === "demo_entry" ? demoQueueEntry("") : null;
  return {
    restaurant: publicBusinessView(DEMO_BUSINESS),
    day,
    open: true,
    otp: { required: true, mode: "dev" },
    current: publicQueueEntry(current),
    waiting: waiting.length + (mine ? 1 : 0),
    total: waiting.length + 1 + (mine ? 1 : 0),
    entry: ownQueueEntry(mine),
    ahead: mine ? waiting.length + 1 : 0,
    avgServiceMin: 8,
    estimateMin: mine ? (waiting.length + 1) * 8 : null,
    previous: [
      {
        id: "demo_prev_0",
        token: 0,
        name: "Guest",
        phone: "",
        status: "done",
        joinedAt: minutesAgo(25),
        joinedAtMs: now - 25 * 60000,
        calledAt: minutesAgo(14),
        day,
      },
    ].map(publicQueueEntry),
  };
}

const allowedOrigins = (process.env.ALLOWED_ORIGIN ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

app.disable("x-powered-by");
app.use(
  cors({
    origin: allowedOrigins.length > 0 ? allowedOrigins : false,
    methods: ["GET", "POST"],
  })
);
const smallJson = express.json({ limit: "32kb" });
// Image uploads carry a compressed data URL, so those routes parse a larger
// body themselves instead of raising the limit for every endpoint. This must
// include every upload route or the 32kb parser rejects the body before the
// route-level 3mb parser gets a chance to run.
const LARGE_JSON_PATHS = new Set(["/api/owner/menu/image", "/api/owner/profile/logo"]);
function usesLargeJsonBody(pathname) {
  return LARGE_JSON_PATHS.has(pathname) || /^\/api\/admin\/restaurants\/[^/]+\/logo$/.test(pathname);
}
app.use((req, res, next) => {
  if (usesLargeJsonBody(req.path)) {
    next();
    return;
  }
  smallJson(req, res, next);
});

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

function combineStats(primary, legacy) {
  const result = blankStats();
  addStats(result, primary);
  addStats(result, legacy);
  return result;
}

/**
 * Netlify Blobs is eventually consistent, so a key written a moment ago can
 * still miss on another function instance. For the lookups that sit on the
 * critical path (slug -> restaurant, owner token -> restaurant) a short retry
 * avoids a confusing 404 right after a business is created or an event is sent.
 */
async function dbGetRetry(key, attempts = 3, delayMs = 150) {
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    const value = await dbGet(key);
    if (value != null) return value;
    if (attempt < attempts - 1) {
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  return null;
}

/**
 * Merge append-only analytics into one restaurant document for API responses.
 * `legacy` entries (stats/recent/feedback written inside the document before the
 * event log existed) are kept so nothing already collected is lost.
 */
function withAnalytics(rest, summary) {
  const { byRest, byQr } = summary;
  const qrs = (rest.qrs || []).map((qr) => ({
    ...qr,
    stats: combineStats(byQr ? qrStatsFrom(byQr, rest.id, qr.id) : null, qr.stats || null),
  }));
  return {
    ...rest,
    stats: combineStats(byRest ? byRest.get(rest.id) || null : null, rest.stats || null),
    qrs,
  };
}

function toRecent(event) {
  return {
    ts: new Date(event.ts).toISOString(),
    type: event.type,
    rating: event.rating ?? null,
    review: event.review ?? null,
    qrId: event.qrId || null,
    restaurantId: event.restId || null,
    ip: event.ip || null,
    ipHash: event.ipHash || null,
    deviceId: event.deviceId || null,
    userAgent: event.userAgent || null,
    clicked: Boolean(event.clicked),
    sessionId: event.sessionId || null,
    category: event.category || null,
  };
}

/** Owner payloads keep the action and text, never device/IP/user-agent data. */
function toRecentForOwner(event) {
  const { ip, ipHash, deviceId, userAgent, sessionId, ...safe } = event;
  return safe;
}

function mergeRecent(fresh, legacy, limit = 60) {
  return [...fresh, ...(Array.isArray(legacy) ? legacy : [])]
    .sort((a, b) => String(b.ts).localeCompare(String(a.ts)))
    .slice(0, limit);
}

function mergeFeedback(fresh, legacy, limit = 100) {
  const seen = new Set(fresh.map((item) => item.id).filter(Boolean));
  const merged = [...fresh];
  for (const item of Array.isArray(legacy) ? legacy : []) {
    if (item?.id && seen.has(item.id)) continue;
    merged.push(item);
  }
  return merged.sort((a, b) => String(b.ts).localeCompare(String(a.ts))).slice(0, limit);
}

function parseDateBoundary(value, endOfDay = false) {
  if (typeof value !== "string" || !value.trim()) return null;
  const raw = value.trim();
  // A bare `YYYY-MM-DD` should cover the whole local day.
  const iso = /^\d{4}-\d{2}-\d{2}$/.test(raw)
    ? `${raw}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}`
    : raw;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : null;
}

function filterEventsByDate(events, from, to) {
  const fromMs = parseDateBoundary(from);
  const toMs = parseDateBoundary(to, true);
  if (fromMs == null && toMs == null) return events;
  return events.filter((event) => {
    if (fromMs != null && event.ts < fromMs) return false;
    if (toMs != null && event.ts > toMs) return false;
    return true;
  });
}

function signToken(payload) {
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = createHmac("sha256", AUTH_SECRET).update(body).digest("base64url");
  return `${body}.${sig}`;
}

function verifyToken(token) {
  if (!token || typeof token !== "string" || !token.includes(".")) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = createHmac("sha256", AUTH_SECRET).update(body).digest("base64url");
  try {
    if (!timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (!payload?.exp || payload.exp < Date.now()) return null;
    return payload;
  } catch {
    return null;
  }
}

/** Roles: super admin (env password), hired admin, owner.
 *  Legacy tokens with role "admin" and no `staff` flag stay super admins. */
function adminPayload(req) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const payload = verifyToken(token);
  if (!payload) return null;
  if (payload.role === "super_admin") return payload;
  if (payload.role === "admin") return payload;
  return null;
}

function isStaffAdmin(payload) {
  return Boolean(payload && payload.role === "admin" && payload.staff === true);
}

function isSuperAdmin(payload) {
  return Boolean(payload && (payload.role === "super_admin" || (payload.role === "admin" && !payload.staff)));
}

function requireAdmin(req, res, next) {
  const payload = adminPayload(req);
  if (!payload) {
    res.status(401).json({ error: "Unauthorized." });
    return;
  }
  req.adminPayload = payload;
  runAsActor(adminActor(payload), next);
}

/** Name used in the activity log for whoever holds this admin session. */
function adminActor(payload) {
  return isSuperAdmin(payload)
    ? { role: "super_admin", id: payload.email || "super_admin" }
    : { role: "admin", id: payload.email || payload.sub || "admin" };
}

function requireSuperAdmin(req, res, next) {
  const payload = adminPayload(req);
  if (!isSuperAdmin(payload)) {
    res.status(403).json({ error: "Super admin approval required." });
    return;
  }
  req.adminPayload = payload;
  runAsActor(adminActor(payload), next);
}

function clientIp(req) {
  const forwarded = req.headers["x-nf-client-connection-ip"] ?? req.headers["x-forwarded-for"];
  const raw =
    (typeof forwarded === "string" ? forwarded.split(",")[0] : "")?.trim() ||
    req.socket.remoteAddress ||
    "unknown";
  // The brief explicitly asks for the visitor IP on every action. It is only
  // returned to authenticated admin/owner dashboards.
  return raw.slice(0, 64);
}

function clientUserAgent(req) {
  const ua = req.headers["user-agent"];
  return typeof ua === "string" ? ua.slice(0, 300) : "";
}

function clientIpHash(req) {
  return createHash("sha256").update(`${clientIp(req)}:${AUTH_SECRET}`).digest("hex").slice(0, 20);
}

function ownerPayload(req) {
  const header = req.headers.authorization || "";
  if (!header.startsWith("Bearer ")) return null;
  const payload = verifyToken(header.slice(7));
  if (payload?.role === "owner") return payload;
  // A staff PIN session is a restricted owner-console session. Its scope is
  // enforced below; treating it as a normal owner token is only for the shared
  // read/write plumbing, never for account or admin operations.
  if (payload?.role === "client" && payload.sessionKind === "pin") return payload;
  return null;
}

function withPlanGrace(business, settings) {
  const sub = business.subscription;
  if (!sub?.plan) {
    return {
      ...business,
      subscription: { ...sub, graceDays: settings.graceDays, inGrace: false, graceDaysLeft: 0 },
    };
  }
  const daysLeft = typeof sub.daysLeft === "number" ? sub.daysLeft : null;
  const inGrace =
    daysLeft !== null && daysLeft < 0 && daysLeft >= -Math.max(0, settings.graceDays);
  return {
    ...business,
    subscription: {
      ...sub,
      graceDays: settings.graceDays,
      inGrace,
      graceDaysLeft: inGrace ? Math.max(0, settings.graceDays + daysLeft) : 0,
    },
  };
}

async function resolveOwnerBusiness(req) {
  const payload = ownerPayload(req);
  let doc = null;
  if (payload) {
    const requested = typeof req.query?.biz === "string" ? req.query.biz.trim() : "";
    const bizId = requested || payload.biz;
    doc = await getBusiness(bizId);
    if (!doc) return null;
    // A chain owner may switch stores, but only inside their own email.
    if (payload.email && doc.owner?.email !== payload.email) return null;
    if (!payload.email && bizId !== payload.biz) return null;
  } else {
    const token = typeof req.query?.token === "string" ? req.query.token : "";
    if (!token) return null;
    const id = await dbGetRetry(`owner/${token}`);
    doc = id ? await getBusiness(id) : null;
  }
  if (!doc) return null;
  return withPlanGrace(doc, await readPlatformSettings());
}

/** Scope helpers for short-lived staff PIN sessions. Owner tokens never carry
 *  `sessionKind: "pin"`, so these checks are a no-op for existing clients. */
function pinScopeOf(req) {
  const payload = ownerPayload(req);
  if (payload?.role !== "client" || payload.sessionKind !== "pin") return null;
  return Array.isArray(payload.scopeProducts) ? payload.scopeProducts : [];
}

const PIN_PRODUCT_PATHS = [
  [/^\/review-texts(?:\/|$)/, "review"],
  [/^\/review-categories(?:\/|$)/, "review"],
  [/^\/reviews(?:\/|$)/, "review"],
  [/^\/users(?:\/|$)/, "review"],
  [/^\/menu(?:\/|$)/, "menu"],
  [/^\/orders(?:\/|$)/, "menu"],
  [/^\/queue(?:\/|$)/, "queue"],
  [/^\/reward(?:\/|$)/, "rewards"],
];

const PIN_DENIED_PATHS = [
  "/change-password",
  "/forgot",
  "/reset",
  "/renew-request",
  "/switch",
  "/stores",
  "/profile",
];

function pinProductForPath(path) {
  const hit = PIN_PRODUCT_PATHS.find(([pattern]) => pattern.test(path));
  return hit ? hit[1] : null;
}

function pinEventAllowed(event, scope) {
  const type = String(event?.type || "");
  if (/^(queue_|booking_|token_)/.test(type)) return scope.includes("queue");
  if (type === "order" || type.startsWith("order_") || type === "menu_view") return scope.includes("menu");
  if (type === "reward_view") return scope.includes("rewards");
  if (type === "ease") return scope.includes("review") || scope.includes("menu");
  if (type === "scan" || type === "rate" || type === "select" || type === "push" || type === "private") {
    return scope.includes("review") || scope.includes("menu");
  }
  return true;
}

function pinActivityAllowed(type, scope) {
  const value = String(type || "");
  if (/^queue/.test(value)) return scope.includes("queue");
  if (/^(menu|order)/.test(value)) return scope.includes("menu");
  if (/^(review|rating|feedback|scan)/.test(value)) return scope.includes("review");
  if (/^reward/.test(value)) return scope.includes("rewards");
  return true;
}

/**
 * Gate every owner API call behind the same rules as owner login: disabled
 * businesses and expired plans get a clear 403 instead of a half-working
 * console. `/login` itself is exempt so the owner can read the message.
 */
app.use("/api/owner", async (req, res, next) => {
  const publicAuthPath =
    req.path === "/login" ||
    req.path === "/renew-request" ||
    req.path === "/forgot" ||
    req.path === "/reset";
  // Staff PIN sessions are re-validated against the stored code on every
  // request: revoking (or expiring/rotating) it cuts off existing sessions.
  const payload = ownerPayload(req);
  const isPinSession = payload?.role === "client" && payload.sessionKind === "pin";
  if (isPinSession) {
    const pinCheck = await checkPinSession(payload.pinId, payload.biz, payload.pinVersion);
    if (pinCheck.error) {
      res.status(pinCheck.status || 401).json({ error: pinCheck.error });
      return;
    }
  }
  if (publicAuthPath) {
    if (isPinSession) {
      res.status(403).json({ error: "This assistant code cannot manage account settings." });
      return;
    }
    next();
    return;
  }
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const settings = await readPlatformSettings();
  const blocked = ownerAccessError(business, settings.graceDays);
  if (blocked) {
    res.status(403).json({ error: blocked });
    return;
  }
  const pinScope = pinScopeOf(req);
  if (pinScope) {
    if (PIN_DENIED_PATHS.some((path) => req.path === path || req.path.startsWith(`${path}/`))) {
      res.status(403).json({ error: "This assistant code cannot manage account settings." });
      return;
    }
    const product = pinProductForPath(req.path);
    if (product && !pinScope.includes(product)) {
      const label = { review: "QR Review", menu: "Digital Menu", queue: "Waiting Queue", rewards: "Digital Reward" }[product];
      res.status(403).json({ error: `This assistant code does not include ${label}.` });
      return;
    }
    const scanProduct = normaliseEntitlementProduct(req.query.product);
    const scansAllowed = scanProduct
      ? pinScope.includes(scanProduct)
      : pinScope.some((id) => id === "review" || id === "menu");
    if (req.path === "/scans" && !scansAllowed) {
      res.status(403).json({ error: "This assistant code does not include scan insights." });
      return;
    }
    req.pinScope = pinScope;
  }
  if (isSingleProduct(business) && req.method !== "GET" && req.path.startsWith("/profile")) {
    res.status(403).json({ error: SINGLE_PRODUCT_LOCKED });
    return;
  }
  req.ownerBusiness = business;
  runAsActor(
    pinScope
      ? { role: "assistant", id: `assistant:${payload.pinId || ""}` }
      : { role: "owner", id: business.owner?.email || "owner" },
    next
  );
});

function safeEqual(a, b) {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  try {
    return timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Rate limiting                                                       */
/* ------------------------------------------------------------------ */

function makeRateLimit(maxRequests, windowMs = 60_000) {
  const hits = new Map();
  return function limiter(req, res, next) {
    const forwarded = req.headers["x-nf-client-connection-ip"] ?? req.headers["x-forwarded-for"];
    const ip =
      (typeof forwarded === "string" ? forwarded.split(",")[0] : "")?.trim() ||
      req.socket.remoteAddress ||
      "unknown";
    const now = Date.now();
    const entry = hits.get(ip) ?? { count: 0, reset: now + windowMs };
    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowMs;
    }
    entry.count += 1;
    hits.set(ip, entry);
    if (hits.size > 5000) hits.clear();
    if (entry.count > maxRequests) {
      res
        .set("Retry-After", String(Math.max(1, Math.ceil((entry.reset - now) / 1000))))
        .status(429)
        .json({ error: "Too many requests. Please try again in a minute." });
      return;
    }
    next();
  };
}

/** Login and lead form: tight. Smoke runs share one IP, so it can raise the cap. */
const AUTH_RATE_LIMIT = Math.min(
  1000,
  Math.max(1, Number(process.env.AUTH_RATE_LIMIT) || 30)
);
const rateLimit = makeRateLimit(AUTH_RATE_LIMIT);

/** PIN attempts are capped per IP *and* code id, so one tablet cannot burn the
 *  shared IP allowance for every other code at the same venue. */
function makeKeyedRateLimit(maxRequests, keyOf, windowMs = 60_000) {
  const hits = new Map();
  return function limiter(req, res, next) {
    const key = keyOf(req);
    const now = Date.now();
    const entry = hits.get(key) ?? { count: 0, reset: now + windowMs };
    if (now > entry.reset) {
      entry.count = 0;
      entry.reset = now + windowMs;
    }
    entry.count += 1;
    hits.set(key, entry);
    if (hits.size > 5000) hits.clear();
    if (entry.count > maxRequests) {
      res
        .set("Retry-After", String(Math.max(1, Math.ceil((entry.reset - now) / 1000))))
        .status(429)
        .json({ error: "Too many attempts for this assistant code. Try again in a minute." });
      return;
    }
    next();
  };
}
const PIN_RATE_LIMIT = Math.max(1, Number(process.env.PIN_RATE_LIMIT) || 20);
const pinRateLimit = makeKeyedRateLimit(PIN_RATE_LIMIT, (req) =>
  `${clientIp(req)}:${String(req.body?.id || "").slice(0, 40)}`
);

/**
 * Analytics writes: generous. A whole cafe can share one public IP (venue wifi),
 * so a 30/min cap would silently drop real scans during a rush. Each event is a
 * tiny append, so a few hundred per minute per IP is cheap.
 */
const eventLimit = makeRateLimit(300);

/** OTP sends cost money and can be abused, so keep them tight per IP. */
const otpLimit = makeRateLimit(60);

/* ------------------------------------------------------------------ */
/* Health                                                              */
/* ------------------------------------------------------------------ */

let leadCount = 0;
const startedAt = Date.now();

/* Public: one boolean only. The detailed version used to expose lead counts,
 * storage location, admin/AI flags and notification channels, which is free
 * reconnaissance for an attacker. Details now live behind admin auth. */
app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "silveri-connect-api" });
});

app.get("/api/admin/health", requireAdmin, async (_req, res) => {
  let leads = leadCount;
  let storage = "file";
  if (typeof app.locals.countLeads === "function") {
    try {
      leads = await app.locals.countLeads();
      storage = "blobs";
    } catch {
      storage = "file";
    }
  }
  res.json({
    ok: true,
    service: "silveri-connect-api",
    schemaVersion: 3,
    brandsAndStores: true,
    shortLinks: "/x/<code>",
    leads,
    storage,
    store: { driver: storageDriver(), location: storageLocation() },
    adminConfigured: Boolean(process.env.ADMIN_PASSWORD),
    aiConfigured: Boolean(process.env.GROQ_API_KEY),
    model: process.env.GROQ_MODEL || "qwen/qwen3.8-27b",
    queueOtp: queueOtpMode(),
    queueNotifications: queueChannels(),
    uptime: Math.round((Date.now() - startedAt) / 1000),
  });
});


/* ------------------------------------------------------------------ */
/* Admin auth                                                          */
/* ------------------------------------------------------------------ */

app.post("/api/admin/login", rateLimit, (req, res) => {
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!password || !safeEqual(password, ADMIN_PASSWORD)) {
    res.status(401).json({ error: "Wrong password." });
    return;
  }
  const token = signToken({ role: "super_admin", exp: Date.now() + TOKEN_TTL_MS });
  res.json({ token, role: "super_admin" });
});

/* ------------------------------------------------------------------ */
/* Admin roles + super-admin approval queue                            */
/* ------------------------------------------------------------------ */

function redactSecrets(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(redactSecrets);
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    // Passwords stay only until replay; tokens/secrets are never queued.
    if (/passhash|secret|token/i.test(key)) continue;
    out[key] = redactSecrets(item);
  }
  return out;
}

function maskPasswords(value) {
  if (!value || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(maskPasswords);
  const out = {};
  for (const [key, item] of Object.entries(value)) {
    out[key] = /password/i.test(key) ? "[applied]" : maskPasswords(item);
  }
  return out;
}

async function scrubApprovalBody(id) {
  const approval = await getApprovalRequest(id);
  if (!approval) return;
  await dbSet(`admin-approval/${id}`, { ...approval, body: maskPasswords(approval.body) });
}

/**
 * Replay a queued action through the real Express router with the approving
 * super admin's token. No network hop is involved, so this works locally and
 * inside a Netlify function.
 */
function dispatchInternal(approval, authHeader) {
  const url = String(approval.path || "/");
  const req = {
    method: String(approval.method || "POST").toUpperCase(),
    url,
    originalUrl: url,
    path: url.split("?")[0],
    headers: {
      authorization: authHeader,
      "content-type": "application/json",
      host: "localhost",
    },
    body: approval.body || {},
    _body: true,
    readable: false,
    complete: true,
    params: {},
    ip: "approval",
    ips: ["approval"],
    protocol: "https",
    secure: true,
    socket: { remoteAddress: "127.0.0.1" },
    connection: { remoteAddress: "127.0.0.1" },
    get(name) {
      return this.headers[String(name).toLowerCase()] || "";
    },
  };
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (err, result) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (err) reject(err);
      else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error("Approved action timed out.")), 20000);
    const res = {
      statusCode: 200,
      headersSent: false,
      headers: {},
      locals: app.locals,
      setHeader(key, value) {
        this.headers[String(key).toLowerCase()] = value;
        return this;
      },
      getHeader(key) {
        return this.headers[String(key).toLowerCase()];
      },
      removeHeader(key) {
        delete this.headers[String(key).toLowerCase()];
      },
      status(code) {
        this.statusCode = Number(code) || 200;
        return this;
      },
      type() {
        return this;
      },
      set() {
        return this;
      },
      json(payload) {
        this.setHeader("content-type", "application/json");
        this.send(JSON.stringify(payload));
        return this;
      },
      send(payload) {
        this.body = payload;
        this.end(payload);
        return this;
      },
      redirect(urlTo) {
        this.statusCode = 302;
        this.setHeader("location", urlTo);
        this.end();
      },
      end(payload) {
        this.headersSent = true;
        let parsed = this.body ?? payload;
        if (typeof parsed === "string") {
          try {
            parsed = JSON.parse(parsed);
          } catch {
            /* plain text response */
          }
        }
        finish(null, { status: this.statusCode, body: parsed });
      },
    };
    try {
      app(req, res, (err) => finish(err || new Error("Approved action was not handled.")));
    } catch (err) {
      finish(err);
    }
  });
}

/** Hired admins keep the same screens, but every write goes through approval. */
app.use("/api/admin", (req, res, next) => {
  const payload = adminPayload(req);
  if (!isStaffAdmin(payload)) {
    next();
    return;
  }
  const path = req.path.startsWith("/") ? req.path : `/${req.path}`;
  const isRead = req.method === "GET" || req.method === "HEAD" || req.method === "OPTIONS";
  const exempt =
    path === "/login" ||
    path === "/session" ||
    path.startsWith("/approvals") ||
    // Clearing a red "new" badge is a local read-state, not a business write.
    path.endsWith("/mark-seen") ||
    (path === "/team" && isRead);
  if (isRead || exempt) {
    next();
    return;
  }
  void (async () => {
    try {
      const fullPath = `/api/admin${path}`;
      const summary = await describeApproval(
        { method: req.method, path: req.originalUrl || fullPath, body: redactSecrets(req.body || {}) },
        await readPlatformSettings()
      );
      const approval = await createApprovalRequest({
        summary,
        method: req.method,
        path: req.originalUrl || `${path}${req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : ""}`,
        body: redactSecrets(req.body || {}),
        requestedBy: {
          id: payload.sub || "",
          email: payload.email || "",
          name: payload.name || payload.email || "Admin",
        },
      });
      await logActivity({
        type: "admin_action_pending",
        actorId: payload.sub || "admin",
        actorRole: "admin",
        message: `Approval requested: ${[summary.title, summary.business].filter(Boolean).join(" · ")}`,
        meta: { approvalId: approval.id },
      });
      res.status(202).json({
        approvalRequired: true,
        approvalId: approval.id,
        message: "Sent to the super admin for approval.",
      });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : "Could not queue approval." });
    }
  })();
});

app.get("/api/admin/session", requireAdmin, (req, res) => {
  const payload = req.adminPayload;
  res.json({
    role: isStaffAdmin(payload) ? "admin" : "super_admin",
    email: payload?.email || "",
    name: payload?.name || "",
    pendingApprovals: isStaffAdmin(payload) ? true : false,
  });
});

app.get("/api/admin/team", requireSuperAdmin, async (_req, res) => {
  res.json({ admins: await listAdminAccounts() });
});

app.post("/api/admin/team", requireSuperAdmin, async (req, res) => {
  try {
    const admin = await createAdminAccount({
      email: req.body?.email,
      password: req.body?.password,
      name: req.body?.name,
      createdBy: "super_admin",
    });
    await logActivity({ type: "admin_hired", actorRole: "super_admin", message: `Admin hired: ${admin.email}` });
    res.json({ admin });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not create admin." });
  }
});

app.patch("/api/admin/team/:id", requireSuperAdmin, async (req, res) => {
  const admin = await updateAdminAccount(req.params.id, { status: req.body?.status });
  if (!admin) {
    res.status(404).json({ error: "Admin not found." });
    return;
  }
  res.json({ admin });
});

app.delete("/api/admin/team/:id", requireSuperAdmin, async (req, res) => {
  const removed = await deleteAdminAccount(req.params.id);
  if (!removed) {
    res.status(404).json({ error: "Admin not found." });
    return;
  }
  res.json({ ok: true });
});

app.get("/api/admin/approvals", requireAdmin, async (req, res) => {
  const all = await listApprovalRequests();
  const payload = req.adminPayload;
  const approvals = isStaffAdmin(payload)
    ? all.filter((item) => item.requestedBy?.id === payload.sub)
    : all;
  // Requests saved before readable summaries existed still get a clear title.
  res.json({
    approvals: await Promise.all(
      approvals.map(async (item) =>
        item.summary ? item : { ...item, summary: { ...(await describeApproval(item)), changes: [] } }
      )
    ),
  });
});

app.post("/api/admin/approvals/:id/approve", requireSuperAdmin, async (req, res) => {
  const approval = await getApprovalRequest(req.params.id);
  if (!approval || approval.status !== "pending") {
    res.status(404).json({ error: "Approval request not found or already resolved." });
    return;
  }
  try {
    // The log keeps the admin who asked for the change, marked as approved.
    const result = await runAsActor(
      {
        role: "admin",
        id: approval.requestedBy?.email || approval.requestedBy?.id || "admin",
        approved: true,
      },
      () => dispatchInternal(approval, req.headers.authorization || "")
    );
    const status = result.status >= 400 ? "failed" : "approved";
    await resolveApprovalRequest(approval.id, status, "super_admin");
    await scrubApprovalBody(approval.id);
    await logActivity({
      type: status === "approved" ? "admin_action_approved" : "admin_action_failed",
      actorRole: "super_admin",
      message: `${status === "approved" ? "Approved" : "Could not apply"}: ${
        [approval.summary?.title, approval.summary?.business].filter(Boolean).join(" · ") || "admin change"
      }`,
      meta: { approvalId: approval.id, status: result.status },
    });
    if (result.status >= 400) {
      res.status(502).json({ error: "Action approved but could not be replayed.", result });
      return;
    }
    res.json({ ok: true, result });
  } catch (err) {
    await resolveApprovalRequest(approval.id, "failed", "super_admin");
    await scrubApprovalBody(approval.id);
    res.status(500).json({ error: err instanceof Error ? err.message : "Could not apply approved action." });
  }
});

app.post("/api/admin/approvals/:id/reject", requireSuperAdmin, async (req, res) => {
  const approval = await resolveApprovalRequest(req.params.id, "rejected", "super_admin");
  if (!approval) {
    res.status(404).json({ error: "Approval request not found or already resolved." });
    return;
  }
  await scrubApprovalBody(approval.id);
  res.json({ approval });
});

/* ------------------------------------------------------------------ */
/* Admin: overview                                                     */
/* ------------------------------------------------------------------ */

function eventScopeFromQuery(req) {
  return {
    restaurantId: providedRestaurantId(req.query.restaurantId) || "",
    from: typeof req.query.from === "string" ? req.query.from : "",
    to: typeof req.query.to === "string" ? req.query.to : "",
  };
}

async function scopedEvents(scope) {
  const prefix = scope.restaurantId ? restEventPrefix(scope.restaurantId) : undefined;
  return filterEventsByDate(await readEvents(prefix), scope.from, scope.to);
}

app.get("/api/admin/activity", requireAdmin, async (req, res) => {
  const oneOf = (value, allowed) => (allowed.includes(String(value || "")) ? String(value) : "");
  const validDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "");
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize || req.query.limit) || 60));
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const { rows, total } = await queryActivity({
    module: oneOf(req.query.module, ACTIVITY_MODULES),
    role: oneOf(req.query.role, ACTIVITY_ROLES),
    businessIds: String(req.query.businessIds || "").split(",").map((id) => id.trim()).filter(Boolean).slice(0, 100),
    from: validDay(req.query.from),
    to: validDay(req.query.to),
    page,
    pageSize,
  });
  const ids = [...new Set(rows.map((row) => row.businessId).filter(Boolean))];
  const names = new Map(
    await Promise.all(ids.map(async (id) => [id, (await getBusiness(id))?.name || ""]))
  );
  res.json({
    activity: rows.map((row) => ({ ...row, businessName: names.get(row.businessId) || "" })),
    total,
    page,
    pageSize,
  });
});

/* Aggregated counters for one StatCard-driven dashboard. Every number comes
 * from a prefix-scoped read; the browser never counts rows itself. */
app.get("/api/admin/summary", requireAdmin, async (req, res) => {
  const scope = eventScopeFromQuery(req);
  const businesses = scope.restaurantId
    ? [await getBusiness(scope.restaurantId)].filter(Boolean)
    : await listBusinesses();
  const events = summarize(await scopedEvents(scope));
  const scans = await scanStats(scope);
  const leads = await listLeads();
  const signups = await listSignups();
  const activity = await listActivity(200);
  const today = todayISO();
  const soon = businesses.filter((business) => {
    const end = String(business.subscription?.endDate || "").slice(0, 10);
    if (!end || end < today) return false;
    const days = Math.ceil((Date.parse(`${end}T23:59:59Z`) - Date.now()) / 86400000);
    return days <= 20;
  });
  const expired = businesses.filter(
    (business) => business.status === "expired" || business.subscription?.status === "expired"
  );

  res.json({
    businesses: businesses.length,
    statuses: {
      active: businesses.filter((b) => b.status === "active").length,
      disabled: businesses.filter((b) => b.status === "disabled").length,
      pending: businesses.filter((b) => b.status === "pending").length,
      rejected: businesses.filter((b) => b.status === "rejected").length,
      expired: expired.length,
    },
    modules: {
      review: businesses.filter((b) => b.modules?.review).length,
      menu: businesses.filter((b) => b.modules?.menu).length,
      queue: businesses.filter((b) => b.modules?.queue).length,
    },
    qrCodes: businesses.reduce((sum, b) => sum + (Array.isArray(b.qrs) ? b.qrs.length : 0), 0),
    scans,
    ratings: events.totals.byRating,
    events: events.totals,
    leads: leads.length,
    newLeads: leads.filter((lead) => lead.status === "new").length,
    pendingSignups: signups.filter((signup) => signup.status === "pending").length,
    expiringSoon: soon.map((business) => ({
      id: business.id,
      name: business.name,
      endDate: business.subscription?.endDate || "",
      daysLeft: business.subscription?.daysLeft ?? null,
    })),
    activityCount: activity.length,
  });
});

app.get("/api/admin/scans", requireAdmin, async (req, res) => {
  const scope = eventScopeFromQuery(req);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const businessId = scope.restaurantId || "";
  const rows = await readScans({ ...scope, businessId, limit });
  res.json({
    stats: await scanStats({ ...scope, businessId }),
    scans: rows.map(({ userAgent, sessionId, deviceId, ...safe }) => ({
      ...safe,
      // Owner-safe default; admin keeps the raw fields below.
      adminOnly: { userAgent, sessionId, deviceId },
    })),
  });
});

app.get("/api/owner/scans", async (req, res) => {
  const business = req.ownerBusiness;
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const from = typeof req.query.from === "string" ? req.query.from.slice(0, 10) : "";
  const to = typeof req.query.to === "string" ? req.query.to.slice(0, 10) : "";
  const product = normaliseEntitlementProduct(req.query.product);
  const rows = (await readScans({ businessId: business.id, from, to, limit: product ? 500 : limit }))
    .filter((scan) => !product || (scan.product || "review") === product)
    .slice(0, limit);
  res.json({
    stats: await scanStats({ businessId: business.id, from, to }),
    // No device/browser/session fields leave this endpoint.
    scans: rows.map(({ userAgent, sessionId, deviceId, ...safe }) => safe),
  });
});

/* Owner history: scans come from /owner/scans; these are the queue/menu events
 * written by this API. Only the resolved business is readable, even for a chain
 * owner with several stores under the same email. */
app.get("/api/owner/activity", async (req, res) => {
  const validDay = (value) =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
  const from = validDay(req.query.from);
  const to = validDay(req.query.to);
  const limit = Math.min(300, Math.max(1, Number(req.query.limit) || 200));
  const rows = await listBusinessActivity(req.ownerBusiness.id, {
    from,
    to,
    limit,
    module: ACTIVITY_MODULES.includes(req.query.module) ? req.query.module : "",
    // History shows what the business itself did; product logs show everyone.
    role: req.query.side === "client" ? ["owner", "assistant"] : "",
  });
  res.json({
    activity: req.pinScope
      ? rows.filter((row) => pinActivityAllowed(row.type, req.pinScope))
      : rows,
  });
});

/* Categories are global per business type, not per owner. The owner console
 * gets a read-only view of the list their public review page actually uses. */
app.get("/api/owner/review-categories", async (req, res) => {
  const type = categoryType(req.ownerBusiness.type);
  res.json({
    type,
    types: CATEGORY_TYPES,
    all: ALL_CATEGORY,
    categories: await listCategories(type),
  });
});

app.get("/api/admin/overview", requireAdmin, async (req, res) => {
  const scope = eventScopeFromQuery(req);
  const businesses = scope.restaurantId
    ? [await getBusiness(scope.restaurantId)].filter(Boolean)
    : await listBusinesses();
  const summary = summarize(await scopedEvents(scope));
  const totals = blankStats();
  let qrCount = 0;
  let feedbackCount = 0;
  const perRestaurant = [];

  for (const business of businesses) {
    qrCount += Array.isArray(business.qrs) ? business.qrs.length : 0;
    const stats = withAnalytics(business, summary).stats;
    addStats(totals, stats);
    perRestaurant.push({
      id: business.id,
      name: business.name,
      slug: business.slug,
      type: business.type,
      modules: business.modules,
      stats,
    });

    const fresh = await readFeedback(business.id, 100);
    feedbackCount += fresh.length + (Array.isArray(business.feedback) ? business.feedback.length : 0);
  }

  res.json({
    restaurants: businesses.length,
    qrCodes: qrCount,
    feedback: feedbackCount,
    totals,
    perRestaurant,
  });
});

/* ------------------------------------------------------------------ */
/* Admin: businesses                                                   */
/* ------------------------------------------------------------------ */

const createRestaurantSchema = z.object({
  name: z.string().trim().min(2, "Business name is too short.").max(120),
  address: z.string().trim().max(200).optional().default(""),
  googleUrl: z.string().trim().max(600).optional().default(""),
  type: z.enum(["restaurant", "salon", "shop"]).optional().default("restaurant"),
  ownerName: z.string().trim().max(120).optional().default(""),
  category: z.string().trim().max(40).optional().default(""),
  brandName: z.string().trim().max(120).optional().default(""),
  storeCode: z.string().trim().max(48).optional().default(""),
  storeNumber: z.string().trim().max(24).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  area: z.string().trim().max(100).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  whatsapp: z.string().trim().max(20).optional().default(""),
  hours: z.string().trim().max(120).optional().default(""),
  cuisine: z.string().trim().max(120).optional().default(""),
  logo: z.string().trim().max(500).optional().default(""),
  avgServiceMin: z.number().int().min(0).max(120).optional().default(0),
  // Sample score for a demo store. Labelled as demo in every public surface and
  // dropped the moment a real rating exists.
  demoRating: z
    .object({
      avg: z.number().min(1).max(5),
      count: z.number().int().min(1).max(999),
    })
    .nullable()
    .optional(),
  geo: z
    .object({
      lat: z.number().min(-90).max(90).nullable().optional(),
      lng: z.number().min(-180).max(180).nullable().optional(),
    })
    .optional(),
  modules: z
    .object({
      review: z.boolean().optional(),
      menu: z.boolean().optional(),
      queue: z.boolean().optional(),
      rewards: z.boolean().optional(),
    })
    .optional(),
  services: z.array(z.string().trim().max(40)).max(12).optional(),
  ownerEmail: z.string().trim().max(160).optional().default(""),
  ownerPassword: z.string().max(120).optional().default(""),
  plan: z.string().trim().max(24).optional(),
  duration: z.enum(["monthly", "quarterly", "halfYearly", "yearly"]).optional(),
  amount: z.number().min(0).max(10000000).optional(),
  startDate: z.string().trim().max(10).optional().default(""),
  endDate: z.string().trim().max(10).optional().default(""),
  status: z
    .enum(["pending", "approved", "rejected", "active", "disabled", "expired"])
    .optional()
    .default("active"),
});

const LEGACY_PLAN_MONTHS = { "1m": 1, "2m": 2, "3m": 3, "12m": 12 };

/**
 * Months for a plan id. The admin catalogue is the source of truth; the legacy
 * map keeps plans created before the catalogue editable working even if the
 * catalogue document has not been seeded yet.
 */
/** The duration being sold: the one asked for, else the plan's own length. */
function soldAs(plan, duration) {
  if (!plan) return null;
  return planDuration(
    plan,
    duration || Object.keys(PLAN_DURATIONS).find((key) => PLAN_DURATIONS[key] === plan.months)
  );
}

async function planMonthsFor(plan) {
  if (!plan) return 0;
  const item = await findPlan(plan);
  if (item) return item.months;
  return LEGACY_PLAN_MONTHS[plan] || 0;
}

/** Add whole months to a YYYY-MM-DD date, clamped to the month end. */
function addPlanMonths(startISO, months = 0) {
  const base = startISO ? new Date(`${startISO}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime()) || months <= 0) return "";
  const day = base.getUTCDate();
  const end = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + months, 1));
  const lastDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
  end.setUTCDate(Math.min(day, lastDay));
  return end.toISOString().slice(0, 10);
}

function todayISO() {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Payments are append-only keys (`payment/<businessId>/<id>`) so Netlify Blobs'
 * eventual consistency can never lose or overwrite an old receipt.
 */
async function recordPayment(businessId, { plan, amount, startDate, endDate, note }) {
  const entry = {
    id: `pay_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`,
    businessId,
    plan: /^[a-z0-9][a-z0-9_-]{0,23}$/.test(String(plan || "")) ? plan : "",
    amount: Number.isFinite(Number(amount)) && Number(amount) >= 0 ? Math.round(Number(amount)) : 0,
    startDate: startDate || "",
    endDate: endDate || "",
    note: typeof note === "string" ? note.trim().slice(0, 200) : "",
    paidAt: new Date().toISOString(),
  };
  await dbSet(`payment/${businessId}/${entry.id}`, entry);
  return entry;
}

async function listPayments(businessId) {
  const keys = await dbList(`payment/${businessId}/`);
  const out = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (row) out.push(row);
  }
  out.sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));
  return out;
}

/**
 * Why an owner may not use the console right now, or "" when they may.
 * Disabled stores block immediately; expired plans keep working during the
 * admin-configured grace window so a renewal can be arranged without a lockout.
 */
function ownerAccessError(business, graceDays = 0) {
  if (!business) return "Missing or invalid access token.";
  if (business.status === "disabled") {
    return "This business has been disabled. Please contact Silveri Connect.";
  }
  if (business.status === "pending") {
    return "Your account is waiting for admin approval.";
  }
  if (business.status === "rejected") {
    return "This account was not approved. Please contact Silveri Connect.";
  }
  if (business.status === "expired") {
    return "Your plan has expired, please renew.";
  }
  if (business.subscription?.status === "expired") {
    const daysLeft =
      typeof business.subscription.daysLeft === "number" ? business.subscription.daysLeft : null;
    if (daysLeft !== null && daysLeft >= -Math.max(0, graceDays)) return "";
    return "Your plan has expired, please renew.";
  }
  return "";
}


const SHORT_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";

function makeShortCode(length = 6) {
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += SHORT_ALPHABET[randomInt(0, SHORT_ALPHABET.length)];
  }
  return out;
}

async function uniqueShortCode() {
  for (let attempt = 0; attempt < 12; attempt += 1) {
    const code = makeShortCode();
    // eslint-disable-next-line no-await-in-loop
    if (!(await dbGet(`x/${code}`))) return code;
  }
  return makeShortCode(8);
}

/**
 * One printable code per QR. `/x/CODE` resolves to the right page, so a table
 * card never needs a new print when the store changes its slug.
 *
 * The path itself uses the stable store code (`/r`, `/m`, `/q`), not the slug,
 * so a brand with a Pune and a Mumbai outlet always names the right one — even
 * after a rename.
 */
function storePageLink(business, purpose, qrId = "") {
  const page = purpose === "menu" ? "menu" : purpose === "queue" ? "queue" : "review";
  const prefix = page === "menu" ? "m" : page === "queue" ? "q" : "r";
  const code = business.storeCode || business.slug;
  const url = new URL(`https://silveri-connect.netlify.app/${prefix}/${encodeURIComponent(code)}`);
  if (page === "review") url.searchParams.set("b", business.id);
  if (qrId) url.searchParams.set("q", qrId);
  const path = `${url.pathname}${url.search}`;
  return path;
}

app.get("/api/admin/restaurants", requireAdmin, async (req, res) => {
  const scope = eventScopeFromQuery(req);
  const businesses = await listBusinesses();
  const summary = summarize(await scopedEvents(scope));
  const restaurants = businesses.map((business) => withAnalytics(business, summary));
  restaurants.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ restaurants });
});

app.post("/api/admin/restaurants", requireAdmin, async (req, res) => {
  const body = req.body && typeof req.body === "object" ? { ...req.body } : {};
  if (typeof body.googleUrl === "string" && body.googleUrl.trim() && !/^https?:\/\//i.test(body.googleUrl.trim())) {
    body.googleUrl = `https://${body.googleUrl.trim()}`;
  }
  const parsed = createRestaurantSchema.safeParse(body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check the details.",
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { name, address, googleUrl, type, ownerEmail, ownerPassword } = parsed.data;
  const brandName = parsed.data.brandName || name;
  const modules = {
    review: parsed.data.modules?.review ?? Boolean(googleUrl),
    menu: parsed.data.modules?.menu ?? type === "restaurant",
    queue: parsed.data.modules?.queue ?? type === "salon",
    rewards: parsed.data.modules?.rewards ?? false,
  };

  if (modules.review && googleUrl.length < 6) {
    res.status(400).json({ error: "A review link is required when the review product is on." });
    return;
  }
  if (ownerEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    res.status(400).json({ error: "Please enter a valid owner email." });
    return;
  }
  if (ownerEmail && ownerPassword.length < 6) {
    res.status(400).json({ error: "Owner password must be at least 6 characters." });
    return;
  }
  // A chain keeps one login. If the email already exists, the same password
  // attaches another store to it instead of creating a second account.
  const existingOwner = ownerEmail ? await getBusinessByOwnerEmail(ownerEmail) : null;
  if (existingOwner && !verifyPassword(ownerPassword, existingOwner.owner?.passHash)) {
    res.status(409).json({
      error: "That owner email already exists. Use its existing password to add a store.",
    });
    return;
  }

  const { fallbackPool } = await import("./reviews.js");
  const slug = await uniqueSlug(name);
  const requestedCode = parsed.data.storeCode ? slugify(parsed.data.storeCode) : "";
  const storeCode = requestedCode || slug;
  if (storeCode !== slug && (await dbGet(`storecode/${storeCode}`))) {
    res.status(409).json({ error: "That store code is already used by another store." });
    return;
  }
  const requestedPlan = parsed.data.plan ? String(parsed.data.plan).trim() : "";
  const cataloguePlan = requestedPlan ? await findPlan(requestedPlan) : null;
  if (requestedPlan && !cataloguePlan) {
    res.status(400).json({ error: "Choose a plan from the catalogue." });
    return;
  }
  const plan = cataloguePlan ? cataloguePlan.id : "";
  const offer = soldAs(cataloguePlan, parsed.data.duration);
  if (parsed.data.duration && !offer) {
    res.status(400).json({ error: "This plan is not offered for that duration." });
    return;
  }
  const planStart = parsed.data.startDate || (plan ? todayISO() : "");
  const planEnd =
    parsed.data.endDate ||
    (plan ? addPlanMonths(planStart || todayISO(), offer?.months || cataloguePlan.months) : "");
  const brand = await ensureBrand(slugify(brandName), brandName);
  const id = `rest_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const ownerToken = randomBytes(18).toString("base64url");
  const now = new Date().toISOString();
  const texts = fallbackPool(name, type);

  const business = normalizeBusiness({
    id,
    slug,
    name,
    address,
    type,
    createdAt: now,
    brandId: brand?.id || slugify(brandName),
    brandName: brand?.name || brandName,
    storeCode,
    storeNumber: parsed.data.storeNumber,
    city: parsed.data.city,
    area: parsed.data.area,
    phone: parsed.data.phone,
    whatsapp: parsed.data.whatsapp || parsed.data.phone,
    hours: parsed.data.hours,
    cuisine: parsed.data.cuisine,
    avgServiceMin: parsed.data.avgServiceMin,
    ownerName: parsed.data.ownerName,
    category: parsed.data.category || type,
    services: parsed.data.services ?? [],
    status: parsed.data.status || "active",
    features: cataloguePlan?.features || ["review", "menu", "queue", "rewards"].filter((key) => modules[key]),
    subscription: {
      plan,
      planLabel: cataloguePlan?.label || "",
      amount: parsed.data.amount ?? offer?.price ?? cataloguePlan?.price ?? 0,
      startDate: planStart,
      endDate: planEnd,
      ...(cataloguePlan ? { tier: cataloguePlan.tier } : {}),
      ...(offer ? { duration: offer.duration, listPrice: offer.price } : {}),
    },
    demoRating: parsed.data.demoRating ?? null,
    geo: {
      lat: parsed.data.geo?.lat ?? null,
      lng: parsed.data.geo?.lng ?? null,
    },
    modules,
    owner: {
      token: ownerToken,
      email: ownerEmail.toLowerCase(),
      passHash: existingOwner ? existingOwner.owner.passHash : ownerEmail ? hashPassword(ownerPassword) : "",
    },
    googleUrl,
    review: {
      googleUrl,
      texts,
      poolSource: "template",
      textsUpdatedAt: now,
    },
    menu: { sections: [] },
    queue: { open: true, counter: 0, day: null },
    qrs: [
      {
        id: `qr_${randomBytes(4).toString("hex")}`,
        label: modules.menu && !modules.review ? "Menu login page" : "Login page",
        purpose: modules.review ? "review" : "menu",
        createdAt: now,
      },
    ],
  });

  await saveBusiness(business);
  await dbSet(`slug/${slug}`, id);
  await dbSet(`storecode/${storeCode}`, id);
  await dbSet(`owner/${ownerToken}`, id);
  if (business.owner.email) {
    if (!existingOwner) await dbSet(`owneremail/${business.owner.email}`, id);
    await addOwnerStore(business.owner.email, id);
  }
  if (plan) {
    await recordPayment(id, {
      plan,
      amount: parsed.data.amount ?? offer?.price ?? cataloguePlan?.price ?? 0,
      startDate: planStart,
      endDate: planEnd,
      note: "Plan started",
    });
  }
  await logActivity({
    type: "business_added",
    businessId: id,
    actorId: "admin",
    actorRole: "admin",
    message: `Business added: ${name}`,
    meta: { plan: business.subscription?.plan || "", status: business.status },
  });

  res.status(201).json({
    restaurant: {
      ...business,
      stats: blankStats(),
      qrs: business.qrs.map((qr) => ({ ...qr, stats: blankStats() })),
      recent: [],
      feedback: [],
    },
  });
});

/**
 * Create a minimal business record from an approved signup. The admin can fill
 * in the rest (Google link, modules, plan) from All Business afterwards. This
 * reuses the same storage layout as the manual create route so nothing else has
 * to special-case signup-created stores.
 */
async function createBusinessFromSignup(entry, passHash) {
  const name = entry.businessName || entry.ownerName || "New business";
  const type = entry.type || "restaurant";
  const slug = await uniqueSlug(name);
  const storeCode = slug;
  const brand = await ensureBrand(slugify(name), name);
  const id = `rest_${Date.now().toString(36)}${randomBytes(3).toString("hex")}`;
  const ownerToken = randomBytes(18).toString("base64url");
  const now = new Date().toISOString();
  const selection = signupSelection(entry);
  const modules = {
    review: !!selection.review,
    menu: !!selection.menu,
    queue: !!selection.queue,
    rewards: !!selection.rewards,
  };
  const features = ["review", "menu", "queue", "rewards"].filter((k) => selection[k]);
  const plan = selection.plan || "starter";
  // The price shown at sign-up is what the client pays; the period starts on approval.
  const purchase = entry.purchase;
  const subscription = purchase
    ? {
        plan,
        planLabel: selection.label,
        amount: purchase.price,
        startDate: todayISO(),
        endDate: addPlanMonths(todayISO(), PLAN_DURATIONS[purchase.duration]),
        tier: purchase.tier,
        duration: purchase.duration,
        listPrice: purchase.price,
      }
    : { plan, planLabel: selection.label, amount: 0, startDate: "", endDate: "" };

  const business = normalizeBusiness({
    id,
    slug,
    name,
    address: "",
    type,
    createdAt: now,
    brandId: brand?.id || slugify(name),
    brandName: brand?.name || name,
    storeCode,
    storeNumber: "",
    city: entry.city || "",
    area: "",
    phone: entry.phone || "",
    whatsapp: entry.phone || "",
    hours: "",
    avgServiceMin: 10,
    ownerName: entry.ownerName || "",
    category: type,
    services: [],
    status: "active",
    subscription,
    demoRating: null,
    geo: { lat: null, lng: null },
    modules,
    features,
    owner: {
      token: ownerToken,
      email: entry.email,
      passHash: passHash || "",
    },
    googleUrl: "",
    review: {
      googleUrl: "",
      texts: fallbackPool(name, type),
      poolSource: "template",
      textsUpdatedAt: now,
    },
    menu: { sections: [] },
    queue: { open: true, counter: 0, day: null },
    qrs: [
      {
        id: `qr_${randomBytes(4).toString("hex")}`,
        label: modules.menu && !modules.review ? "Menu login page" : "Login page",
        purpose: modules.review ? "review" : modules.menu ? "menu" : "queue",
        createdAt: now,
      },
    ],
  });

  await saveBusiness(business);
  await dbSet(`slug/${slug}`, id);
  await dbSet(`storecode/${storeCode}`, id);
  await dbSet(`owner/${ownerToken}`, id);
  if (business.owner.email) {
    await dbSet(`owneremail/${business.owner.email}`, id);
    await addOwnerStore(business.owner.email, id);
  }
  return business;
}

const updateRestaurantSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().max(200),
    googleUrl: z.string().trim().max(600),
    brandName: z.string().trim().max(120),
    storeCode: z.string().trim().max(48),
    storeNumber: z.string().trim().max(24),
    city: z.string().trim().max(80),
    area: z.string().trim().max(100),
    phone: z.string().trim().max(20),
    whatsapp: z.string().trim().max(20),
    hours: z.string().trim().max(120),
    cuisine: z.string().trim().max(120),
    avgServiceMin: z.number().int().min(0).max(120),
    demoRating: z
      .object({
        avg: z.number().min(1).max(5),
        count: z.number().int().min(1).max(999),
      })
      .nullable(),
    geo: z.object({
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
    }),
    ownerName: z.string().trim().max(120),
    category: z.string().trim().max(40),
    services: z.array(z.string().trim().max(40)).max(12),
    logo: z.string().trim().max(500),
    plan: z.string().trim().max(24),
    duration: z.enum(["monthly", "quarterly", "halfYearly", "yearly"]),
    amount: z.number().min(0).max(10000000),
    startDate: z.string().trim().max(10),
    endDate: z.string().trim().max(10),
    status: z.enum(["pending", "approved", "rejected", "active", "disabled", "expired"]),
    features: z.array(z.enum(["review", "menu", "queue", "rewards"])).max(4),
    modules: z.object({
      review: z.boolean().optional(),
      menu: z.boolean().optional(),
      queue: z.boolean().optional(),
      rewards: z.boolean().optional(),
    }),
  })
  .partial();

const SINGLE_PRODUCT_LOCKED = "Your plan has no dashboard, so data can only be viewed.";

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Shared by single and bulk edits so both paths apply identical validation. */
async function applyRestaurantPatch(business, patch) {
  const next = { ...business };

  if (typeof patch.name === "string") next.name = patch.name;
  if (typeof patch.address === "string") next.address = patch.address;
  if (typeof patch.googleUrl === "string") {
    next.googleUrl = patch.googleUrl;
    next.review = { ...next.review, googleUrl: patch.googleUrl };
  }
  if (typeof patch.brandName === "string" && patch.brandName) {
    const brand = await ensureBrand(slugify(patch.brandName), patch.brandName);
    next.brandId = brand.id;
    next.brandName = brand.name;
  }
  if (typeof patch.storeNumber === "string") next.storeNumber = patch.storeNumber;
  if (typeof patch.city === "string") next.city = patch.city;
  if (typeof patch.area === "string") next.area = patch.area;
  if (typeof patch.phone === "string") next.phone = patch.phone;
  if (typeof patch.whatsapp === "string") next.whatsapp = patch.whatsapp;
  if (typeof patch.hours === "string") next.hours = patch.hours;
  if (typeof patch.cuisine === "string") next.cuisine = patch.cuisine;
  if (typeof patch.logo === "string") next.logo = patch.logo;
  if (typeof patch.avgServiceMin === "number") next.avgServiceMin = patch.avgServiceMin;
  if (typeof patch.ownerName === "string") next.ownerName = patch.ownerName;
  if (typeof patch.category === "string") next.category = patch.category;
  if (patch.services !== undefined) {
    next.services = patch.services
      .map((value) => String(value || "").replace(/\s+/g, " ").trim().slice(0, 40))
      .filter(Boolean)
      .slice(0, 12);
  }
  if (patch.status) next.status = patch.status;
  if (patch.features !== undefined) next.features = patch.features;
  if (patch.demoRating !== undefined) next.demoRating = patch.demoRating;
  if (patch.geo) next.geo = { lat: patch.geo.lat ?? null, lng: patch.geo.lng ?? null };
  if (patch.modules) next.modules = { ...next.modules, ...patch.modules };
  if (typeof patch.storeCode === "string" && patch.storeCode) {
    const code = slugify(patch.storeCode);
    if (code !== business.storeCode) {
      const taken = await dbGet(`storecode/${code}`);
      if (taken && taken !== business.id) {
        throw new HttpError(409, "That store code is already used by another store.");
      }
      if (business.storeCode) await dbDel(`storecode/${business.storeCode}`);
      next.storeCode = code;
      await dbSet(`storecode/${code}`, business.id);
    }
  }

  // Plan edits: a new plan (or a new start date) recomputes the end date. The
  // old subscription is kept intact until something actually changes, so stores
  // without a plan never get a fake one.
  const currentSub = next.subscription && typeof next.subscription === "object" ? next.subscription : {};
  let payment = null;
  const touchesPlan =
    patch.plan !== undefined ||
    patch.amount !== undefined ||
    patch.startDate !== undefined ||
    patch.endDate !== undefined;
  if (touchesPlan) {
    let cataloguePlan = null;
    if (patch.plan !== undefined) {
      const requested = String(patch.plan || "").trim();
      cataloguePlan = requested ? await findPlan(requested) : null;
      if (requested && !cataloguePlan) {
        throw new HttpError(400, "Choose a plan from the catalogue.");
      }
    }
    let plan = "";
    if (patch.plan !== undefined) {
      plan = cataloguePlan ? cataloguePlan.id : "";
    } else if (currentSub.plan) {
      plan = (await findPlan(currentSub.plan)) ? currentSub.plan : "";
    }
    // Saving the same running plan again keeps the price it was sold at, even
    // when the catalogue has changed since.
    const samePlan =
      Boolean(plan) &&
      plan === currentSub.plan &&
      (!patch.duration || patch.duration === currentSub.duration) &&
      (patch.startDate === undefined || patch.startDate === currentSub.startDate);
    const chosen = samePlan ? null : soldAs(cataloguePlan, patch.duration);
    if (patch.duration && !chosen && !samePlan) {
      throw new HttpError(400, "This plan is not offered for that duration.");
    }
    const planMonths = chosen
      ? chosen.months
      : samePlan && currentSub.duration
        ? PLAN_DURATIONS[currentSub.duration]
      : cataloguePlan
      ? cataloguePlan.months
      : plan
        ? await planMonthsFor(plan)
        : 0;
    const startDate =
      patch.startDate !== undefined
        ? patch.startDate
        : currentSub.startDate || (plan ? todayISO() : "");
    let endDate = patch.endDate !== undefined ? patch.endDate : currentSub.endDate || "";
    if (plan && (patch.plan !== undefined || patch.startDate !== undefined) && patch.endDate === undefined) {
      endDate = addPlanMonths(startDate || todayISO(), planMonths) || endDate;
    }
    const amount =
      patch.amount !== undefined ? patch.amount : patch.duration && chosen ? chosen.price : Number(currentSub.amount) || 0;
    next.subscription = {
      plan,
      planLabel: plan
        ? (patch.plan !== undefined ? cataloguePlan?.label : "") || currentSub.planLabel || plan
        : "",
      amount,
      startDate: plan ? startDate : "",
      endDate: plan ? endDate : "",
      // The tier decides the access level (a single product has no dashboard).
      ...(cataloguePlan ? { tier: cataloguePlan.tier } : plan && currentSub.tier ? { tier: currentSub.tier } : {}),
      ...(chosen
        ? { duration: chosen.duration, listPrice: chosen.price }
        : plan && (samePlan || !cataloguePlan) && currentSub.duration
          ? { duration: currentSub.duration, listPrice: currentSub.listPrice }
          : {}),
    };
    if (cataloguePlan?.features) next.features = cataloguePlan.features;
    if (plan && (patch.plan !== undefined || patch.amount !== undefined)) {
      payment = await recordPayment(business.id, {
        plan,
        amount,
        startDate: next.subscription.startDate,
        endDate: next.subscription.endDate,
        note: patch.plan !== undefined ? "Plan renewed" : "Amount updated",
      });
    }
  }

  const saved = await saveBusiness(next);
  if (touchesPlan && saved.subscription?.plan) {
    await closeRenewalRequests(saved.id, "done");
  }
  if (patch.status === "disabled" && business.status !== "disabled") {
    await logActivity({
      type: "business_disabled",
      businessId: saved.id,
      actorId: "admin",
      actorRole: "admin",
      message: `Business disabled: ${saved.name}`,
      meta: { changes: [{ field: "Status", before: String(business.status || ""), after: "disabled" }] },
    });
  }
  const detailChanges = businessDetailChanges(business, saved);
  if (detailChanges.length) {
    await logActivity({
      type: "business_updated",
      businessId: saved.id,
      message: `Business details updated: ${saved.name}`,
      meta: { changes: detailChanges },
    });
  }
  const planChanges = businessPlanChanges(business, saved);
  if (patch.status && patch.status !== "disabled" && patch.status !== business.status) {
    await logActivity({
      type: "business_status",
      businessId: saved.id,
      message: `Business status changed: ${saved.name}`,
      meta: { changes: planChanges.filter((change) => change.field === "Status") },
    });
  }
  if (touchesPlan || patch.modules) {
    await logActivity({ type: "plan_changed", businessId: saved.id, actorId: "admin", actorRole: "admin", message: `Plan updated: ${saved.name} (${saved.subscription?.planLabel || saved.subscription?.plan || "no plan"})`, meta:{plan:saved.subscription?.plan,endDate:saved.subscription?.endDate,status:saved.subscription?.status,changes:planChanges} });
  }
  if (patch.modules || patch.features) {
    await logActivity({
      type: "custom_plan_changed",
      businessId: saved.id,
      actorId: "admin",
      actorRole: "admin",
      message: `Custom plan configuration updated: ${saved.name}`,
      meta: { features: saved.features, modules: saved.modules },
    });
  }
  return { saved, payment, touchesPlan };
}

app.patch("/api/admin/restaurants/:id", requireAdmin, async (req, res) => {
  const parsed = updateRestaurantSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please check the details." });
    return;
  }
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  try {
    const { saved, payment } = await applyRestaurantPatch(business, parsed.data);
    const summary = summarize(await readEvents(restEventPrefix(saved.id)));
    res.json({ restaurant: withAnalytics(saved, summary), payment });
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
});

/* Bulk edit is intentionally narrow: status and plan fields only, capped at
 * 20 businesses. It exists so an admin can choose which linked companies to
 * change instead of an ambiguous single "disable owner" action. */
const bulkUpdateSchema = z.object({
  ids: z.array(z.string().trim().min(1)).min(1).max(20),
  patch: updateRestaurantSchema
    .pick({
      status: true,
      plan: true,
      duration: true,
      amount: true,
      startDate: true,
      endDate: true,
      modules: true,
      features: true,
    })
    .refine((value) => Object.keys(value).length > 0, "Choose at least one change."),
});

app.post("/api/admin/restaurants/bulk", requireAdmin, async (req, res) => {
  const parsed = bulkUpdateSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Please check the details." });
    return;
  }
  // A duplicate id would otherwise save twice and create two payment rows.
  const ids = Array.from(new Set(parsed.data.ids));
  const { patch } = parsed.data;
  const results = [];
  for (const id of ids) {
    // eslint-disable-next-line no-await-in-loop
    const business = await getBusiness(id);
    if (!business) {
      results.push({ id, ok: false, error: "Business not found." });
      // eslint-disable-next-line no-continue
      continue;
    }
    try {
      // eslint-disable-next-line no-await-in-loop
      const { saved, payment } = await applyRestaurantPatch(business, patch);
      // eslint-disable-next-line no-await-in-loop
      const summary = summarize(await readEvents(restEventPrefix(saved.id)));
      results.push({ id, ok: true, restaurant: withAnalytics(saved, summary), payment });
    } catch (err) {
      results.push({
        id,
        ok: false,
        error: err instanceof Error ? err.message : "Could not update this business.",
      });
    }
  }
  const updated = results.filter((row) => row.ok).length;
  await logActivity({
    type: "bulk_business_update",
    actorId: "admin",
    actorRole: "admin",
    message: `Bulk business update: ${updated}/${ids.length} changed`,
    meta: { ids, fields: Object.keys(patch), updated },
  });
  res.json({ results, updated, failed: results.length - updated });
});

app.get("/api/admin/restaurants/:id/payments", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  res.json({
    business: { id: business.id, name: business.name },
    subscription: business.subscription,
    payments: await listPayments(business.id),
  });
});


/* ------------------------------------------------------------------ */
/* Admin: plan catalogue                                               */
/* ------------------------------------------------------------------ */

app.get("/api/public/plans", async (_req, res) => {
  const all = await listPlans();
  const plans = all.filter((plan) => plan.active);
  const pointsOf = (feature) =>
    all.find((plan) => plan.tier === "starter" && plan.features?.length === 1 && plan.features[0] === feature)?.points || [];
  // A saved price must show on the next page load.
  res.set("Cache-Control", "no-store");
  res.json({
    plans: plans.map((plan) => ({
      id: plan.id,
      label: plan.label,
      tier: plan.tier,
      price: plan.price,
      months: plan.months,
      prices: plan.prices,
      description: plan.description || "",
      points: plan.points || [],
      ...(!plan.points?.length && plan.features?.length > 1
        ? { groups: plan.features.map((product) => ({ product, points: pointsOf(product) })) }
        : {}),
      products: plan.features || [],
      limits: plan.limits || {},
      custom: plan.custom || {},
    })),
  });
});
app.get("/api/admin/plans", requireAdmin, async (_req, res) => {
  const doc = await ensurePlans();
  res.json({ plans: doc.items, updatedAt: doc.updatedAt || null });
});

const planCatalogueSchema = z.object({
  plans: z
    .array(
      z.object({
        id: z.string().trim().max(24).optional().default(""),
        label: z.string().trim().min(1, "Plan name is required.").max(64),
        months: z.number().int().min(1).max(60),
        price: z.number().min(0).max(10000000).optional().default(0),
        features: z.array(z.enum(["review", "menu", "queue", "rewards"])).max(4).nullable().optional(),
        tier: z.enum(["single", "starter", "growth", "scale", "custom", "free"]).optional(),
        description: z.string().trim().max(240).optional(),
        points: z.array(z.string().trim().max(120)).max(12).optional(),
        prices: z
          .object(
            Object.fromEntries(
              Object.keys(PLAN_DURATIONS).map((key) => [key, z.number().min(1, "Leave a price empty when it is not offered.").max(10000000).nullable().optional()])
            )
          )
          .optional(),
        limits: z.record(z.number().nullable()).optional(),
        custom: z.record(z.unknown()).optional(),
        active: z.boolean().optional().default(true),
        order: z.number().int().min(0).max(64).optional(),
      })
    )
    .min(1, "Keep at least one plan.")
    .max(MAX_PLANS),
});

app.put("/api/admin/plans", requireAdmin, async (req, res) => {
  const parsed = planCatalogueSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    res.status(400).json({ error: first?.message || "Please check the plan catalogue." });
    return;
  }
  const previousItems = (await ensurePlans()).items || [];
  const previousById = new Map(previousItems.map((item) => [item.id, item]));
  const items = parsed.data.plans.map((item, index) => {
    const old = previousById.get(item.id);
    // An older screen may send only name, months and price: keep the rest.
    const next = {
      ...(old ? { features: old.features || undefined, tier: old.tier, description: old.description, points: old.points } : {}),
      ...item,
      id: item.id || `plan-${index + 1}`,
      order: item.order ?? index,
    };
    const samePrices = !item.prices || JSON.stringify(item.prices) === JSON.stringify(old?.prices);
    if (old && samePrices) {
      const key = Object.keys(PLAN_DURATIONS).find((name) => PLAN_DURATIONS[name] === item.months);
      next.prices =
        key && (item.price !== old.price || item.months !== old.months)
          ? { ...old.prices, [key]: item.price || null }
          : old.prices;
      if (!key) delete next.prices;
    }
    return next;
  });
  const doc = await savePlans(items);
  const changed = doc.items.filter((item) => {
    const before = previousById.get(item.id);
    return (
      !before ||
      JSON.stringify(before.features) !== JSON.stringify(item.features) ||
      JSON.stringify(before.limits) !== JSON.stringify(item.limits) ||
      JSON.stringify(before.custom) !== JSON.stringify(item.custom)
    );
  });
  await logActivity({
    type: "plans_updated",
    actorId: "admin",
    actorRole: "admin",
    message: `Plan catalogue updated (${doc.items.length} plans)`,
    meta: {
      changedPlans: changed.length,
      planIds: changed.map((item) => item.id),
      changes: planCatalogueChanges(previousItems, doc.items),
    },
  });
  res.json({ plans: doc.items, updatedAt: doc.updatedAt });
});

/* ------------------------------------------------------------------ */
/* Platform settings + renewal requests                                */
/* ------------------------------------------------------------------ */

const platformSettingsSchema = z.object({
  graceDays: z.number().int().min(0).max(30).optional(),
  retentionDays: z
    .number()
    .int()
    .refine((value) => RETENTION_CHOICES.includes(value), "Choose a retention window.")
    .optional(),
  reminderDays: z.number().int().min(1, "Choose 1 to 90 days.").max(MAX_REMINDER_DAYS, "Choose 1 to 90 days.").optional(),
  remindersOn: z.boolean().optional(),
});

app.get("/api/admin/settings", requireAdmin, async (_req, res) => {
  res.json({ settings: await readPlatformSettings(), retentionChoices: RETENTION_CHOICES });
});

app.put("/api/admin/settings", requireAdmin, async (req, res) => {
  const parsed = platformSettingsSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    res.status(400).json({ error: first?.message || "Please check the settings." });
    return;
  }
  const previous = await readPlatformSettings();
  const settings = await savePlatformSettings(parsed.data);
  const show = (value) => (typeof value === "boolean" ? (value ? "On" : "Off") : String(value));
  const changes = [
    ["Expiry reminder", "remindersOn"],
    ["Reminder days", "reminderDays"],
    ["Grace days", "graceDays"],
    ["Keep data (days)", "retentionDays"],
  ]
    .filter(([, key]) => previous[key] !== settings[key])
    .map(([field, key]) => ({ field, before: show(previous[key]), after: show(settings[key]) }));
  if (changes.length) {
    await logActivity({ type: "plan_settings_updated", message: "Plan and reminder settings changed", meta: { changes } });
  }
  res.json({ settings, retentionChoices: RETENTION_CHOICES });
});

app.get("/api/admin/reminders", requireAdmin, async (_req, res) => {
  res.json({ reminders: await listReminders(), mail: mailStatus() });
});

app.get("/api/admin/renewals", requireAdmin, async (req, res) => {
  const all = await listRenewalRequests();
  const status = typeof req.query.status === "string" ? req.query.status : "open";
  const requests = status === "all" ? all : all.filter((row) => row.status === status);
  res.json({ requests, open: all.filter((row) => row.status === "open").length });
});

app.post("/api/admin/renewals/:id/dismiss", requireAdmin, async (req, res) => {
  const businessId = typeof req.body?.businessId === "string" ? req.body.businessId : "";
  if (!businessId) {
    res.status(400).json({ error: "Missing business." });
    return;
  }
  const request = await dismissRenewalRequest(businessId, req.params.id);
  if (!request) {
    res.status(404).json({ error: "Renewal request not found." });
    return;
  }
  res.json({ request });
});


app.get("/api/admin/brands", requireAdmin, async (_req, res) => {
  const businesses = await listBusinesses();
  const map = new Map();
  for (const doc of businesses) {
    const entry = map.get(doc.brandId) || {
      id: doc.brandId,
      name: doc.brandName,
      stores: 0,
      cities: [],
    };
    entry.stores += 1;
    if (doc.city && !entry.cities.includes(doc.city)) entry.cities.push(doc.city);
    map.set(doc.brandId, entry);
  }
  res.json({ brands: [...map.values()].sort((a, b) => b.stores - a.stores) });
});

/** Brand rollup: one number per brand across every store, plus per store. */
app.get("/api/admin/brands/:brandId/overview", requireAdmin, async (req, res) => {
  const brandId = slugify(req.params.brandId);
  const stores = await listBrandStores(brandId);
  if (stores.length === 0) {
    res.status(404).json({ error: "Brand not found." });
    return;
  }
  const ids = new Set(stores.map((doc) => doc.id));
  const events = (await readEvents()).filter((event) => ids.has(event.restId));
  const summary = summarize(events);
  const perStore = stores.map((doc) => {
    const stats = summary.byRest.get(doc.id) ?? blankStats();
    const qrs = (doc.qrs ?? []).map((qr) => ({
      ...qr,
      stats: qrStatsFrom(summary.byQr, doc.id, qr.id),
    }));
    return {
      id: doc.id,
      name: doc.name,
      storeCode: doc.storeCode,
      storeNumber: doc.storeNumber,
      city: doc.city,
      area: doc.area,
      stats,
      qrs,
    };
  });
  const brand = await getBrand(brandId);
  res.json({
    brand: brand || { id: brandId, name: stores[0].brandName },
    totals: summary.totals,
    perStore,
  });
});

app.post("/api/admin/restaurants/:id/qrs", requireAdmin, async (req, res) => {
  const label =
    typeof req.body?.label === "string" ? req.body.label.trim().slice(0, 60) : "";
  const purpose =
    req.body?.purpose === "menu" ? "menu" : req.body?.purpose === "queue" ? "queue" : "review";
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (purpose === "queue" && !business.modules.queue) {
    res.status(400).json({ error: "Turn this business's queue on first." });
    return;
  }
  const code = await uniqueShortCode();
  const qr = {
    id: `qr_${randomBytes(4).toString("hex")}`,
    label: label || `${purpose === "menu" ? "Menu" : purpose === "queue" ? "Queue" : "Review"} ${(business.qrs?.length ?? 0) + 1}`,
    purpose,
    code,
    createdAt: new Date().toISOString(),
  };
  await dbSet(`x/${code}`, {
    businessId: business.id,
    qrId: qr.id,
    purpose,
    createdAt: qr.createdAt,
  });
  const next = { ...business, qrs: [...(business.qrs || []), qr] };
  await saveBusiness(next);

  const summary = summarize(await readEvents(restEventPrefix(business.id)));
  res.status(201).json({
    restaurant: withAnalytics(next, summary),
    qr: {
      ...qr,
      stats: blankStats(),
      url: storePageLink(next, purpose, qr.id),
      shortUrl: `/x/${code}`,
    },
  });
});

app.post("/api/admin/restaurants/:id/pool/refresh", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }

  // Cached pools can be old (e.g. generated before the AI key was added or
  // while the AI call failed). Drop the cache and rebuild on demand.
  await dbDel(`pool/${business.id}`);
  const built = await buildReviewPool(business.name, business.address || "", business.type);
  const next = { ...built, generatedAt: new Date().toISOString() };
  await dbSet(`pool/${business.id}`, next);
  const updated = await seedReviewTexts(business.id, next);
  await logActivity({
    type: "review_pool",
    businessId: business.id,
    actorId: req.adminPayload?.email || "admin",
    actorRole: "admin",
    message: `Review pool refreshed: ${business.name}`,
    meta: { changes: reviewTextChanges(business.review?.texts, updated?.review?.texts) },
  });

  res.json({
    pool: updated?.review.texts ?? next.byRating,
    poolSource: next.source,
  });
});

/* ------------------------------------------------------------------ */
/* Admin: DB-backed review texts                                       */
/* ------------------------------------------------------------------ */

app.get("/api/admin/restaurants/:id/review-texts", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  res.json({
    texts: business.review.texts,
    poolSource: business.review.poolSource,
    updatedAt: business.review.textsUpdatedAt,
  });
});

app.put("/api/admin/restaurants/:id/review-texts", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const texts = sanitizeReviewTexts(req.body?.texts ?? req.body ?? {});
  const updated = await updateReviewTexts(business.id, texts, "manual");
  await logActivity({
    type: "review_texts",
    businessId: business.id,
    actorId: req.adminPayload?.email || "admin",
    actorRole: "admin",
    message: `Review texts saved: ${business.name}`,
    meta: { changes: reviewTextChanges(business.review?.texts, updated?.review?.texts) },
  });
  res.json({ texts: updated.review.texts, poolSource: updated.review.poolSource });
});

app.post("/api/admin/restaurants/:id/review-texts/reset", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const built = await buildReviewPool(business.name, business.address || "", business.type);
  const next = { ...built, generatedAt: new Date().toISOString() };
  await dbSet(`pool/${business.id}`, next);
  const updated = await seedReviewTexts(business.id, next);
  await logActivity({
    type: "review_texts_reset",
    businessId: business.id,
    actorId: req.adminPayload?.email || "admin",
    actorRole: "admin",
    message: `Review texts reset: ${business.name}`,
    meta: { changes: reviewTextChanges(business.review?.texts, updated?.review?.texts) },
  });
  res.json({ texts: updated.review.texts, poolSource: next.source });
});

/* Renewal mail: draft always works, sending starts when a provider is set. */
/** Copy-mode by default; real send only when a provider + admin inbox exist. */
async function notifyAdmin(draft) {
  const to = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const status = mailStatus();
  if (!to || !status.configured) {
    return { sent: false, provider: status.provider, drafted: true };
  }
  try {
    const result = await sendMail({ to, subject: draft.subject, body: draft.body });
    return { ...result, drafted: false };
  } catch {
    return { sent: false, provider: status.provider, drafted: true, error: "Mail delivery failed." };
  }
}

app.get("/api/admin/mail/status", requireAdmin, async (_req, res) => {
  res.json({ mail: mailStatus() });
});

app.get("/api/admin/restaurants/:id/renewal-mail", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const status = req.query.status === "expired" ? "expired" : "soon";
  res.json({ draft: renewalMail(business, status), mail: mailStatus() });
});

app.post("/api/admin/restaurants/:id/send-renewal-mail", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const status = req.body?.status === "expired" ? "expired" : "soon";
  const draft = renewalMail(business, status);
  // The admin can edit the copy in the modal before hitting Send.
  if (typeof req.body?.subject === "string" && req.body.subject.trim()) {
    draft.subject = req.body.subject.trim().slice(0, 200);
  }
  if (typeof req.body?.body === "string" && req.body.body.trim()) {
    draft.body = req.body.body.slice(0, 6000);
  }
  if (typeof req.body?.to === "string" && req.body.to.trim()) {
    draft.to = req.body.to.trim().toLowerCase().slice(0, 160);
  }
  const result = await sendMail({ to: draft.to, subject: draft.subject, body: draft.body });
  if (result.sent && status === "soon") await markReminderSent(business);
  await logActivity({ type: "renewal_mail", businessId: business.id, actorId: "admin", actorRole: "admin", message: `Renewal mail ${result.sent ? "sent" : "drafted"}: ${business.name}`, meta:{to:draft.to,status,sent:!!result.sent} });
  res.json({ draft, mail: mailStatus(), result });
});

app.delete("/api/admin/restaurants/:id", requireAdmin, async (req, res) => {
  const business = await getBusiness(req.params.id);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }

  // Remove the business document, its lookup keys and every analytics entry so
  // a deleted client cannot keep inflating agency totals.
  const keys = [
    `rest/${business.id}`,
    `slug/${business.slug}`,
    `pool/${business.id}`,
    business.ownerToken ? `owner/${business.ownerToken}` : "",
    business.owner?.email ? `owneremail/${business.owner.email}` : "",
  ].filter(Boolean);

  for (const prefix of [restEventPrefix(business.id), `fb/${business.id}~`]) {
    for (const key of await dbList(prefix)) keys.push(key);
  }

  for (const key of keys) await dbDel(key);
  await removeRenewalRequests(business.id);

  await logActivity({ type: "business_deleted", businessId: business.id, actorId: "admin", actorRole: "admin", message: `Business deleted: ${business.name}` });
  res.json({ ok: true, removed: keys.length });
});

/* ------------------------------------------------------------------ */
/* Owner auth + dashboard                                              */
/* ------------------------------------------------------------------ */

/**
 * Signup → admin approval. A visitor submits their details, the admin copies
 * the (pre-filled) approval draft, and only after approval can they log in.
 * The approval link stays valid for 24 hours so the admin can approve later.
 */
app.post("/api/signup", rateLimit, async (req, res) => {
  try {
    const email =
      typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (email && (await getBusinessByOwnerEmail(email))) {
      res.status(409).json({
        error: "That email already has a business account. Please sign in instead.",
      });
      return;
    }
    // Price and products always come from the catalogue, never from the page or its URL.
    let purchase = null;
    if (req.body?.planId) {
      const plan = await findPlan(String(req.body.planId).trim().slice(0, 24));
      const offer = plan?.active && plan.features?.length ? planDuration(plan, String(req.body.duration || "")) : null;
      if (!offer) {
        res.status(400).json({ error: "This plan is not available for that duration. Please choose again." });
        return;
      }
      purchase = {
        planId: plan.id,
        planLabel: plan.label,
        tier: plan.tier,
        features: plan.features,
        duration: offer.duration,
        price: offer.price,
      };
    }
    const entry = await createSignupRequest({ ...(req.body ?? {}), purchase });
    const adminMail = signupApprovalMail(entry);
    await logActivity({
      type: "signup_submitted",
      businessId: "",
      actorId: entry.email || "visitor",
      actorRole: "visitor",
      message: `Signup submitted: ${entry.businessName || entry.email}`,
      meta: { email: entry.email, status: entry.status },
    });
    // Draft mode is the default. If a provider + admin inbox are configured,
    // the same draft is delivered without changing the client response.
    await notifyAdmin(adminMail);
    const confirmation = mailStatus().configured
      ? await sendSignupConfirmation(entry.id, sendMail)
      : { sent: false };
    res.status(201).json({
      emailSent: Boolean(confirmation.sent),
      emailConfigured: mailStatus().configured,
      request: entry,
      adminMail,
      expiresIn: signupExpiryLabel(),
    });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "Could not submit signup." });
  }
});

app.post("/api/signup/confirm", rateLimit, async (req, res) => {
  try {
    const entry = await confirmSignupEmail(typeof req.body?.token === "string" ? req.body.token.trim() : "");
    await logActivity({
      type: "signup_email_confirmed",
      businessId: entry.businessId,
      actorId: entry.email,
      actorRole: "visitor",
      message: `Email confirmed: ${entry.businessName}`,
    });
    res.json({ ok: true, approved: entry.status === "approved" });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "Could not confirm this email." });
  }
});

/* The answer is always the same, so it cannot be used to find who signed up. */
app.post("/api/signup/resend", rateLimit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email : "";
  const entry = await findSignupByEmail(email);
  if (entry && mailStatus().configured && !entry.emailConfirmedAt && ["pending", "approved"].includes(entry.status)) {
    await sendSignupConfirmation(entry.id, sendMail);
  }
  res.json({ ok: true, message: "If this email is waiting for confirmation, a new link is on its way." });
});

app.get("/api/admin/signups", requireAdmin, async (_req, res) => {
  res.json({ signups: await listSignups(), mailConfigured: mailStatus().configured });
});

// Opening the approvals screen counts as "seen"; the red badge clears for good.
app.post("/api/admin/signups/mark-seen", requireAdmin, async (_req, res) => {
  const marked = await markAllSignupsSeen();
  res.json({ marked });
});

app.get("/api/admin/signups/:id/mail", requireAdmin, async (req, res) => {
  const entry = await getSignup(req.params.id);
  if (!entry) {
    res.status(404).json({ error: "Signup request not found." });
    return;
  }
  res.json({ mail: signupApprovalMail(entry), signup: entry });
});

app.post("/api/admin/signups/:id/approve", requireAdmin, async (req, res) => {
  try {
    const approved = await approveSignup(req.params.id);
    // Create the business + owner login if it does not exist yet. Reuse the
    // same email/password the visitor signed up with so they can log in at once.
    let business = approved.email ? await getBusinessByOwnerEmail(approved.email) : null;
    if (!business) {
      const secret = await getSignupSecret(approved.id);
      business = await createBusinessFromSignup(approved, secret.passHash);
      await setSignupBusinessId(approved.id, business.id);
    }
    await logActivity({ type: "signup_approved", businessId: business?.id || "", actorId: "admin", actorRole: "admin", message: `Signup approved: ${approved.businessName || approved.email}`, meta:{email:approved.email} });
    const ownerMail = signupApprovedMail(approved);
    await notifyAdmin(ownerMail);
    if (approved.email && mailStatus().configured) {
      try {
        await sendMail({ to: approved.email, subject: ownerMail.subject, body: ownerMail.body });
      } catch {
        console.warn("[signup] owner approval mail failed");
      }
    }
    res.json({ ok: true, signup: approved, restaurantId: business?.id || "" });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "Could not approve signup." });
  }
});

app.post("/api/admin/signups/:id/reject", requireAdmin, async (req, res) => {
  try {
    const rejected = await rejectSignup(req.params.id);
    await logActivity({ type: "signup_rejected", businessId: rejected.businessId || "", actorId: "admin", actorRole: "admin", message: `Signup rejected: ${rejected.businessName || rejected.email}`, meta:{email:rejected.email} });
    const rejection = signupRejectedMail(rejected);
    await notifyAdmin(rejection);
    if (rejected.email && mailStatus().configured) {
      try {
        await sendMail({ to: rejected.email, subject: rejection.subject, body: rejection.body });
      } catch {
        console.warn("[signup] rejection mail failed");
      }
    }
    res.json({ ok: true, signup: rejected });
  } catch (error) {
    res.status(error.status || 400).json({ error: error.message || "Could not reject signup." });
  }
});

app.post("/api/owner/forgot", rateLimit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  if (!email) {
    res.status(400).json({ error: "Enter your email." });
    return;
  }
  const business = await getBusinessByOwnerEmail(email);
  // Always answer the same way so the endpoint cannot be used to probe which
  // emails exist. Only a real owner gets a reset draft back.
  if (!business) {
    res.json({ ok: true, mail: null });
    return;
  }
  const reset = await createPasswordReset(email);
  if (!reset) {
    res.json({ ok: true, mail: null });
    return;
  }
  const mail = passwordResetMail(reset);
  let sent = false;
  if (mailStatus().configured) {
    const result = await sendMail({
      to: email,
      subject: mail.subject,
      body: mail.body,
    });
    sent = Boolean(result?.sent);
  }
  res.json({ ok: true, mail, sent });
});

app.post("/api/owner/reset", rateLimit, async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }
  const check = await consumePasswordReset(token);
  if (check.error) {
    res.status(check.status).json({ error: check.error });
    return;
  }
  const business = await getBusinessByOwnerEmail(check.entry.email);
  if (!business) {
    res.status(400).json({ error: "That reset link is invalid." });
    return;
  }
  const stores = business.owner?.email ? await listOwnerBusinesses(business.owner.email) : [business];
  for (const store of stores) {
    store.owner = { ...store.owner, passHash: hashPassword(password) };
    // eslint-disable-next-line no-await-in-loop
    await saveBusiness(store);
  }
  await markPasswordResetUsed(token);
  res.json({ ok: true });
});

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "admin@silvericonnect.com").toLowerCase();

/**
 * One owner sign-in used by both `/api/owner/login` and the unified
 * `/api/auth/login`. Throws `{ status, ...body }` so each route can forward the
 * exact response without repeating the checks.
 */
async function ownerSignIn(email, password) {
  if (!email || !password) {
    throw { status: 400, error: "Enter your email and password." };
  }
  // Approval gate: a signup that has not been approved cannot log in yet.
  const pending = await findSignupByEmail(email);
  if (pending && pending.status !== "approved") {
    const wait =
      pending.status === "pending"
        ? "Your request is waiting for admin approval. You can log in once it is approved."
        : pending.status === "expired"
          ? "Your signup approval window expired. Please sign up again."
          : "This signup was not approved. Please contact Silveri Connect.";
    throw { status: 403, error: wait, signupStatus: pending.status };
  }
  const stores = await listOwnerBusinesses(email);
  const business = stores[0] || null;
  if (!business || !verifyPassword(password, business.owner?.passHash)) {
    throw { status: 401, error: "Wrong email or password." };
  }
  if (pending?.emailRequired && !pending.emailConfirmedAt) {
    throw {
      status: 403,
      error: "Please confirm your email first. Open the link we sent you, or ask for a new one.",
      signupStatus: "email_unconfirmed",
    };
  }
  const blocked = ownerAccessError(business, (await readPlatformSettings()).graceDays);
  if (blocked) {
    throw {
      status: 403,
      error: blocked,
      subscription: business.subscription
        ? {
            plan: business.subscription.plan,
            planLabel: business.subscription.planLabel,
            endDate: business.subscription.endDate,
            daysLeft: business.subscription.daysLeft,
          }
        : null,
    };
  }
  const token = signToken({
    role: "owner",
    biz: business.id,
    email: business.owner?.email || email,
    exp: Date.now() + TOKEN_TTL_MS,
  });
  return {
    token,
    restaurantId: business.id,
    stores: stores.map((doc) => ({
      id: doc.id,
      name: doc.name,
      storeCode: doc.storeCode,
      city: doc.city,
      area: doc.area,
      logo: cleanLogoUrl(doc.logo) || "",
      modules: doc.modules,
    })),
  };
}

/* ------------------------------ Staff PIN login ---------------------------- */
app.post("/api/admin/pins", requireAdmin, async (req, res) => {
  try {
    const result = await createPin(req.body || {});
    await logActivity({ type: "pin_created", actorId: "admin", actorRole: "admin", businessId: result.entry.businessId, message: "Staff login code created", meta: { pinId: result.entry.id, scope: result.entry.scope } });
    res.status(201).json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not create assistant code." });
  }
});

app.get("/api/admin/pins", requireAdmin, async (req, res) => {
  res.json({ pins: await listPins(String(req.query.businessId || "")) });
});

app.put("/api/admin/pins/:id/rotate", requireAdmin, async (req, res) => {
  try {
    const result = await rotatePin(req.params.id, req.body || {});
    await logActivity({
      type: "pin_rotated",
      businessId: result.entry?.businessId,
      actorId: "admin",
      actorRole: "admin",
      message: "Staff login code rotated",
      meta: { pinId: result.entry?.id, scope: result.entry?.scope },
    });
    res.json(result);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not rotate assistant code." });
  }
});

app.post("/api/admin/pins/:id/extend", requireAdmin, async (req, res) => {
  try {
    const { entry, previousExpiresAt } = await extendPin(req.params.id, req.body || {});
    const day = (value) =>
      value ? new Intl.DateTimeFormat("en-IN", { timeZone: QUEUE_TZ, dateStyle: "medium" }).format(value) : "No expiry";
    await logActivity({
      type: "pin_extended",
      businessId: entry.businessId,
      message: `Assistant access extended${entry.label ? `: ${entry.label}` : ""}`,
      meta: {
        pinId: entry.id,
        changes: [{ field: "Expiry", before: day(previousExpiresAt), after: day(entry.expiresAt) }],
      },
    });
    res.json({ entry });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not extend access." });
  }
});

app.post("/api/admin/pins/:id/revoke", requireAdmin, async (req, res) => {
  try {
    const entry = await revokePin(req.params.id);
    await logActivity({
      type: "pin_revoked",
      businessId: entry?.businessId,
      actorId: "admin",
      actorRole: "admin",
      message: "Staff login code revoked",
      meta: { pinId: entry?.id, scope: entry?.scope },
    });
    res.json({ entry });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not revoke assistant code." });
  }
});

app.post("/api/admin/pins/:id/restore", requireAdmin, async (req, res) => {
  try {
    const entry = await restorePin(req.params.id);
    await logActivity({
      type: "pin_restored",
      businessId: entry?.businessId,
      actorId: "admin",
      actorRole: "admin",
      message: "Staff login code restored",
      meta: { pinId: entry?.id, scope: entry?.scope },
    });
    res.json({ entry });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not restore assistant code." });
  }
});

/* Admin-only test credentials. Fresh random values are generated every time:
 * there is no fixed public password, and the response is the only place the
 * plaintext is ever visible. Never shown on public or client pages. */
app.post("/api/admin/seed-credentials", rateLimit, requireAdmin, async (req, res) => {
  const businessId = String(req.body?.businessId || "").trim().slice(0, 80);
  if (!businessId) {
    res.status(400).json({ error: "Choose a business first." });
    return;
  }
  const business = await getBusiness(businessId);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  // Built-in preview businesses power the fixed accounts in the Test logins
  // panel on /login. Regenerating their owner login would break the preview
  // combo, so they are protected from this tool.
  const previewCombo = TEST_LOGINS.find(
    (combo) => combo.storeCode === business.storeCode || combo.email === business.owner?.email
  );
  if (previewCombo) {
    res.status(409).json({
      error:
        "This is a built-in preview account. Its fixed test login is managed from the Test logins panel on /login and cannot be regenerated.",
    });
    return;
  }
  try {
    let email = "";
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const candidate = `client${randomInt(1000, 999999)}@example.test`;
      if (!(await getBusinessByOwnerEmail(candidate))) {
        email = candidate;
        break;
      }
    }
    if (!email) {
      res.status(503).json({ error: "Could not generate a unique test address. Try again." });
      return;
    }
    const password = randomBytes(9).toString("base64url").slice(0, 12);
    const previous = business.owner?.email || "";
    const owner = { ...business.owner, email, passHash: hashPassword(password) };
    await saveBusiness({ ...business, owner });
    if (previous && previous !== email) await dbDel(`owneremail/${previous}`);
    await dbSet(`owneremail/${email}`, business.id);
    await addOwnerStore(email, business.id);
    await logActivity({
      type: "seed_credentials_created",
      businessId: business.id,
      actorId: "admin",
      actorRole: "admin",
      message: "Generated test sign-in credentials",
    });
    res.status(201).json({ email, password, businessId: business.id });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not generate test credentials." });
  }
});

/* Ready-made test logins for the admin-only panel on /login. The browser
 * bundle carries no credentials: a signed-in admin reads this list, then opens
 * a client console (real owner login) or a customer home (preview session for
 * the same business) one click at a time. */
app.get("/api/admin/test-logins", requireAdmin, async (_req, res) => {
  const accounts = [];
  for (const combo of TEST_LOGINS) {
    const business = await getBusinessByOwnerEmail(combo.email);
    const pins = business
      ? (await listPins(business.id)).filter((pin) => pin.active && pin.scope === combo.id)
      : [];
    accounts.push({
      id: combo.id,
      label: combo.label,
      products: combo.products,
      plan: combo.plan,
      email: combo.email,
      password: TEST_OWNER_PASSWORD,
      pin: combo.pin,
      pinId: pins[0]?.id || "",
      businessId: business?.id || "",
      businessName: business?.name || "",
      slug: business?.slug || "",
      storeCode: business?.storeCode || "",
      seeded: Boolean(business && pins[0]),
    });
  }
  res.json({ accounts, customerPhone: TEST_CUSTOMER_PHONE });
});

/** Repair an overwritten built-in preview login (admin-only). Resets the
 *  business whose store code matches the preview combo back to the fixed
 *  combo email + TEST_OWNER_PASSWORD so the Test logins panel works again. */
app.post("/api/admin/test-logins/:id/restore-owner", requireAdmin, async (req, res) => {
  try {
    const combo = testLoginById(req.params.id);
    if (!combo) {
      res.status(404).json({ error: "Preview account not found." });
      return;
    }
    const all = await listBusinesses();
    const business =
      all.find((doc) => doc.storeCode === combo.storeCode) ||
      all.find((doc) => doc.owner?.email === combo.email);
    if (!business) {
      res.status(404).json({ error: "This preview business is not seeded." });
      return;
    }
    const previous = business.owner?.email || "";
    await saveBusiness({
      ...business,
      owner: { ...business.owner, email: combo.email, passHash: hashPassword(TEST_OWNER_PASSWORD) },
    });
    if (previous && previous !== combo.email) {
      await dbDel(`owneremail/${previous}`);
      const oldStores = await dbGet(`ownerstores/${previous}`);
      if (Array.isArray(oldStores)) {
        const left = oldStores.filter((id) => id !== business.id);
        if (left.length) await dbSet(`ownerstores/${previous}`, left);
        else await dbDel(`ownerstores/${previous}`);
      }
    }
    await dbSet(`owneremail/${combo.email}`, business.id);
    await addOwnerStore(combo.email, business.id);
    await logActivity({
      type: "preview_owner_restored",
      businessId: business.id,
      actorId: "admin",
      actorRole: "admin",
      message: `Preview login restored: ${business.name}`,
    });
    res.json({ ok: true, businessId: business.id, email: combo.email });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not restore preview login." });
  }
});

app.post("/api/admin/test-logins/customer-session", requireAdmin, rateLimit, async (req, res) => {
  try {
    const combo = testLoginById(req.body?.comboId);
    if (!combo) {
      res.status(400).json({ error: "Choose a valid test plan." });
      return;
    }
    const business = await getBusinessByOwnerEmail(combo.email);
    if (!business) {
      res.status(404).json({ error: "This test account is not seeded yet." });
      return;
    }
    if (sendPublicUnavailable(res, business)) return;
    const record = await findOrCreateCustomer(TEST_CUSTOMER_PHONE, "Preview Guest", business.id);
    const token = signToken({
      role: "customer",
      sessionKind: "customer",
      customerId: record.id,
      mobileHash: record.mobileHash,
      businessId: business.id,
      exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
    });
    await logActivity({
      type: "test_customer_session",
      businessId: business.id,
      actorId: "admin",
      actorRole: "admin",
      message: "Issued a test customer session",
      meta: { comboId: combo.id },
    });
    res.json({
      token,
      customerId: record.id,
      phone: TEST_CUSTOMER_PHONE,
      mobileMasked: record.mobileMasked,
      businessId: business.id,
      businessName: business.name,
      slug: business.slug,
      storeCode: business.storeCode,
    });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Could not open the customer preview." });
  }
});

app.post("/api/client/pin-login", rateLimit, pinRateLimit, async (req, res) => {
  const id = String(req.body?.id || "").trim();
  const pin = String(req.body?.pin || "").trim();
  const result = await checkPin(id, pin, clientIp(req));
  if (result.error) {
    res.status(result.status).json({ error: result.error });
    return;
  }
  const entry = result.entry;
  const business = await getBusiness(entry.businessId);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const allowed = new Set(business.features || []);
  const products = entry.products.filter((product) => allowed.has(product));
  if (!products.length) {
    res.status(403).json({ error: "This business has not enabled the module for this assistant code." });
    return;
  }
  const token = signToken({
    role: "client",
    sessionKind: "pin",
    pinId: entry.id,
    pinVersion: Number(entry.sessionVersion) || 0,
    biz: business.id,
    scopeProducts: products,
    scope: entry.scope,
    exp: Date.now() + Number(process.env.PIN_SESSION_MINUTES || 480) * 60000,
  });
  res.json({
    token,
    businessId: business.id,
    businessName: business.name,
    scope: entry.scope,
    scopeProducts: products,
  });
});
app.post("/api/owner/login", rateLimit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  try {
    res.json(await ownerSignIn(email, password));
  } catch (error) {
    res.status(error.status || 400).json({ ...error, status: undefined });
  }
});

/**
 * Role preview for the login email box. No password needed. Returns one of
 * super_admin | admin | owner | invalid so the UI can show a small badge
 * beside the email field as the user types.
 */
app.get("/api/auth/role", rateLimit, async (req, res) => {
  const email = typeof req.query?.email === "string" ? req.query.email.trim().toLowerCase() : "";
  if (!email || !email.includes("@")) {
    res.json({ role: "invalid", label: "invalid" });
    return;
  }
  try {
    if (email === ADMIN_EMAIL) {
      res.json({ role: "super_admin", label: "super admin" });
      return;
    }
    if (await findAdminAccount(email)) {
      res.json({ role: "admin", label: "admin" });
      return;
    }
    const business = await getBusinessByOwnerEmail(email);
    if (business) {
      res.json({ role: "owner", label: "owner" });
      return;
    }
    const signup = await findSignupByEmail(email);
    if (signup) {
      res.json({ role: "owner", label: "owner" });
      return;
    }
    res.json({ role: "invalid", label: "invalid" });
  } catch {
    res.json({ role: "invalid", label: "invalid" });
  }
});

/**
 * Unified login: one form for admin and business owners. A blank email (or the
 * configured admin email) means "admin"; any other email is an owner sign-in.
 * The response tells the client which console to open.
 */
app.post("/api/auth/login", rateLimit, async (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!password) {
    res.status(400).json({ error: "Enter your password." });
    return;
  }
  if (!email || email === ADMIN_EMAIL) {
    if (!safeEqual(password, ADMIN_PASSWORD)) {
      res.status(401).json({ error: "Wrong admin password." });
      return;
    }
    res.json({
      role: "super_admin",
      token: signToken({ role: "super_admin", exp: Date.now() + TOKEN_TTL_MS }),
    });
    return;
  }
  // Staff admins are detected from the email alone; no role picker is needed.
  if (await findAdminAccount(email)) {
    const account = await verifyAdminCredentials(email, password);
    if (!account) {
      res.status(401).json({ error: "Wrong admin password or this admin is disabled." });
      return;
    }
    await touchAdminLogin(account.id);
    res.json({
      role: "admin",
      email: account.email,
      token: signToken({
        role: "admin",
        staff: true,
        sub: account.id,
        email: account.email,
        exp: Date.now() + TOKEN_TTL_MS,
      }),
    });
    return;
  }
  try {
    res.json({ role: "owner", ...(await ownerSignIn(email, password)) });
  } catch (error) {
    res.status(error.status || 400).json({ ...error, status: undefined });
  }
});

/**
 * Renewal requests let a locked-out owner ask the admin for a new plan without
 * a phone call. The endpoint accepts either a valid owner token or the email +
 * password already typed on the login form.
 */
app.post("/api/owner/renew-request", rateLimit, async (req, res) => {
  const note = typeof req.body?.note === "string" ? req.body.note : "";
  let business = await resolveOwnerBusiness(req);
  if (!business) {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!email || !password) {
      res.status(400).json({ error: "Enter your email and password to request a renewal." });
      return;
    }
    const stores = await listOwnerBusinesses(email);
    const candidate = stores[0] || null;
    if (!candidate || !verifyPassword(password, candidate.owner?.passHash)) {
      res.status(401).json({ error: "Wrong email or password." });
      return;
    }
    business = candidate;
  }
  if (business.status === "disabled") {
    res.status(403).json({ error: "This business has been disabled. Please contact Silveri Connect." });
    return;
  }
  const { request, created } = await createRenewalRequest(business, note);
  res.status(created ? 201 : 200).json({ ok: true, request, created });
});


app.post("/api/owner/change-password", rateLimit, async (req, res) => {
  const business = req.ownerBusiness;
  if (!business) { res.status(401).json({ error: "Unauthorized." }); return; }
  const current = typeof req.body?.currentPassword === "string" ? req.body.currentPassword : "";
  const next = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
  if (next.length < 6) { res.status(400).json({ error: "New password must be at least 6 characters." }); return; }
  if (!verifyPassword(current, business.owner?.passHash)) { res.status(400).json({ error: "Current password is wrong." }); return; }
  const stores = business.owner?.email ? await listOwnerBusinesses(business.owner.email) : [business];
  for (const store of stores) {
    store.owner = { ...store.owner, passHash: hashPassword(next) };
    // eslint-disable-next-line no-await-in-loop
    await saveBusiness(store);
  }
  await logActivity({ type: "owner_password_changed", businessId: business.id, actorId: business.owner?.email || "owner", actorRole: "owner", message: `Password changed: ${business.name}` });
  res.json({ ok: true });
});
app.get("/api/owner/stores", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const stores = business.owner?.email
    ? await listOwnerBusinesses(business.owner.email)
    : [business];
  res.json({
    stores: stores.map((doc) => ({
      id: doc.id,
      name: doc.name,
      storeCode: doc.storeCode,
      city: doc.city,
      area: doc.area,
      logo: cleanLogoUrl(doc.logo) || "",
      modules: doc.modules,
    })),
  });
});

/**
 * Chain owners use one login across stores. Switching returns a token scoped to
 * the chosen store; every existing console request keeps working unchanged.
 */
app.post("/api/owner/switch", rateLimit, async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const wanted = typeof req.body?.restaurantId === "string" ? req.body.restaurantId.trim() : "";
  const stores = business.owner?.email
    ? await listOwnerBusinesses(business.owner.email)
    : [business];
  const target = stores.find((doc) => doc.id === wanted);
  if (!target) {
    res.status(403).json({ error: "You do not have access to this store." });
    return;
  }
  const token = signToken({
    role: "owner",
    biz: target.id,
    email: target.owner?.email || business.owner?.email || "",
    exp: Date.now() + TOKEN_TTL_MS,
  });
  res.json({ token, restaurantId: target.id });
});

/* ------------------------------------------------------------------ */
/* Owner + admin: business profile (contact, location, logo)           */
/* ------------------------------------------------------------------ */

const ownerProfileSchema = z.object({
  name: z.string().trim().min(2, "Business name is too short.").max(120).optional(),
  brandName: z.string().trim().max(120).optional(),
  storeCode: z.string().trim().max(48).optional(),
  storeNumber: z.string().trim().max(24).optional(),
  address: z.string().trim().max(200).optional(),
  phone: z.string().trim().max(20).optional(),
  whatsapp: z.string().trim().max(20).optional(),
  hours: z.string().trim().max(120).optional(),
  cuisine: z.string().trim().max(120).optional(),
  area: z.string().trim().max(100).optional(),
  city: z.string().trim().max(80).optional(),
  logo: z.string().trim().max(500).optional(),
  avgServiceMin: z.number().int().min(0).max(120).optional(),
  geo: z
    .object({
      lat: z.number().min(-90).max(90).nullable(),
      lng: z.number().min(-180).max(180).nullable(),
    })
    .optional(),
});

app.patch("/api/owner/profile", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const parsed = ownerProfileSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Please check the details." });
    return;
  }
  try {
    // Same stores/brand/geo rules as the admin editor so both sides stay identical.
    const { saved } = await applyRestaurantPatch(business, parsed.data);
    res.json({ restaurant: publicBusinessView(saved) });
  } catch (err) {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    throw err;
  }
});

async function saveLogoUpload(req, res, business) {
  const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
  const match = MEDIA_DATA_RE.exec(dataUrl);
  if (!match) {
    res.status(400).json({ error: "Upload a PNG, JPG or WebP image." });
    return;
  }
  const [, type, data] = match;
  if (data.length > 900_000) {
    res.status(413).json({ error: "Image is still too large. Try a smaller photo." });
    return;
  }
  const id = `img_${randomBytes(6).toString("hex")}`;
  await dbSet(`media/${id}`, { type, data, businessId: business.id, usage: "logo", ts: Date.now() });
  res.status(201).json({ url: `/api/media2/${id}` });
}

app.post("/api/owner/profile/logo", express.json({ limit: "3mb" }), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  await saveLogoUpload(req, res, business);
});

app.post(
  "/api/admin/restaurants/:id/logo",
  requireAdmin,
  express.json({ limit: "3mb" }),
  async (req, res) => {
    const business = await getBusiness(req.params.id);
    if (!business) {
      res.status(404).json({ error: "Business not found." });
      return;
    }
    await saveLogoUpload(req, res, business);
  }
);

app.get("/api/owner", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }

  const scope = eventScopeFromQuery(req);
  const allEvents = filterEventsByDate(
    await readEvents(restEventPrefix(business.id)),
    scope.from,
    scope.to
  );
  const events = req.pinScope
    ? allEvents.filter((event) => pinEventAllowed(event, req.pinScope))
    : allEvents;
  const summary = summarize(events);
  const view = withAnalytics(business, summary);
  // Telemetry-only events (menu opens, one-tap ease taps) power the user
  // experience funnel but should not crowd out real actions in the feed.
  const feedEvents = events.filter((event) => !TELEMETRY_EVENT_TYPES.has(event.type));
  const hydrated = await hydrateReviews(feedEvents.slice(0, 24), 16);
  const entries = await readEventEntries(feedEvents, 300);
  const feedback =
    req.pinScope && !req.pinScope.includes("review")
      ? []
      : mergeFeedback(await readFeedback(business.id, 30), business.feedback);

  const { owner: _owner, ownerToken: _ownerToken, ...safe } = view;
  res.json({
    restaurant: {
      ...safe,
      recent: mergeRecent(
        hydrated.map(toRecentForOwner),
        (Array.isArray(business.recent) ? business.recent : []).map(toRecentForOwner)
      ),
      entries: entries.map(toRecentForOwner),
      feedback: feedback.map(toRecentForOwner),
    },
  });
});

app.get("/api/owner/review-texts", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  res.json({
    texts: business.review.texts,
    poolSource: business.review.poolSource,
    updatedAt: business.review.textsUpdatedAt,
  });
});

app.put("/api/owner/review-texts", requireEntitlement("review", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const texts = sanitizeReviewTexts(req.body?.texts ?? req.body ?? {});
  const updated = await updateReviewTexts(business.id, texts, "owner");
  await logActivity({
    type: "review_texts",
    businessId: business.id,
    actorRole: "owner",
    message: `Review texts saved: ${business.name}`,
    meta: { changes: reviewTextChanges(business.review?.texts, updated?.review?.texts) },
  });
  res.json({ texts: updated.review.texts, poolSource: updated.review.poolSource });
});

app.post("/api/owner/review-texts/reset", requireEntitlement("review", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const built = await buildReviewPool(business.name, business.address || "", business.type);
  const next = { ...built, generatedAt: new Date().toISOString() };
  await dbSet(`pool/${business.id}`, next);
  const updated = await seedReviewTexts(business.id, next);
  await logActivity({
    type: "review_texts_reset",
    businessId: business.id,
    actorRole: "owner",
    message: `Review texts reset: ${business.name}`,
    meta: { changes: reviewTextChanges(business.review?.texts, updated?.review?.texts) },
  });
  res.json({ texts: updated.review.texts, poolSource: next.source });
});

/* ------------------------------------------------------------------ */
/* Public review page                                                  */
/* ------------------------------------------------------------------ */

const poolBuilds = new Map();

const REST_ID_RE = /^rest_[a-z0-9]+$/;

function providedRestaurantId(value) {
  const id = typeof value === "string" ? value.trim() : "";
  return REST_ID_RE.test(id) ? id : "";
}

/**
 * Legacy businesses were created before the storecode index existed. When one
 * resolves through its slug, write the missing index once so later lookups are
 * exact and stable store-code links keep working.
 */
async function backfillStoreCode(id) {
  const business = await getBusiness(id);
  const code = business?.storeCode;
  if (!code) return;
  if (await dbGet(`storecode/${code}`)) return;
  await dbSet(`storecode/${code}`, id);
}

/**
 * The business id a public write belongs to.
 *
 * The QR link carries `?b=<id>` and a brand link can carry
 * `?store=<storeCode>`; either one names the exact outlet. Only when neither is
 * present do we fall back to the slug in the URL (which may be a store code).
 * This is what keeps a PVG Pune rating out of the PVG Mumbai counter.
 */
async function resolvePublicRestId(req, slug, restaurantId) {
  const directId = providedRestaurantId(restaurantId);
  if (directId) return directId;
  const storeParam = String(req.query?.store ?? req.body?.store ?? "")
    .trim()
    .toLowerCase();
  if (storeParam) {
    // An explicit store is a promise: resolve code → slug (legacy docs may not
    // have a storecode index yet) → otherwise fail. Never log against a
    // different outlet of the same brand.
    const byCode =
      (await dbGetRetry(`storecode/${storeParam}`)) ||
      (await dbGetRetry(`slug/${storeParam}`));
    if (byCode) await backfillStoreCode(byCode);
    return byCode;
  }
  return (await dbGetRetry(`slug/${slug}`)) || (await dbGetRetry(`storecode/${slug}`));
}

/**
 * Resolve the store a public page is talking about.
 *
 * Priority: explicit `?store=<storeCode>` (lets one brand link name a single
 * outlet, e.g. PVG Pune vs PVG Mumbai) → the id in the QR link (`?b=`) → the
 * path slug or store code. A wrong city can never be picked silently because
 * the page always renders the store it actually resolved.
 */
async function resolvePublicBusiness(req) {
  const raw = String(req.query?.store || req.body?.store || "")
    .trim()
    .toLowerCase();
  if (raw) {
    // Same rule as above: a named store that no longer exists is a 404, never a
    // quiet fallback to another outlet of the same brand. Codes written before
    // the store model existed may only have a slug index, so check both.
    const id =
      (await dbGetRetry(`storecode/${raw}`)) || (await dbGetRetry(`slug/${raw}`));
    if (!id) return null;
    await backfillStoreCode(id);
    return getBusiness(id);
  }
  const fallbackId = providedRestaurantId(req.query?.b ?? req.body?.b);
  return (
    (await getBusinessBySlug(req.params.slug, fallbackId)) ||
    (fallbackId ? await getBusiness(fallbackId) : null)
  );
}

function hasTexts(texts) {
  return ["1", "2", "3", "4", "5"].some(
    (rating) => Array.isArray(texts?.[rating]) && texts[rating].length > 0
  );
}

app.get("/api/public/restaurant/:slug", async (req, res) => {
  if (req.params.slug === DEMO_SLUG) {
    res.json({
      restaurant: {
        ...publicBusinessView(DEMO_BUSINESS),
        googleUrl: DEMO_BUSINESS.googleUrl,
        reviewCategories: await publicCategoryLabels(DEMO_BUSINESS.type),
      },
      pool: DEMO_BUSINESS.review.texts,
      poolSource: "curated",
    });
    return;
  }

  // The `b` param carries the business id in every QR link. Blobs reads can lag
  // right after a business is created, so it acts as a fallback when the slug
  // mapping is not visible yet.
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.review) {
    res.status(404).json({ error: "This business does not have the review page enabled." });
    return;
  }

  let poolSource = business.review.poolSource;
  let texts = business.review.texts;
  if (!hasTexts(texts)) {
    // If a crowd scans at once, only let one request build the pool per
    // instance; the rest wait for the same promise instead of re-calling AI.
    let pending = poolBuilds.get(business.id);
    if (!pending) {
      pending = (async () => {
        const built = await buildReviewPool(business.name, business.address || "", business.type);
        const next = { ...built, generatedAt: new Date().toISOString() };
        await dbSet(`pool/${business.id}`, next);
        await seedReviewTexts(business.id, next);
        return next;
      })().finally(() => poolBuilds.delete(business.id));
      poolBuilds.set(business.id, pending);
    }
    const built = await pending;
    texts = built.byRating;
    poolSource = built.source;
  }

  const ratings = await publicRatings();
  res.json({
    restaurant: {
      ...publicBusinessView(business),
      googleUrl: business.review.googleUrl || business.googleUrl,
      rating: publicRating(ratingFor(ratings, business)),
      reviewCategories: await publicCategoryLabels(business.type),
    },
    pool: texts,
    poolSource: poolSource || "curated",
  });
});

/**
 * Topic-filtered drafts. The public review page loads the neutral pool once and
 * calls this only when the guest taps a filter chip (Food, Service, Hygiene …),
 * so the first paint stays light and each topic is generated in a few ms.
 */
app.get("/api/public/review-texts/:slug", async (req, res) => {
  const requested = String(req.query.category || "").trim().slice(0, 40);
  if (!requested) {
    res.status(400).json({ error: "Pick a review category." });
    return;
  }

  if (req.params.slug === DEMO_SLUG) {
    const label = await knownCategory(DEMO_BUSINESS.type, requested);
    res.json({
      category: label,
      pool:
        label === ALL_CATEGORY
          ? DEMO_BUSINESS.review.texts
          : categoryPool(DEMO_BUSINESS.name, label),
    });
    return;
  }

  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules?.review) {
    res.status(404).json({ error: "This business does not have the review page enabled." });
    return;
  }

  // Anything that is not one of this business type's active labels is folded
  // back to "All", so a stale bookmarked chip can never inject free text.
  const label = await knownCategory(business.type, requested);
  res.json({
    category: label,
    pool:
      label === ALL_CATEGORY
        ? business.review.texts
        : categoryPool(business.name, label),
  });
});

/* ------------------------------------------------------------------ */
/* Public: brands, stores, short QR codes, customers                   */
/* ------------------------------------------------------------------ */

function storeLinks(business) {
  return {
    review: storePageLink(business, "review"),
    menu: storePageLink(business, "menu"),
    queue: storePageLink(business, "queue"),
    brand: `/b/${encodeURIComponent(business.brandId)}`,
  };
}

/* ------------------------------------------------------------------ */
/* Public: ratings, search and rankings                                */
/* ------------------------------------------------------------------ */

const RATING_TTL_MS = 30_000;
let ratingSnapshot = { at: 0, rows: null };

/**
 * Public ratings come only from the star a guest actually tapped on a Silveri
 * review page (`rate` events). Private feedback stays private, and a scan or a
 * Google push is not an opinion, so neither is counted here.
 *
 * One listing of the event keys is enough — every dimension lives in the key —
 * and the result is cached briefly so a search box does not rescan on keystroke.
 */
async function publicRatings() {
  if (ratingSnapshot.rows && Date.now() - ratingSnapshot.at < RATING_TTL_MS) {
    return ratingSnapshot.rows;
  }
  const events = await readEvents();
  const rows = new Map();
  for (const event of events) {
    if (event.type !== "rate" || !event.rating) continue;
    const row =
      rows.get(event.restId) || {
        count: 0,
        sum: 0,
        byRating: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
      };
    row.count += 1;
    row.sum += event.rating;
    row.byRating[String(event.rating)] += 1;
    rows.set(event.restId, row);
  }
  ratingSnapshot = { at: Date.now(), rows };
  return rows;
}

/** Invalidate the rating cache after a new star so the page is never stale. */
function forgetRatings() {
  ratingSnapshot = { at: 0, rows: null };
}

function emptyRating() {
  return { count: 0, avg: null, sum: 0, byRating: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 } };
}

function ratingOf(rows, restId) {
  const row = rows.get(restId);
  if (!row || !row.count) return emptyRating();
  return {
    count: row.count,
    avg: Math.round((row.sum / row.count) * 10) / 10,
    sum: row.sum,
    byRating: row.byRating,
  };
}

/**
 * The score a store shows, real stars first.
 *
 * A demo store may carry a sample score, but it is only used while no guest has
 * rated that outlet — one real star replaces it completely. Everything derived
 * from a sample is flagged `demo`, and the UI labels it, so a sample number can
 * never pass for guest opinion.
 */
function ratingFor(rows, doc) {
  const real = ratingOf(rows, doc?.id);
  if (real.count > 0) return real;
  const seed = normalizeDemoRating(doc?.demoRating);
  if (!seed) return real;
  return {
    count: seed.count,
    avg: seed.avg,
    sum: seed.avg * seed.count,
    byRating: { "1": 0, "2": 0, "3": 0, "4": 0, "5": 0 },
    demo: true,
  };
}

/** A brand's score is the combined score of every outlet, not an average of averages. */
function mergeRatings(list) {
  const total = emptyRating();
  let demo = false;
  for (const item of list) {
    if (!item || !item.count) continue;
    if (item.demo) demo = true;
    total.count += item.count;
    total.sum += item.sum;
    for (const key of ["1", "2", "3", "4", "5"]) {
      total.byRating[key] += item.byRating?.[key] || 0;
    }
  }
  total.avg = total.count ? Math.round((total.sum / total.count) * 10) / 10 : null;
  if (demo) total.demo = true;
  return total;
}

function publicRating(rating) {
  return {
    count: rating.count,
    avg: rating.avg,
    byRating: rating.byRating,
    demo: Boolean(rating.demo),
    label: !rating.count
      ? "No ratings yet"
      : rating.demo
        ? `Sample · ${rating.avg} (${rating.count})`
        : `${rating.avg} · ${rating.count} rating${rating.count === 1 ? "" : "s"}`,
  };
}

const SEARCH_SORTS = new Set(["rating", "reviews", "name"]);

function rankStores(stores, sort) {
  const sorted = [...stores];
  if (sort === "reviews") {
    sorted.sort(
      (a, b) =>
        b.rating.count - a.rating.count ||
        (b.rating.avg ?? 0) - (a.rating.avg ?? 0) ||
        a.name.localeCompare(b.name)
    );
  } else if (sort === "name") {
    sorted.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    // Best rated first, but an outlet with one 5★ does not outrank a 50-review
    // 4.8★: unrated stores stay at the bottom and count breaks ties.
    sorted.sort(
      (a, b) =>
        Number(b.rating.count > 0) - Number(a.rating.count > 0) ||
        (b.rating.avg ?? 0) - (a.rating.avg ?? 0) ||
        b.rating.count - a.rating.count ||
        a.name.localeCompare(b.name)
    );
  }
  return sorted;
}

/**
 * One search box for the whole directory: type a brand, an outlet, an area or a
 * city and get both levels back, the way a ticketing app shows a chain first
 * and then the screen.
 */
app.get("/api/public/search", async (req, res) => {
  const q = String(req.query.q ?? "").trim().slice(0, 80).toLowerCase();
  const sort = SEARCH_SORTS.has(String(req.query.sort)) ? String(req.query.sort) : "rating";
  const limit = Math.min(Math.max(Number(req.query.limit) || 40, 1), 100);

  const [allBusinesses, ratings] = await Promise.all([listBusinesses(), publicRatings()]);
  const businesses = allBusinesses.filter((doc) => !publicUnavailableError(doc));

  const stores = businesses.map((doc) => ({
    ...publicStore(doc),
    links: storeLinks(doc),
    rating: ratingFor(ratings, doc),
  }));

  const PRODUCT_LABELS = { review: "QR Review", menu: "Digital Menu", queue: "Waiting Queue", rewards: "Digital Reward" };
  const fields = (store) => [
    store.name,
    store.brandName,
    store.brandId,
    store.storeCode,
    store.storeNumber,
    store.area,
    store.city,
    store.address,
    // Let customers find businesses by the products they offer
    ...Object.entries(store.modules || {}).flatMap(([key, enabled]) =>
      enabled ? PRODUCT_LABELS[key] : []
    ),
  ];
  const matches = (store) =>
    !q || fields(store).some((value) => String(value || "").toLowerCase().includes(q));

  const hitStores = stores.filter(matches);

  const brandMap = new Map();
  for (const store of stores) {
    const entry =
      brandMap.get(store.brandId) || {
        id: store.brandId,
        name: store.brandName || store.name,
        stores: [],
      };
    entry.stores.push(store);
    brandMap.set(store.brandId, entry);
  }

  const brands = [...brandMap.values()]
    .filter((brand) =>
      q
        ? brand.name.toLowerCase().includes(q) || brand.stores.some((store) => matches(store))
        : true
    )
    .map((brand) => {
      const rating = mergeRatings(brand.stores.map((store) => store.rating));
      return {
        id: brand.id,
        name: brand.name,
        storeCount: brand.stores.length,
        cities: [...new Set(brand.stores.map((store) => store.city).filter(Boolean))].slice(0, 6),
        rating: publicRating(rating),
      };
    })
    .sort(
      (a, b) =>
        Number(b.rating.count > 0) - Number(a.rating.count > 0) ||
        (b.rating.avg ?? 0) - (a.rating.avg ?? 0) ||
        b.storeCount - a.storeCount ||
        a.name.localeCompare(b.name)
    );

  const ranked = rankStores(hitStores, sort).slice(0, limit);

  res.json({
    query: q,
    sort,
    totals: {
      brands: brands.length,
      stores: hitStores.length,
      rated: hitStores.filter((store) => store.rating.count > 0).length,
    },
    brands: brands.slice(0, limit),
    stores: ranked.map((store) => ({ ...store, rating: publicRating(store.rating) })),
  });
});

app.get("/api/public/resolve/:code", async (req, res) => {
  const raw = String(req.params.code || "").trim();
  const code = raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
  if (!code) {
    res.status(400).json({ error: "Missing code." });
    return;
  }
  const map = await dbGet(`x/${code}`);
  if (!map) {
    // Not a short code: treat it as a store code so printed text links work too.
    const id = await dbGet(`storecode/${raw.toLowerCase()}`);
    const business = id ? await getBusiness(id) : null;
    if (!business) {
      res.status(404).json({ error: "This code is not active." });
      return;
    }
    if (sendPublicUnavailable(res, business)) return;
    res.json({
      code: raw,
      purpose: "store",
      store: publicStore(business),
      url: storePageLink(business, "review"),
      links: storeLinks(business),
    });
    return;
  }
  const business = await getBusiness(map.businessId);
  if (!business) {
    res.status(404).json({ error: "This QR code points to a removed store." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  const purpose = map.purpose === "menu" || map.purpose === "queue" ? map.purpose : "review";
  res.json({
    code,
    purpose,
    qrId: map.qrId,
    store: publicStore(business),
    url: storePageLink(business, purpose, map.qrId),
    links: storeLinks(business),
  });
});

app.get("/api/public/store/:code", async (req, res) => {
  const raw = String(req.params.code || "").trim().toLowerCase();
  if (!raw) {
    res.status(400).json({ error: "Missing store code." });
    return;
  }
  const id =
    (await dbGet(`storecode/${raw}`)) ||
    (await dbGet(`slug/${raw}`)) ||
    (raw === DEMO_SLUG ? DEMO_BUSINESS.id : "");
  const business =
    raw === DEMO_SLUG ? DEMO_BUSINESS : id ? await getBusiness(id) : null;
  if (!business) {
    res.status(404).json({ error: "Store not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  res.json({
    store: {
      ...publicStore(business),
      rating: publicRating(ratingFor(await publicRatings(), business)),
    },
    links: storeLinks(business),
  });
});

app.get("/api/public/brand/:brandId", async (req, res) => {
  const brandId = slugify(req.params.brandId);
  const [brand, stores, ratings] = await Promise.all([
    getBrand(brandId),
    listBrandStores(brandId),
    publicRatings(),
  ]);
  // Disabled, pending and expired stores disappear from brand discovery.
  const liveStores = stores.filter((doc) => !publicUnavailableError(doc));
  if (!brand && liveStores.length === 0) {
    res.status(404).json({ error: "Brand not found." });
    return;
  }
  const scores = liveStores.map((doc) => ratingFor(ratings, doc));
  const rows = liveStores.map((doc, index) => ({
    ...publicStore(doc),
    links: storeLinks(doc),
    rating: publicRating(scores[index]),
  }));
  res.json({
    brand: {
      ...(brand || { id: brandId, name: stores[0].brandName }),
      storeCount: rows.length,
      cities: [...new Set(rows.map((row) => row.city).filter(Boolean))].slice(0, 6),
      rating: publicRating(mergeRatings(scores)),
    },
    stores: rows,
  });
});

app.get("/api/public/sitemap.xml", async (_req, res) => {
  const xml = await buildSitemap();
  res
    .status(200)
    .set("Content-Type", "application/xml; charset=utf-8")
    .set("Cache-Control", "public, max-age=600")
    .send(xml);
});

app.get("/api/public/brands", async (_req, res) => {
  const [allBusinesses, ratings] = await Promise.all([listBusinesses(), publicRatings()]);
  const businesses = allBusinesses.filter((doc) => !publicUnavailableError(doc));
  const map = new Map();
  for (const doc of businesses) {
    const entry = map.get(doc.brandId) || {
      id: doc.brandId,
      name: doc.brandName,
      stores: 0,
      city: doc.city || "",
      rating: emptyRating(),
    };
    entry.stores += 1;
    if (!entry.city && doc.city) entry.city = doc.city;
    const row = ratingFor(ratings, doc);
    entry.rating.count += row.count;
    entry.rating.sum += row.sum;
    for (const key of ["1", "2", "3", "4", "5"]) {
      entry.rating.byRating[key] += row.byRating[key] || 0;
    }
    map.set(doc.brandId, entry);
  }
  const brands = [...map.values()]
    .map((entry) => ({
      ...entry,
      rating: publicRating({
        ...entry.rating,
        avg: entry.rating.count
          ? Math.round((entry.rating.sum / entry.rating.count) * 10) / 10
          : null,
      }),
    }))
    .sort((a, b) => b.stores - a.stores);
  res.json({ brands });
});

const CUSTOMER_ID_RE = /^cust_[A-Za-z0-9]{8,40}$/;

/** Visit logs store the store reference; always prefer the store's current logo. */
async function visitWithLogo(visit, cache = new Map()) {
  if (!visit) return visit;
  const ref = visit.slug || visit.storeCode;
  if (!ref) return visit;
  let logo = cache.get(ref);
  if (logo === undefined) {
    try {
      const business = await getBusinessBySlug(ref);
      logo = business ? cleanLogoUrl(business.logo) || "" : visit.logo || "";
    } catch {
      logo = visit.logo || "";
    }
    cache.set(ref, logo);
  }
  return logo && logo !== visit.logo ? { ...visit, logo } : visit;
}

app.get("/api/public/customer/:id", async (req, res) => {
  const id = String(req.params.id || "").trim();
  if (!CUSTOMER_ID_RE.test(id)) {
    res.status(400).json({ error: "Invalid customer id." });
    return;
  }
  const keys = await dbList(`custlog/${id}/`);
  const visits = [];
  const logoCache = new Map();
  for (const key of keys.slice(-40)) {
    // eslint-disable-next-line no-await-in-loop
    const item = await dbGet(key);
    // eslint-disable-next-line no-await-in-loop
    if (item) visits.push(await visitWithLogo(item, logoCache));
  }
  visits.sort((a, b) => String(b.joinedAt).localeCompare(String(a.joinedAt)));
  res.json({ id, visits: visits.slice(0, 30) });
});

/* ------------------------------------------------------------------ */
/* Events / analytics                                                  */
/* ------------------------------------------------------------------ */

// Stored for dashboards only; omitted from activity tables and feeds.
const PAGE_VIEW_PRODUCT = { menu_view: "menu", queue_view: "queue", reward_view: "rewards" };
const TELEMETRY_EVENT_TYPES = new Set([...Object.keys(PAGE_VIEW_PRODUCT), "ease"]);

const eventSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  restaurantId: z.string().trim().max(60).optional().default(""),
  qrId: z.string().trim().max(80).optional().default(""),
  brandId: z.string().trim().max(64).optional().default(""),
  type: z.enum(["scan", "select", "push", "private", "rate", "order", "menu_view", "queue_view", "reward_view", "ease"]),
  rating: z.number().int().min(1).max(5).optional(),
  review: z.string().trim().max(600).optional().default(""),
  sessionId: z.string().trim().max(80).optional().default(""),
  deviceId: z.string().trim().max(80).optional().default(""),
  userAgent: z.string().trim().max(300).optional().default(""),
  clicked: z.boolean().optional().default(false),
  category: z.string().trim().max(40).optional().default(""),
});

app.post("/api/events", eventLimit, async (req, res) => {
  const parsed = eventSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Bad event." });
    return;
  }
  const {
    slug,
    restaurantId,
    qrId,
    brandId,
    type,
    rating,
    review,
    sessionId,
    deviceId,
    userAgent,
    clicked,
    category,
  } = parsed.data;
  // Demo scans must not land in a real business's analytics.
  if (isDemoRequest(slug, providedRestaurantId(restaurantId))) {
    res.status(201).json({ ok: true, demo: true });
    return;
  }
  // The id from the QR link (or an explicit ?store=code) lets us append the
  // event with no lookup at all, so a scan is never dropped because a read
  // lagged behind the business creation — and it lands on the right outlet.
  const restId = await resolvePublicRestId(req, slug, restaurantId);
  if (!restId) {
    res.status(404).json({ error: "Restaurant not found." });
    return;
  }
  const business = await getBusiness(restId);
  if (sendPublicUnavailable(res, business)) return;

  await recordEvent(restId, {
    type,
    rating: rating ?? null,
    qrId,
    brandId,
    review,
    sessionId,
    deviceId,
    ip: clientIp(req),
    userAgent: clientUserAgent(req) || userAgent,
    clicked,
    category,
  });
  if (type === "scan") {
    const qr = Array.isArray(business.qrs)
      ? business.qrs.find((item) => item.id === qrId || item.qrId === qrId)
      : null;
    await recordScan(restId, {
      qrId,
      product: qr?.purpose || "review",
      sessionId,
      deviceId,
      userAgent: clientUserAgent(req) || userAgent,
    });
  } else if (PAGE_VIEW_PRODUCT[type]) {
    await recordScan(restId, {
      qrId,
      product: PAGE_VIEW_PRODUCT[type],
      sessionId,
      deviceId,
      userAgent: clientUserAgent(req) || userAgent,
    });
    // Kept per device so a token can show when its guest opened the page.
    if (type === "queue_view" && deviceId) {
      await dbSet(queueScanKey(restId, deviceId), { at: new Date().toISOString() });
    }
  }

  // A fresh star must show up in the public rating immediately, not after the
  // cache window — the guest often reloads the page to check.
  if (type === "rate") forgetRatings();

  res.status(201).json({ ok: true });
});

/* ------------------------------------------------------------------ */
/* Private feedback                                                    */
/* ------------------------------------------------------------------ */

const feedbackSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  restaurantId: z.string().trim().max(60).optional().default(""),
  qrId: z.string().trim().max(80).optional().default(""),
  rating: z.number().int().min(1).max(5),
  message: z.string().trim().min(2, "Feedback is too short.").max(1200),
  consent: z.boolean().optional().default(false),
  sessionId: z.string().trim().max(80).optional().default(""),
  deviceId: z.string().trim().max(80).optional().default(""),
  userAgent: z.string().trim().max(300).optional().default(""),
  category: z.string().trim().max(40).optional().default(""),
});

app.post("/api/feedback", eventLimit, async (req, res) => {
  const parsed = feedbackSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Please write a little more feedback." });
    return;
  }
  const { slug, restaurantId, qrId, rating, message, consent, sessionId, deviceId, userAgent, category } =
    parsed.data;
  if (isDemoRequest(slug, providedRestaurantId(restaurantId))) {
    // Pretend success so the demo shows the thank-you popup without storing data.
    res.status(201).json({ ok: true, demo: true });
    return;
  }
  const restId = await resolvePublicRestId(req, slug, restaurantId);
  if (!restId) {
    res.status(404).json({ error: "Restaurant not found." });
    return;
  }
  const feedbackBusiness = await getBusiness(restId);
  if (sendPublicUnavailable(res, feedbackBusiness)) return;
  const ip = clientIp(req);
  const ua = clientUserAgent(req) || userAgent;

  const entry = {
    id: `fb_${randomBytes(6).toString("hex")}`,
    ts: new Date().toISOString(),
    rating,
    message,
    qrId: qrId || null,
    consent,
    ip,
    deviceId: deviceId || null,
    userAgent: ua,
    sessionId: sessionId || null,
    category: category || null,
  };

  await recordFeedback(restId, entry);
  await recordEvent(restId, {
    type: "private",
    rating,
    qrId,
    review: message,
    sessionId,
    deviceId,
    ip,
    userAgent: ua,
    clicked: true,
    category,
  });

  res.status(201).json({ ok: true, id: entry.id });
});

/* ------------------------------------------------------------------ */
/* Admin: entries + migration                                          */
/* ------------------------------------------------------------------ */

app.get("/api/admin/entries", requireAdmin, async (req, res) => {
  const scope = eventScopeFromQuery(req);
  const events = (await scopedEvents(scope)).filter(
    (event) => !TELEMETRY_EVENT_TYPES.has(event.type)
  );
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
  const entries = await readEventEntries(events, limit);
  res.json({ entries: entries.map(toRecent) });
});

/* ------------------------------------------------------------------ */
/* Users (visitors) — admin, owner and manual entries                  */
/* ------------------------------------------------------------------ */

const CUSTOMER_PREFIX = "customer/";

function customerKey(businessId, ts, id) {
  return `${CUSTOMER_PREFIX}${businessId}/${String(ts).padStart(15, "0")}~${id}`;
}

function phoneDigits(value) {
  const digits = String(value || "").replace(/[^\d]/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

async function listManualCustomers(businessId = "") {
  const prefix = businessId ? `${CUSTOMER_PREFIX}${businessId}/` : CUSTOMER_PREFIX;
  const keys = (await dbList(prefix)).sort().slice(-500);
  const customers = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (!value) continue;
    customers.push({ key, ...value });
  }
  return customers;
}

function manualCustomerRow(customer, business) {
  const ts = Number(customer.createdAtMs) || Date.parse(customer.createdAt) || 0;
  const place = [business?.area, business?.city].filter(Boolean).join(", ");
  return {
    id: customer.id,
    businessId: customer.businessId,
    businessName: business?.name || "Business",
    businessSlug: business?.storeCode || business?.slug || "",
    location: place,
    name: customer.name || "",
    phone: customer.phone || "",
    email: customer.email || "",
    note: customer.note || "",
    deviceId: "",
    ip: "",
    browser: "",
    platform: "",
    firstSeen: new Date(ts).toISOString(),
    lastSeen: new Date(ts).toISOString(),
    lastSeenMs: ts,
    scans: 0,
    selects: 0,
    reviews: 0,
    posted: 0,
    privateCount: 0,
    clicks: 0,
    sources: { qr: 0, direct: 0 },
    ratings: {},
    rating: null,
    reviewText: "",
    sessions: 0,
    orders: 0,
    known: true,
    manual: true,
    timeline: [],
  };
}

/**
 * Manual rows are people the counter added by hand. When the same phone already
 * has QR activity, the manual name/email/note is filled into that row instead of
 * creating a duplicate.
 */
function mergeManualCustomers(rows, customers, businesses) {
  const byId = new Map((businesses || []).map((business) => [business.id, business]));
  const byPhone = new Map();
  for (const row of rows) {
    const digits = phoneDigits(row.phone);
    if (digits) byPhone.set(`${row.businessId}|${digits}`, row);
  }

  for (const customer of customers) {
    const business = byId.get(customer.businessId) || null;
    if (!business) continue;
    const digits = phoneDigits(customer.phone);
    const match = digits ? byPhone.get(`${customer.businessId}|${digits}`) : null;
    if (match) {
      match.manualId = customer.id;
      match.manual = true;
      match.name = match.name || customer.name || "";
      match.phone = match.phone || customer.phone || "";
      match.email = match.email || customer.email || "";
      match.note = match.note || customer.note || "";
      match.known = Boolean(match.name || match.phone);
      continue;
    }
    const row = manualCustomerRow(customer, business);
    rows.push(row);
    if (digits) byPhone.set(`${row.businessId}|${digits}`, row);
  }

  return rows;
}

function daysAgoISO(days) {
  if (!days) return "";
  return new Date(Date.now() - days * 86400000).toISOString().slice(0, 10);
}

async function buildVisitorRows({
  restaurantId = "",
  from = "",
  to = "",
  business = null,
  retentionDays = 0,
} = {}) {
  const prefix = restaurantId ? restEventPrefix(restaurantId) : undefined;
  // Retention is the read window: older events stay on disk but are never shown.
  const since = from || daysAgoISO(retentionDays);
  const events = filterEventsByDate(await readEvents(prefix), since, to).filter(
    (event) => !TELEMETRY_EVENT_TYPES.has(event.type)
  );
  const hydrated = await readEventEntries(events, VISITOR_EVENT_CAP);
  const businesses = business
    ? [business]
    : restaurantId
      ? [await getBusiness(restaurantId)].filter(Boolean)
      : await listBusinesses();
  const queueByDevice = await readQueueCustomers(businesses.map((item) => item.id));
  const ordersMap = await ordersByDevice(businesses.map((item) => item.id));
  const rows = buildVisitorProfiles(hydrated, { businesses, queueByDevice, ordersByDevice: ordersMap });
  const customers = await listManualCustomers(restaurantId);
  const merged = mergeManualCustomers(rows, customers, businesses);
  return addProductCounts(merged, businesses, queueByDevice.entries || []);
}

/** At most this many reward records are read for one users list. */
const USER_REWARD_CAP = 400;

/**
 * Queue and reward registrations per person and business. People are matched by
 * mobile hash only; a shared phone or Wi-Fi address never joins two people.
 */
async function addProductCounts(rows, businesses, queueEntries) {
  const byId = new Map(businesses.map((business) => [business.id, business]));
  const people = new Map();
  const personOf = (businessId, mobileHash) => {
    const key = `${businessId}|${mobileHash}`;
    if (!people.has(key)) {
      people.set(key, { businessId, mobileHash, name: "", phone: "", customerId: "", queue: 0, rewards: 0, first: 0, last: 0 });
    }
    return people.get(key);
  };
  const seen = (person, ts) => {
    if (!ts) return;
    person.first = person.first ? Math.min(person.first, ts) : ts;
    person.last = Math.max(person.last, ts);
  };
  for (const entry of queueEntries) {
    const mobileHash = entry.mobileHash || (entry.phone ? customerPhoneHash(entry.phone) : "");
    if (!mobileHash) continue;
    const person = personOf(entry.businessId, mobileHash);
    person.queue += 1;
    person.name = person.name || entry.name || "";
    person.phone = person.phone || entry.phone || "";
    person.customerId = person.customerId || entry.customerId || "";
    seen(person, Number(entry.joinedAtMs) || Date.parse(entry.joinedAt) || 0);
  }
  const claimKeys = (
    await Promise.all(businesses.filter(rewardEnabled).map((row) => dbList(`${REWARD_CLAIM_PREFIX}${row.id}/`)))
  ).flat();
  const claims = await Promise.all(claimKeys.slice(-USER_REWARD_CAP).map((key) => dbGet(key)));
  for (const claim of claims) {
    if (!claim?.mobileHash || !byId.has(claim.businessId)) continue;
    const person = personOf(claim.businessId, claim.mobileHash);
    person.rewards += 1;
    person.phone = person.phone || claim.mobileMasked || "";
    person.customerId = person.customerId || claim.customerId || "";
    seen(person, Date.parse(claim.createdAt || claim.requestedAt) || 0);
  }

  const shown = new Set();
  for (const row of rows) {
    const mobileHash = row.phone ? customerPhoneHash(queuePhone(row.phone)) : "";
    const person = mobileHash ? people.get(`${row.businessId}|${mobileHash}`) : null;
    row.mobileHash = mobileHash;
    row.customerId = person?.customerId || "";
    row.queueCount = person?.queue || 0;
    row.rewardCount = person?.rewards || 0;
    if (person) shown.add(person);
  }
  for (const person of people.values()) {
    if (shown.has(person)) continue;
    const customer = person.customerId ? await dbGet(`${CUSTOMER_AUTH_PREFIX}${person.customerId}`) : null;
    rows.push({
      ...manualCustomerRow(
        {
          id: `usr_${createHash("sha256").update(`${person.businessId}|${person.mobileHash}`).digest("hex").slice(0, 16)}`,
          businessId: person.businessId,
          name: person.name || customer?.name || "",
          phone: person.phone,
          createdAtMs: person.last,
        },
        byId.get(person.businessId)
      ),
      firstSeen: new Date(person.first || Date.now()).toISOString(),
      manual: false,
      mobileHash: person.mobileHash,
      customerId: person.customerId,
      queueCount: person.queue,
      rewardCount: person.rewards,
    });
  }
  return rows;
}

/**
 * Filters and pagination all run on the same computed rows, so one short-lived
 * cache keeps a 1,200-event rebuild from repeating on every keystroke. It is
 * process-local, so a cold function simply recomputes.
 */
const visitorCache = new Map();
const VISITOR_CACHE_MS = 15000;

async function buildVisitorRowsCached(options = {}) {
  const key = `${options.restaurantId || "*"}|${options.from || ""}|${options.to || ""}|${options.retentionDays || 0}`;
  const hit = visitorCache.get(key);
  if (hit && Date.now() - hit.at < VISITOR_CACHE_MS) return hit.rows;
  const rows = await buildVisitorRows(options);
  visitorCache.set(key, { at: Date.now(), rows });
  if (visitorCache.size > 24) {
    const oldest = [...visitorCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) visitorCache.delete(oldest[0]);
  }
  return rows;
}

function visitorSummary(rows) {
  const summary = {
    visitors: rows.length,
    known: 0,
    scanned: 0,
    reviewed: 0,
    posted: 0,
    qr: 0,
    direct: 0,
    manual: 0,
    orders: 0,
    byBusiness: [],
  };
  const perBusiness = new Map();
  for (const row of rows) {
    if (row.known) summary.known += 1;
    if (row.scans > 0) summary.scanned += 1;
    if (row.reviews > 0) summary.reviewed += 1;
    if (row.posted > 0) summary.posted += 1;
    if (row.sources?.qr > 0) summary.qr += 1;
    if (row.sources?.direct > 0) summary.direct += 1;
    if (row.manual) summary.manual += 1;
    summary.orders += row.orders || 0;
    const key = row.businessId || "";
    if (key) {
      const entry = perBusiness.get(key) || {
        id: key,
        name: row.businessName || "Business",
        visitors: 0,
        reviewed: 0,
        orders: 0,
      };
      entry.visitors += 1;
      if (row.reviews > 0) entry.reviewed += 1;
      entry.orders += row.orders || 0;
      perBusiness.set(key, entry);
    }
  }
  summary.byBusiness = [...perBusiness.values()]
    .sort((a, b) => b.visitors - a.visitors)
    .slice(0, 20);
  return summary;
}

function sortVisitors(rows, sort) {
  const sorted = rows.slice();
  if (sort === "oldest") sorted.sort((a, b) => a.lastSeenMs - b.lastSeenMs);
  else if (sort === "name") {
    sorted.sort((a, b) => (a.name || "~").localeCompare(b.name || "~"));
  } else if (sort === "scans") sorted.sort((a, b) => b.scans - a.scans || b.lastSeenMs - a.lastSeenMs);
  else if (sort === "rating") {
    sorted.sort((a, b) => (b.rating || 0) - (a.rating || 0) || b.lastSeenMs - a.lastSeenMs);
  } else {
    sorted.sort((a, b) => b.lastSeenMs - a.lastSeenMs);
  }
  return sorted;
}

function visitorScopeFromQuery(req) {
  const restaurantId = providedRestaurantId(req.query.businessId || req.query.restaurantId) || "";
  return {
    restaurantId,
    from: typeof req.query.from === "string" ? req.query.from : "",
    to: typeof req.query.to === "string" ? req.query.to : "",
    search: typeof req.query.search === "string" ? req.query.search : "",
    source: typeof req.query.source === "string" ? req.query.source : "all",
    reviewed: typeof req.query.reviewed === "string" ? req.query.reviewed : "all",
    posted: typeof req.query.posted === "string" ? req.query.posted : "all",
    sort: typeof req.query.sort === "string" ? req.query.sort : "newest",
  };
}

function pageVisitors(rows, req) {
  const { page, pageSize } = visitorPageParams(req.query);
  const start = (page - 1) * pageSize;
  return {
    page,
    pageSize,
    total: rows.length,
    pages: Math.max(1, Math.ceil(rows.length / pageSize)),
    rows: rows.slice(start, start + pageSize),
  };
}

const manualUserSchema = z.object({
  businessId: z.string().trim().min(1, "Pick a business."),
  name: z.string().trim().min(1, "Enter a name.").max(80),
  phone: z.string().trim().max(24).optional().default(""),
  email: z.string().trim().max(160).optional().default(""),
  note: z.string().trim().max(300).optional().default(""),
});

app.get("/api/admin/users", requireAdmin, async (req, res) => {
  const scope = visitorScopeFromQuery(req);
  const settings = await readPlatformSettings();
  const rows = await buildVisitorRowsCached({
    ...scope,
    retentionDays: settings.effectiveRetentionDays,
  });
  const filtered = filterVisitors(rows, scope);
  const sorted = sortVisitors(filtered, scope.sort);
  const { rows: paged, ...meta } = pageVisitors(sorted, req);
  res.json({
    ...meta,
    summary: visitorSummary(filtered),
    retentionDays: settings.effectiveRetentionDays,
    queueLinkDays: QUEUE_LINK_DAYS,
    eventCap: VISITOR_EVENT_CAP,
    users: paged.map(({ timeline, mobileHash, ...row }) => row),
  });
});

app.get("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const restaurantId = providedRestaurantId(req.query.businessId) || "";
  const settings = await readPlatformSettings();
  const rows = await buildVisitorRowsCached({
    restaurantId,
    retentionDays: settings.effectiveRetentionDays,
  });
  const user = rows.find((row) => row.id === req.params.id);
  if (!user) {
    res.status(404).json({ error: "Customer not found in this period." });
    return;
  }
  const business = (await getBusiness(user.businessId)) ?? null;
  const { mobileHash: _mobileHash, ...safeUser } = user;
  res.json({
    user: safeUser,
    history: await customerHistory(user, settings.effectiveRetentionDays),
    business: business ? publicBusinessView(business) : null,
    retentionDays: settings.effectiveRetentionDays,
  });
});

const HISTORY_ACTIONS = {
  scan: ["Review", "Scanned QR"],
  rate: ["Review", "Gave rating"],
  select: ["Review", "Picked a review text"],
  push: ["Review", "Posted to Google"],
  private: ["Review", "Sent private feedback"],
};

/**
 * Everything one customer did, newest first. Other businesses are included only
 * when the verified customer id or the mobile number is the same.
 */
async function customerHistory(user, retentionDays) {
  const samePerson = user.mobileHash
    ? (await buildVisitorRowsCached({ retentionDays })).filter((row) => row.mobileHash === user.mobileHash)
    : [user];
  if (!samePerson.some((row) => row.id === user.id)) samePerson.push(user);
  const rows = [];
  for (const row of samePerson) {
    for (const event of row.timeline || []) {
      const [product, action] = HISTORY_ACTIONS[event.type] || ["Review", event.type];
      rows.push({
        at: event.ts,
        businessId: row.businessId,
        businessName: row.businessName,
        product,
        action,
        result: [event.rating ? `${event.rating}★` : "", event.review || ""].filter(Boolean).join(" · "),
      });
    }
  }

  // Guests added by the staff have no login, so their tokens are not in custlog.
  if (user.mobileHash) {
    const names = new Map((await listBusinesses()).map((row) => [row.id, row.name]));
    for (const entry of (await readQueueCustomers([...names.keys()])).entries) {
      if (entry.customerId || !entry.phone || customerPhoneHash(queuePhone(entry.phone)) !== user.mobileHash) continue;
      rows.push({
        at: entry.joinedAt || new Date(Number(entry.joinedAtMs) || 0).toISOString(),
        businessId: entry.businessId,
        businessName: names.get(entry.businessId) || "Business",
        product: "Queue",
        action: "Got a queue token",
        result: `Token ${entry.token} · ${queueHistoryResult(entry.status)}`,
      });
    }
  }

  const customerId =
    user.customerId ||
    (user.mobileHash ? (await dbGet(`${CUSTOMER_PHONE_PREFIX}${user.mobileHash}`))?.id : "") ||
    "";
  if (customerId) {
    const businesses = await listBusinesses();
    const byCode = new Map(businesses.flatMap((row) => [[row.storeCode, row], [row.slug, row], [row.id, row]]));
    const visits = await Promise.all(
      (await dbList(`custlog/${customerId}/`)).slice(-200).map((key) => dbGet(key))
    );
    for (const visit of visits.filter(Boolean)) {
      const business = byCode.get(visit.businessId) || byCode.get(visit.storeCode) || byCode.get(visit.slug);
      rows.push({
        at: visit.joinedAt,
        businessId: business?.id || "",
        businessName: business?.name || visit.name || "Business",
        product: "Queue",
        action: "Got a queue token",
        result: `Token ${visit.token} · ${queueHistoryResult(visit.status)}`,
      });
    }
    const refs = await Promise.all(
      (await dbList(`${REWARD_CUSTOMER_CLAIM_PREFIX}${customerId}/`)).slice(-200).map((key) => dbGet(key))
    );
    const claims = await Promise.all(
      refs.filter(Boolean).map((ref) => dbGet(`${REWARD_CLAIM_PREFIX}${ref.businessId}/${ref.claimId || ref.id}`))
    );
    for (const claim of claims.filter(Boolean)) {
      rows.push({
        at: claim.createdAt || claim.requestedAt,
        businessId: claim.businessId,
        businessName: byCode.get(claim.businessId)?.name || "Business",
        product: "Reward",
        action: "Asked for a reward",
        result: `${claim.points} points · ${
          { approved: "Approved", rejected: "Rejected" }[claim.status] || "Waiting for approval"
        }`,
      });
    }
  }
  return rows.sort((a, b) => String(b.at).localeCompare(String(a.at)));
}

function queueHistoryResult(status) {
  if (status === "visited" || status === "done") return "Visited";
  if (status === "no_show" || status === "skipped") return "Not visited";
  if (status === "cancelled") return "Cancelled";
  return status === "notified" || status === "serving" ? "Called" : "Waiting";
}

app.use("/api/admin/users", (req, res, next) => {
  if (req.method !== "GET" && !adminPayload(req) && ownerPayload(req)) {
    res.status(403).json({ error: "Users can only be added, edited or deleted by the Silveri Connect admin." });
    return;
  }
  next();
});

app.post("/api/admin/users", requireAdmin, async (req, res) => {
  const parsed = manualUserSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Check the details." });
    return;
  }
  const business = await getBusiness(parsed.data.businessId);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  const ts = Date.now();
  const id = `man_${randomBytes(6).toString("hex")}`;
  const record = {
    id,
    businessId: business.id,
    name: parsed.data.name,
    phone: phoneDigits(parsed.data.phone),
    email: parsed.data.email,
    note: parsed.data.note,
    createdAt: new Date(ts).toISOString(),
    createdAtMs: ts,
  };
  await dbSet(customerKey(business.id, ts, id), record);
  visitorCache.clear();
  res.status(201).json({ user: manualCustomerRow(record, business) });
});

async function findManualCustomer(businessId, id) {
  if (!businessId || !id) return null;
  const keys = await dbList(`${CUSTOMER_PREFIX}${businessId}/`);
  const key = keys.find((item) => item.endsWith(`~${id}`));
  if (!key) return null;
  return { key, value: await dbGet(key) };
}

app.patch("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const businessId = typeof req.body?.businessId === "string" ? req.body.businessId.trim() : "";
  const found = await findManualCustomer(businessId, req.params.id);
  if (!found?.value) {
    res.status(404).json({ error: "Only manually added customers can be edited." });
    return;
  }
  const next = { ...found.value };
  for (const field of ["name", "email", "note"]) {
    if (typeof req.body?.[field] === "string") next[field] = req.body[field].trim().slice(0, 300);
  }
  if (typeof req.body?.phone === "string") next.phone = phoneDigits(req.body.phone);
  await dbSet(found.key, next);
  visitorCache.clear();
  const business = await getBusiness(businessId);
  res.json({ user: manualCustomerRow(next, business) });
});

app.delete("/api/admin/users/:id", requireAdmin, async (req, res) => {
  const businessId = providedRestaurantId(req.query.businessId) || "";
  const found = await findManualCustomer(businessId, req.params.id);
  if (!found?.key) {
    res.status(404).json({ error: "Only manually added customers can be deleted." });
    return;
  }
  await dbDel(found.key);
  visitorCache.clear();
  res.json({ ok: true });
});

/* Owner customer list: their own business only. Owners see network/device info
 * (IP, device, browser/platform) for their own visitors plus counts, so a scan
 * without a review is still answerable. Raw session keys stay server-side. */
app.get("/api/owner/users", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const scope = visitorScopeFromQuery(req);
  const settings = await readPlatformSettings();
  const rows = await buildVisitorRowsCached({
    restaurantId: business.id,
    business,
    retentionDays: settings.effectiveRetentionDays,
  });
  const filtered = filterVisitors(rows, scope);
  const sorted = sortVisitors(filtered, scope.sort);
  const { rows: paged, ...meta } = pageVisitors(sorted, req);
  res.json({
    ...meta,
    summary: visitorSummary(filtered),
    users: paged.map((row) => {
      const { key: _key, sessions, timeline: _timeline, mobileHash: _hash, customerId: _customer, ...rest } = row;
      void _hash;
      void _customer;
      void _key;
      void _timeline;
      return { ...rest, sessions: Number(sessions) || 0, timeline: [], manual: Boolean(row.manual) };
    }),
  });
});

/* ------------------------------------------------------------------ */
/* Admin: review categories                                            */
/* ------------------------------------------------------------------ */

/* Owner-safe review list: actual customer reviews for this business only. */
app.get("/api/owner/reviews", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const from = typeof req.query.from === "string" ? req.query.from.slice(0, 10) : "";
  const to = typeof req.query.to === "string" ? req.query.to.slice(0, 10) : "";
  const category = typeof req.query.category === "string" ? req.query.category : "all";
  const rating = Number(req.query.rating) || 0;
  const posted = typeof req.query.posted === "string" ? req.query.posted : "all";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const sort = ["newest", "oldest", "rating"].includes(String(req.query.sort)) ? String(req.query.sort) : "newest";
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 20));

  const rows = (await buildReviewRows()).filter((row) => row.businessId === business.id);
  const filtered = rows.filter((row) => {
    const day = String(row.ts || "").slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (category !== "all" && row.category !== category) return false;
    if (rating && row.rating !== rating) return false;
    if (posted === "yes" && !row.posted) return false;
    if (posted === "no" && row.posted) return false;
    if (search) {
      const hay = [row.customerName, row.customerPhone, row.review, row.category].join(" ").toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "oldest") return a.ts.localeCompare(b.ts);
    if (sort === "rating") return (b.rating || 0) - (a.rating || 0) || b.ts.localeCompare(a.ts);
    return b.ts.localeCompare(a.ts);
  });

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * pageSize;
  const categories = [...new Set(rows.map((row) => row.category))].filter((item) => item !== ALL_CATEGORY).sort((a, b) => a.localeCompare(b));

  res.json({
    page: safePage, pageSize, pages, total,
    summary: reviewSummary(filtered),
    categories,
    rows: filtered.slice(start, start + pageSize).map((row) => ({
      id: row.id, ts: row.ts, category: row.category, rating: row.rating,
      review: row.review, posted: row.posted, scanned: row.scanned, scans: row.scans,
      clicks: row.clicks ?? 0, ip: row.ip || "", deviceId: row.deviceId || "",
      browser: row.browser || "", platform: row.platform || "", qrId: row.qrId || "",
      customerName: row.customerName || "", customerPhone: row.customerPhone || "",
    })),
  });
});

app.get("/api/admin/review-categories", requireAdmin, async (req, res) => {
  const type = categoryType(req.query.type);
  const doc = await ensureCategories(type);
  res.json({ type, types: CATEGORY_TYPES, all: ALL_CATEGORY, categories: doc.items });
});

const categoryCreateSchema = z.object({
  type: z.string().trim().max(20).optional().default("restaurant"),
  label: z.string().trim().min(1, "Enter a category name.").max(40),
});

const categoryUpdateSchema = z.object({
  type: z.string().trim().max(20).optional().default("restaurant"),
  label: z.string().trim().min(1).max(40).optional(),
  active: z.boolean().optional(),
});

app.post("/api/admin/review-categories", requireAdmin, async (req, res) => {
  const parsed = categoryCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Check the category name." });
    return;
  }
  try {
    const before = await listCategories(parsed.data.type);
    const doc = await addCategory(parsed.data.type, parsed.data.label);
    await logActivity({
      type: "review_category_add",
      actorId: req.adminPayload?.email || "admin",
      actorRole: "admin",
      message: `Review category added: ${parsed.data.label} (${parsed.data.type})`,
      meta: { changes: categoryChanges(before, doc.items) },
    });
    res.status(201).json({ type: doc.type, categories: doc.items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not add the category." });
  }
});

app.patch("/api/admin/review-categories/:id", requireAdmin, async (req, res) => {
  const parsed = categoryUpdateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || "Check the category." });
    return;
  }
  try {
    const before = await listCategories(parsed.data.type);
    const doc = await updateCategory(parsed.data.type, req.params.id, parsed.data);
    await logActivity({
      type: "review_category_update",
      actorId: req.adminPayload?.email || "admin",
      actorRole: "admin",
      message: `Review category updated (${parsed.data.type})`,
      meta: { changes: categoryChanges(before, doc.items) },
    });
    res.json({ type: doc.type, categories: doc.items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not update the category." });
  }
});

app.delete("/api/admin/review-categories/:id", requireAdmin, async (req, res) => {
  try {
    const before = await listCategories(req.query.type);
    const doc = await deleteCategory(req.query.type, req.params.id);
    await logActivity({
      type: "review_category_delete",
      actorId: req.adminPayload?.email || "admin",
      actorRole: "admin",
      message: `Review category deleted (${String(req.query.type || "")})`,
      meta: { changes: categoryChanges(before, doc.items) },
    });
    res.json({ type: doc.type, categories: doc.items });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : "Could not delete the category." });
  }
});

/* ------------------------------------------------------------------ */
/* Admin: reviews across businesses                                    */
/* ------------------------------------------------------------------ */

const REVIEW_TYPES = new Set(["select", "push", "private"]);
let reviewCache = { at: 0, rows: [] };
const REVIEW_CACHE_MS = 15000;

async function buildReviewRows() {
  if (reviewCache.at && Date.now() - reviewCache.at < REVIEW_CACHE_MS) return reviewCache.rows;

  const events = await readEvents();
  const hydrated = await readEventEntries(events, VISITOR_EVENT_CAP);
  const businesses = await listBusinesses();
  const byBusiness = new Map(businesses.map((item) => [item.id, item]));
  const visitors = await buildVisitorRowsCached({});
  const byDevice = new Map();
  for (const visitor of visitors) {
    if (visitor.deviceId) byDevice.set(visitor.deviceId, visitor);
  }
  // Counted per business: a scan at one shop says nothing about another.
  const scansByDevice = new Map();
  const postsByDevice = new Map();
  const visitKey = (event) => `${event.restId}|${event.deviceId}`;
  const bump = (map, event) => map.set(visitKey(event), (map.get(visitKey(event)) || 0) + 1);
  for (const event of hydrated) {
    if (event.type === "scan" && event.deviceId) {
      bump(scansByDevice, event);
    } else if (event.type === "push" && event.clicked && event.deviceId) {
      bump(postsByDevice, event);
    }
  }

  const rows = hydrated
    .filter((event) => REVIEW_TYPES.has(event.type))
    .map((event) => {
      const business = byBusiness.get(event.restId);
      const visitor = event.deviceId ? byDevice.get(event.deviceId) : null;
      const ua = String(event.userAgent || "");
      return {
        id: event.key,
        ts: new Date(event.ts).toISOString(),
        type: event.type,
        businessId: event.restId,
        businessName: business?.name || "Business",
        category: event.category || ALL_CATEGORY,
        rating: event.rating ?? null,
        review: event.review || "",
        posted: event.type === "push" && Boolean(event.clicked),
        scanned: Boolean(event.deviceId && scansByDevice.get(visitKey(event))),
        scans: event.deviceId ? scansByDevice.get(visitKey(event)) || 0 : 0,
        posts: event.deviceId ? postsByDevice.get(visitKey(event)) || 0 : 0,
        clicks: event.clicked ? 1 : 0,
        customerName: visitor?.name || "",
        customerPhone: visitor?.phone || "",
        deviceId: event.deviceId || "",
        ip: event.ip || "",
        browser: browserOf(ua),
        platform: platformOf(ua),
        qrId: event.qrId || "",
      };
    });

  reviewCache = { at: Date.now(), rows };
  return rows;
}

function reviewSummary(rows) {
  const rated = rows.filter((row) => typeof row.rating === "number");
  const total = rows.length;
  const average = rated.length
    ? rated.reduce((sum, row) => sum + row.rating, 0) / rated.length
    : 0;
  return {
    total,
    rated: rated.length,
    average,
    posted: rows.filter((row) => row.posted).length,
    scanned: rows.filter((row) => row.scanned).length,
    withText: rows.filter((row) => row.review).length,
    categories: new Set(rows.map((row) => row.category).filter((item) => item !== ALL_CATEGORY)).size,
    businesses: new Set(rows.map((row) => row.businessId).filter(Boolean)).size,
  };
}

app.get("/api/admin/reviews", requireAdmin, async (req, res) => {
  const businessId = typeof req.query.businessId === "string" ? req.query.businessId : "";
  const from = typeof req.query.from === "string" ? req.query.from.slice(0, 10) : "";
  const to = typeof req.query.to === "string" ? req.query.to.slice(0, 10) : "";
  const category = typeof req.query.category === "string" ? req.query.category : "all";
  const rating = Number(req.query.rating) || 0;
  const posted = typeof req.query.posted === "string" ? req.query.posted : "all";
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const sort = ["newest", "oldest", "rating"].includes(String(req.query.sort))
    ? String(req.query.sort)
    : "newest";
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 20));

  const rows = await buildReviewRows();
  const filtered = rows.filter((row) => {
    if (businessId && row.businessId !== businessId) return false;
    const day = String(row.ts || "").slice(0, 10);
    if (from && day < from) return false;
    if (to && day > to) return false;
    if (category !== "all" && row.category !== category) return false;
    if (rating && row.rating !== rating) return false;
    if (posted === "yes" && !row.posted) return false;
    if (posted === "no" && row.posted) return false;
    if (search) {
      const haystack = [
        row.businessName,
        row.customerName,
        row.customerPhone,
        row.review,
        row.category,
      ]
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(search)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    if (sort === "oldest") return a.ts.localeCompare(b.ts);
    if (sort === "rating") return (b.rating || 0) - (a.rating || 0) || b.ts.localeCompare(a.ts);
    return b.ts.localeCompare(a.ts);
  });

  const total = filtered.length;
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * pageSize;
  const categories = [...new Set(rows.map((row) => row.category))]
    .filter((item) => item !== ALL_CATEGORY)
    .sort((a, b) => a.localeCompare(b));

  res.json({
    page: safePage,
    pageSize,
    pages,
    total,
    summary: reviewSummary(filtered),
    categories,
    rows: filtered.slice(start, start + pageSize),
  });
});

app.post("/api/admin/migrate", requireAdmin, async (_req, res) => {
  const result = await migrateAllBusinesses();
  res.json({ ok: true, ...result, schemaVersion: 3 });
});

/** Manual trigger for the same job the Netlify schedule runs daily. */
app.post("/api/admin/expire-subscriptions", requireAdmin, async (req, res) => {
  const dryRun = req.body?.dryRun === true;
  const result = await expireSubscriptions({ actorId: "admin", dryRun });
  if (!dryRun) result.reminders = await sendExpiryReminders({ actorId: "admin" });
  if (!dryRun && result.expired > 0) {
    await logActivity({
      type: "expiry_job",
      actorId: "admin",
      actorRole: "admin",
      message: `Expiry job marked ${result.expired} subscription(s) expired`,
      meta: { ...result },
    });
  }
  res.json({ ok: true, ...result });
});

/**
 * Every key in the store, in stable pages, for the local mirror.
 *
 * Admin-only and read-only. The mirror script writes these into a real SQLite
 * file on the operator's machine, so "everything the app saved" also exists
 * locally — without pretending a serverless function can keep a local file.
 */
app.get("/api/admin/export", requireAdmin, async (req, res) => {
  const prefix = typeof req.query.prefix === "string" ? req.query.prefix.slice(0, 80) : "";
  const limit = Math.min(Math.max(Number(req.query.limit) || 500, 1), 2000);
  const cursor = Math.max(Number(req.query.cursor) || 0, 0);

  const keys = (await dbList(prefix)).sort();
  const page = keys.slice(cursor, cursor + limit);

  const items = [];
  for (const key of page) {
    // One read per key keeps a slow or failing value from taking down the page.
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (value !== null && value !== undefined) items.push({ key, value });
  }

  const nextCursor = cursor + limit < keys.length ? cursor + limit : null;
  res.json({
    exportedAt: new Date().toISOString(),
    driver: storageDriver(),
    prefix,
    total: keys.length,
    cursor,
    nextCursor,
    items,
  });
});

/* ------------------------------------------------------------------ */
/* Public: digital menu                                                */
/* ------------------------------------------------------------------ */


function publicUnavailableError(business) {
  if (!business) return "Store not found.";
  if (["pending", "rejected", "disabled", "expired"].includes(business.status)) {
    return "This service is currently unavailable.";
  }
  if (business.subscription?.status === "expired") {
    return "This service is currently unavailable.";
  }
  return "";
}

function sendPublicUnavailable(res, business) {
  const error = publicUnavailableError(business);
  if (!error) return false;
  res.status(403).json({ error, unavailable: true });
  return true;
}
function publicBusinessView(business) {
  return {
    ...publicStore(business),
    type: business.type,
  };
}

function activeMenuSections(business) {
  return (business.menu?.sections ?? [])
    .map((section) => ({
      ...section,
      items: (section.items ?? []).filter((item) => item.active !== false),
    }))
    .filter((section) => section.active !== false && section.items.length > 0);
}

app.get("/api/public/menu/:slug", async (req, res) => {
  if (req.params.slug === DEMO_SLUG) {
    res.json({
      restaurant: publicBusinessView(DEMO_BUSINESS),
      sections: activeMenuSections(DEMO_BUSINESS),
    });
    return;
  }
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.menu) {
    res.status(404).json({ error: "This business does not have a digital menu." });
    return;
  }
  res.json({
    restaurant: publicBusinessView(business),
    sections: activeMenuSections(business),
  });
});

/* ------------------------------------------------------------------ */
/* Media (menu photos)                                                 */
/* ------------------------------------------------------------------ */

const MEDIA_DATA_RE = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/;

app.get(["/api/media/:id", "/api/media2/:id"], async (req, res) => {
  const id = String(req.params.id || "");
  if (!/^img_[a-z0-9]{6,40}$/.test(id)) {
    res.status(404).json({ error: "Not found." });
    return;
  }
  const media = await dbGetRetry(`media/${id}`, 2, 80);
  if (!media || typeof media.data !== "string") {
    res.status(404).json({ error: "Not found." });
    return;
  }
  res.set("Content-Type", media.type || "image/jpeg");
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  res.send(Buffer.from(media.data, "base64"));
});

/* ------------------------------------------------------------------ */
/* Owner: menu management                                              */
/* ------------------------------------------------------------------ */

function cleanId(value, prefix) {
  const raw = typeof value === "string" ? value.trim() : "";
  return /^[A-Za-z0-9_-]{1,40}$/.test(raw) ? raw : `${prefix}_${randomBytes(4).toString("hex")}`;
}

function cleanStr(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function sanitizeMenuSections(input) {
  if (!Array.isArray(input)) return [];
  return input.slice(0, 25).map((section, si) => ({
    id: cleanId(section?.id, "sec"),
    name: cleanStr(section?.name, 60) || `Section ${si + 1}`,
    active: section?.active !== false,
    items: (Array.isArray(section?.items) ? section.items : [])
      .slice(0, 100)
      .map((item) => ({
        id: cleanId(item?.id, "itm"),
        name: cleanStr(item?.name, 90),
        price: cleanStr(item?.price, 24),
        description: cleanStr(item?.description, 280),
        image: cleanLogoUrl(item?.image) || null,
        diet: item?.diet === "nonveg" ? "nonveg" : item?.diet === "veg" ? "veg" : "",
        active: item?.active !== false,
        outOfStock: item?.outOfStock === true,
      }))
      .filter((item) => item.name.length > 0),
  }));
}

app.get("/api/owner/menu", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  res.json({
    restaurant: publicBusinessView(business),
    sections: business.menu?.sections ?? [],
    updatedAt: business.menu?.updatedAt ?? null,
  });
});

app.put("/api/owner/menu", requireEntitlement("menu", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const sections = sanitizeMenuSections(req.body?.sections);
  const updated = await saveBusiness({
    ...business,
    menu: { sections, updatedAt: new Date().toISOString() },
  });
  await logActivity({
    type: "menu_save",
    businessId: business.id,
    actorId: business.owner?.email || "owner",
    actorRole: "owner",
    message: `Menu published: ${sections.length} section${sections.length === 1 ? "" : "s"}`,
    meta: { sections: sections.length, changes: menuChanges(business.menu?.sections, updated.menu.sections) },
  });
  res.json({
    restaurant: publicBusinessView(updated),
    sections: updated.menu.sections,
    updatedAt: updated.menu.updatedAt,
  });
});

app.post(
  "/api/owner/menu/image",
  express.json({ limit: "3mb" }),
  requireEntitlement("menu", "manage"),
  async (req, res) => {
    const business = await resolveOwnerBusiness(req);
    if (!business) {
      res.status(401).json({ error: "Missing or invalid access token." });
      return;
    }
    const dataUrl = typeof req.body?.dataUrl === "string" ? req.body.dataUrl : "";
    const match = MEDIA_DATA_RE.exec(dataUrl);
    if (!match) {
      res.status(400).json({ error: "Upload a PNG, JPG or WebP image." });
      return;
    }
    const [, type, data] = match;
    if (data.length > 900_000) {
      res.status(413).json({ error: "Image is still too large. Try a smaller photo." });
      return;
    }
    const id = `img_${randomBytes(6).toString("hex")}`;
    await dbSet(`media/${id}`, { type, data, businessId: business.id, ts: Date.now() });
    await logActivity({
      type: "menu_image",
      businessId: business.id,
      actorId: business.owner?.email || "owner",
      actorRole: "owner",
      message: "Menu image uploaded",
      meta: { type },
    });
    res.status(201).json({ url: `/api/media2/${id}` });
  }
);

/* ------------------------------------------------------------------ */
/* Menu orders (public capture, owner fulfilment)                      */
/* ------------------------------------------------------------------ */

const ORDER_PREFIX = "order/";

async function readOrders(businessIds = []) {
  const keys = [];
  if (businessIds.length > 0) {
    for (const id of businessIds.slice(0, 60)) {
      // eslint-disable-next-line no-await-in-loop
      const list = await dbList(`${ORDER_PREFIX}${id}/`);
      keys.push(...list.filter((key) => !key.endsWith("/")));
    }
  } else {
    keys.push(
      ...(await dbList(ORDER_PREFIX)).filter(
        (key) => !key.endsWith("/") && key.split("/").length === 3
      )
    );
  }
  const orders = [];
  for (const key of keys.slice(-800)) {
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (value && typeof value === "object") orders.push(value);
  }
  return orders.sort((a, b) => Number(b.ts) - Number(a.ts));
}

async function ordersByDevice(businessIds) {
  const orders = await readOrders(businessIds);
  const map = new Map();
  for (const order of orders) {
    if (!order.deviceId) continue;
    map.set(order.deviceId, (map.get(order.deviceId) || 0) + 1);
  }
  return map;
}

function priceNumber(value) {
  const match = String(value || "").match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : 0;
}

const orderSchema = z.object({
  slug: z.string().trim().max(120).optional().default(""),
  restaurantId: z.string().trim().max(80).optional().default(""),
  deviceId: z.string().trim().max(120).optional().default(""),
  sessionId: z.string().trim().max(120).optional().default(""),
  name: z.string().trim().max(80).optional().default(""),
  phone: z.string().trim().max(20).optional().default(""),
  note: z.string().trim().max(280).optional().default(""),
  items: z
    .array(
      z.object({
        id: z.string().trim().max(80),
        qty: z.number().int().min(1).max(50),
      })
    )
    .min(1)
    .max(40),
});

app.post("/api/orders", async (req, res) => {
  const parsed = orderSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Add at least one item to place an order." });
    return;
  }
  const body = parsed.data;
  const ref = (body.slug || "").toLowerCase();
  if (ref === DEMO_SLUG || body.restaurantId === DEMO_BUSINESS.id) {
    res.status(400).json({ error: "Orders are not saved on this preview menu." });
    return;
  }
  const fallbackId = body.restaurantId;
  const refId = ref ? (await dbGetRetry(`storecode/${ref}`)) || (await dbGetRetry(`slug/${ref}`)) : null;
  const business =
    (refId ? await getBusiness(refId) : null) ||
    (fallbackId ? await getBusiness(fallbackId) : null) ||
    (ref ? await getBusinessBySlug(ref, fallbackId) : null);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules?.menu) {
    res.status(404).json({ error: "This business does not take menu orders." });
    return;
  }

  // Prices always come from the saved menu, never from the browser, so a
  // tampered request can only change quantities.
  const catalogue = new Map();
  for (const section of business.menu?.sections ?? []) {
    if (section.active === false) continue;
    for (const item of section.items ?? []) {
      if (item.active === false) continue;
      catalogue.set(item.id, item);
    }
  }

  const soldOut = body.items.map((wanted) => catalogue.get(wanted.id)).find((item) => item?.outOfStock);
  if (soldOut) {
    res.status(409).json({ error: `${soldOut.name} is out of stock. Remove it and try again.` });
    return;
  }

  const items = [];
  const seen = new Set();
  for (const wanted of body.items) {
    const item = catalogue.get(wanted.id);
    if (!item || seen.has(item.id)) continue;
    seen.add(item.id);
    const unit = priceNumber(item.price);
    items.push({
      id: item.id,
      name: item.name,
      price: unit,
      priceLabel: item.price,
      qty: wanted.qty,
      diet: item.diet || "",
    });
  }
  if (items.length === 0) {
    res.status(400).json({ error: "Those items are no longer on the menu." });
    return;
  }

  const ts = Date.now();
  const id = `o_${ts.toString(36)}_${randomBytes(3).toString("hex")}`;
  const total = items.reduce((sum, item) => sum + item.price * item.qty, 0);
  const order = {
    id,
    businessId: business.id,
    businessName: business.name,
    items,
    itemCount: items.reduce((sum, item) => sum + item.qty, 0),
    total,
    status: "new",
    name: body.name,
    phone: body.phone,
    note: body.note,
    deviceId: body.deviceId,
    sessionId: body.sessionId,
    ip: req.ip || "",
    userAgent: String(req.headers["user-agent"] || "").slice(0, 220),
    ts,
  };
  await dbSet(`${ORDER_PREFIX}${business.id}/${id}`, order);
  res.status(201).json({
    order: {
      id,
      itemCount: order.itemCount,
      total: order.total,
      status: order.status,
      ts: new Date(ts).toISOString(),
    },
  });
});

function ownerOrderView(order) {
  const { deviceId: _deviceId, sessionId: _sessionId, ip: _ip, userAgent: _ua, ...safe } = order;
  return safe;
}

app.get("/api/owner/orders", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const orders = await readOrders([business.id]);
  res.json({
    orders: orders.slice(0, 200).map((order) => ({
      ...ownerOrderView(order),
      tsLabel: new Date(Number(order.ts) || Date.now()).toISOString(),
    })),
    summary: {
      total: orders.length,
      new: orders.filter((order) => order.status === "new").length,
      served: orders.filter((order) => order.status === "served").length,
      cancelled: orders.filter((order) => order.status === "cancelled").length,
      revenue: orders
        .filter((order) => order.status !== "cancelled")
        .reduce((sum, order) => sum + Number(order.total || 0), 0),
    },
  });
});

app.patch("/api/owner/orders/:id", requireEntitlement("menu", "write"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const status = req.body?.status;
  if (!["new", "served", "cancelled"].includes(status)) {
    res.status(400).json({ error: "Choose new, served or cancelled." });
    return;
  }
  const key = `${ORDER_PREFIX}${business.id}/${String(req.params.id).slice(0, 80)}`;
  const order = await dbGet(key);
  if (!order) {
    res.status(404).json({ error: "Order not found." });
    return;
  }
  const updated = { ...order, status, updatedAt: new Date().toISOString() };
  await dbSet(key, updated);
  if (order.status !== status) {
    await logActivity({
      type: "order_status",
      businessId: business.id,
      actorRole: "owner",
      message: "Order status changed",
      meta: { changes: [{ field: "Status", before: String(order.status || "new"), after: status }] },
    });
  }
  res.json({ order: ownerOrderView(updated) });
});

/* ------------------------------------------------------------------ */
/* Public: salon queue                                                 */
/* ------------------------------------------------------------------ */

const QUEUE_TZ = process.env.QUEUE_TZ || "Asia/Kolkata";

function queueDayOf(value) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: QUEUE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function queueToday() {
  return queueDayOf(Date.now());
}

function queueDayKey(businessId, day, entry) {
  const ts = String(entry.joinedAtMs || Date.now()).padStart(15, "0");
  return `queue/${businessId}/${day}/${ts}~${entry.id}`;
}

function queueDayPrefix(businessId, day) {
  return `queue/${businessId}/${day}/`;
}

/* Old flat prefix: queue/<businessId>~<ms>~<id>. It forced every 3-second poll
 * to list the store's entire history. Kept only so entries saved before this
 * release still show up; they are migrated on first read. */
function queueLegacyPrefix(businessId) {
  return `queue/${businessId}~`;
}

function queueLegacyKey(businessId, entry) {
  const ts = String(entry.joinedAtMs || Date.now()).padStart(15, "0");
  return `${queueLegacyPrefix(businessId)}${ts}~${entry.id}`;
}

function queueDayBefore(day, daysAgo) {
  const [year, month, date] = day.split("-").map(Number);
  const value = new Date(Date.UTC(year, month - 1, date));
  value.setUTCDate(value.getUTCDate() - daysAgo);
  return value.toISOString().slice(0, 10);
}

/* Queue rows are only useful for the current day. Keep 30 days for abuse
 * questions, then remove that day's folder. Runs at most every 6 hours per
 * server instance so the polling path stays cheap. */
const QUEUE_RETENTION_DAYS = 30;
const queueSweptAt = new Map();

async function pruneOldQueue(businessId) {
  const now = Date.now();
  if (now - (queueSweptAt.get(businessId) || 0) < 6 * 60 * 60 * 1000) return;
  queueSweptAt.set(businessId, now);
  const cutoff = queueDayBefore(queueToday(), QUEUE_RETENTION_DAYS);
  // One listing per store per 6 hours; every day folder older than the cutoff
  // goes, so a server that was offline for a week does not leave orphans.
  for (const key of await dbList(`queue/${businessId}/`)) {
    const day = key.slice(`queue/${businessId}/`.length, `queue/${businessId}/`.length + 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || day >= cutoff) continue;
    // eslint-disable-next-line no-await-in-loop
    await dbDel(key);
  }
}

async function readQueueEntries(businessId, day = queueToday()) {
  await pruneOldQueue(businessId);
  const seen = new Set();
  const entries = [];
  for (const key of await dbList(queueDayPrefix(businessId, day))) {
    // eslint-disable-next-line no-await-in-loop
    const entry = await dbGet(key);
    if (!entry || entry.day !== day || seen.has(entry.id)) continue;
    seen.add(entry.id);
    entries.push(entry);
  }

  for (const key of await dbList(queueLegacyPrefix(businessId))) {
    // eslint-disable-next-line no-await-in-loop
    const entry = await dbGet(key);
    if (!entry) {
      // eslint-disable-next-line no-await-in-loop
      await dbDel(key);
      continue;
    }
    if (entry.day !== day) {
      // Nothing reads previous days, so drop them instead of listing them on
      // every poll forever.
      // eslint-disable-next-line no-await-in-loop
      await dbDel(key);
      continue;
    }
    if (seen.has(entry.id)) {
      // eslint-disable-next-line no-await-in-loop
      await dbDel(key);
      continue;
    }
    seen.add(entry.id);
    entries.push(entry);
    // eslint-disable-next-line no-await-in-loop
    await dbSet(queueDayKey(businessId, day, entry), entry);
    // eslint-disable-next-line no-await-in-loop
    await dbDel(key);
  }

  entries.sort((a, b) => a.token - b.token || String(a.id).localeCompare(String(b.id)));
  return entries;
}

async function saveQueueEntry(businessId, entry) {
  const day = entry.day || queueToday();
  await dbSet(queueDayKey(businessId, day, entry), { ...entry, day });
  // Remove the pre-migration copy so the legacy prefix stays small.
  await dbDel(queueLegacyKey(businessId, entry));
  return entry;
}

/* Canonical states follow the product spec. Older rows used waiting/serving/
 * done/skipped, so those stay as aliases until they age out of the 30-day log. */
const QUEUE_WAITING = new Set(["booked", "waiting"]);
const QUEUE_CURRENT = new Set(["notified", "serving"]);
const QUEUE_TERMINAL = new Set(["visited", "done", "no_show", "skipped", "cancelled"]);

function queueIsWaiting(entry) {
  return QUEUE_WAITING.has(entry?.status);
}
function queueIsCurrent(entry) {
  return QUEUE_CURRENT.has(entry?.status);
}
function queueIsTerminal(entry) {
  return QUEUE_TERMINAL.has(entry?.status);
}

/** Never reuse a cancelled/removed token on the same business day. */
async function nextQueueToken(businessId, entries, day = queueToday()) {
  const key = `queuecounter/${businessId}/${day}`;
  const stored = Number((await dbGet(key))?.value || 0);
  const observed = entries.reduce((max, entry) => Math.max(max, Number(entry.token) || 0), 0);
  const token = Math.max(stored, observed) + 1;
  await dbSet(key, { value: token, day });
  return token;
}

/** Append-only status history for staff corrections and audits.
 *  `activityType`/`activityMessage` keep the older owner-facing activity log
 *  stable while the new rows add the structured from/to audit trail. */
async function auditQueueChange(businessId, entry, from, to, actor, reason, extra = {}) {
  const now = Date.now();
  const { activityType, activityMessage, ...auditExtra } = extra;
  const key = `queueaudit/${businessId}/${entry.id}/${String(now).padStart(15, "0")}~${randomBytes(3).toString("hex")}`;
  const row = {
    id: key.split("/").pop(),
    businessId,
    entryId: entry.id,
    token: entry.token,
    from,
    to,
    previousStatus: from,
    newStatus: to,
    actorId: String(actor || "owner"),
    reason: String(reason || "").slice(0, 160),
    timestamp: new Date(now).toISOString(),
    createdAt: new Date(now).toISOString(),
    ...auditExtra,
  };
  await dbSet(key, row);

  // Keep the guest's own visit history in step with the queue state.
  if (CUSTOMER_ID_RE.test(String(entry.customerId || ""))) {
    const logKeys = await dbList(`custlog/${entry.customerId}/`);
    for (const logKey of logKeys) {
      // eslint-disable-next-line no-await-in-loop
      const visit = await dbGet(logKey);
      if (visit?.entryId !== entry.id) continue;
      // eslint-disable-next-line no-await-in-loop
      await dbSet(logKey, {
        ...visit,
        status: to,
        reason: row.reason,
        calledAt: entry.calledAt || visit.calledAt || "",
        completedAt: entry.completedAt || visit.completedAt || "",
      });
    }
  }

  await logActivity({
    type: activityType || `queue_${to}`,
    businessId,
    actorId: row.actorId,
    actorRole: row.actorId === "public" ? "customer" : "owner",
    message: activityMessage || `Token ${entry.token}: ${from} → ${to}`,
    meta: { entryId: entry.id, token: entry.token, from, to, reason: row.reason },
  });
  return row;
}

/** Status copy is derived once so every surface uses the same wording. */
function queueStatusLabel(status) {
  return {
    booked: "Waiting",
    waiting: "Waiting",
    notified: "Please come to counter",
    serving: "It's your turn",
    visited: "Visited",
    done: "Visited",
    no_show: "No-show",
    skipped: "Skipped",
    cancelled: "Cancelled",
  }[status] || "Waiting";
}

/* What anyone with the link may see. Token and first initial are enough for a
 * guest to follow the line; names and phone numbers are not. */
function publicQueueEntry(entry) {
  if (!entry) return null;
  const name = String(entry.name || "").trim();
  return {
    token: entry.token,
    nameInitial: name ? name.slice(0, 1).toUpperCase() : "",
    status: entry.status,
    calledAt: entry.calledAt || null,
  };
}

/* The guest's own token may include its id (needed to poll and leave) but never
 * a phone number or another guest's id. */
function ownQueueEntry(entry) {
  if (!entry) return null;
  return {
    id: entry.id,
    token: entry.token,
    name: entry.name || "",
    status: entry.status,
    partySize: Math.max(1, Number(entry.partySize) || 1),
    joinedAt: entry.joinedAt,
    calledAt: entry.calledAt || null,
    completedAt: entry.completedAt || null,
    reason: entry.noShowReason || entry.reason || "",
  };
}

/* ------------------------------------------------------------------ */
/* Queue OTP                                                           */
/* ------------------------------------------------------------------ */

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function queuePhone(value) {
  const digits = String(value || "").replace(/[^\d]/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits.replace(/^0+/, "");
}

function otpStoreKey(businessId, phone) {
  const phoneHash = createHash("sha256").update(phone).digest("hex").slice(0, 24);
  return `otp/${businessId}~${phoneHash}`;
}

function otpCodeHash(businessId, phone, code) {
  return createHmac("sha256", AUTH_SECRET)
    .update(`${businessId}:${phone}:${code}`)
    .digest("hex");
}

async function verifyQueueOtp(businessId, phone, rawCode) {
  const key = otpStoreKey(businessId, phone);
  const record = await dbGet(key);
  if (!record) return { ok: false, error: "Request a fresh code first." };
  if (Date.now() > Number(record.expiresAt)) {
    await dbDel(key);
    return { ok: false, error: "That code has expired. Request a new one." };
  }
  const code = String(rawCode || "").replace(/[^\d]/g, "");
  if (code.length < 4) return { ok: false, error: "Enter the code we sent you." };

  const expected = Buffer.from(otpCodeHash(businessId, phone, code), "hex");
  const stored = Buffer.from(String(record.hash || ""), "hex");
  const matches =
    expected.length === stored.length && expected.length > 0 && timingSafeEqual(expected, stored);

  if (!matches) {
    const attempts = Number(record.attempts || 0) + 1;
    if (attempts >= OTP_MAX_ATTEMPTS) {
      await dbDel(key);
      return { ok: false, error: "Too many wrong codes. Request a new one." };
    }
    await dbSet(key, { ...record, attempts });
    return { ok: false, error: "That code is not correct. Try again." };
  }

  await dbDel(key);
  return { ok: true };
}

/* -------------------------- Customer session login ------------------------- */
/* One login per verified mobile number, valid for 30 days. The mobile is only
 * ever stored hashed; OTP records never contain the plaintext code. */
const CUSTOMER_AUTH_PREFIX = "custauth/";
const CUSTOMER_PHONE_PREFIX = "custphone/";
const CUSTOMER_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

function customerPhoneHash(phone) {
  return createHash("sha256").update(phone).digest("hex").slice(0, 32);
}

function maskedMobile(phone) {
  const digits = queuePhone(phone);
  return digits.length >= 4 ? `••••${digits.slice(-4)}` : "••••";
}

/** Dev codes are only ever returned outside production, never to real users. */
function devCodeVisible() {
  return process.env.NODE_ENV !== "production" && queueOtpMode() === "dev";
}

const customerPhoneSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(10, "Please enter a valid mobile number.")
    .max(18)
    .regex(/^[0-9+\-\s()]+$/, "Please enter a valid mobile number."),
});

function customerPayload(req) {
  const header = typeof req.headers?.authorization === "string" ? req.headers.authorization : "";
  if (!header.toLowerCase().startsWith("bearer ")) return null;
  const payload = verifyToken(header.slice(7).trim());
  return payload?.role === "customer" && payload.sessionKind === "customer" ? payload : null;
}

async function findOrCreateCustomer(phone, name, businessId) {
  const mobileHash = customerPhoneHash(phone);
  const id = (await dbGet(`${CUSTOMER_PHONE_PREFIX}${mobileHash}`))?.id || `cust_${randomBytes(8).toString("hex")}`;
  const existing = (await dbGet(`${CUSTOMER_AUTH_PREFIX}${id}`)) || {};
  const record = {
    id,
    mobileHash,
    name: String(name || existing.name || "").slice(0, 60),
    mobileMasked: maskedMobile(phone),
    lastBusinessId: String(businessId || existing.lastBusinessId || ""),
    createdAt: existing.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  await dbSet(`${CUSTOMER_AUTH_PREFIX}${id}`, record);
  await dbSet(`${CUSTOMER_PHONE_PREFIX}${mobileHash}`, { id });
  return record;
}

/**
 * Cost guard: real SMS costs money, so cap per number and per store per day.
 * Shared store WiFi also means IP limits alone are not enough. Returns the
 * message to show when a cap is reached, otherwise counts this code.
 */
async function otpDailyCap(scope, phone) {
  const phoneCap = Math.max(1, Number(process.env.QUEUE_OTP_PHONE_CAP) || 6);
  const storeCap = Math.max(1, Number(process.env.QUEUE_OTP_STORE_CAP) || 300);
  const day = queueToday();
  const phoneHash = createHash("sha256").update(phone).digest("hex").slice(0, 20);
  const phoneCountKey = `otpcount/${scope}/${phoneHash}/${day}`;
  const storeCountKey = `otpcount-store/${scope}/${day}`;
  const phoneCount = Number((await dbGet(phoneCountKey))?.count || 0);
  const storeCount = Number((await dbGet(storeCountKey))?.count || 0);
  if (phoneCount >= phoneCap) return "This number has reached today's code limit. Please ask the staff to add you.";
  if (storeCount >= storeCap) return "Too many codes requested today. Please ask the staff to add you.";
  await dbSet(phoneCountKey, { count: phoneCount + 1, day });
  await dbSet(storeCountKey, { count: storeCount + 1, day });
  return "";
}

app.post("/api/customer/otp/request", otpLimit, async (req, res) => {
  const parsed = customerPhoneSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid mobile number." });
    return;
  }
  const phone = queuePhone(parsed.data.phone);
  if (phone.length < 10) {
    res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
    return;
  }
  const businessId = String(req.body?.businessId || "").trim().slice(0, 80);
  if (businessId) {
    const business = await getBusiness(businessId);
    if (!business || sendPublicUnavailable(res, business)) return;
  }
  const mode = queueOtpMode();
  if (mode === "off") {
    res.json({ required: false, mode });
    return;
  }
  const key = otpStoreKey("customer", phone);
  const existing = await dbGet(key);
  if (existing && Date.now() - Number(existing.sentAt || 0) < OTP_COOLDOWN_MS) {
    const wait = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - Number(existing.sentAt || 0))) / 1000);
    res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
    return;
  }
  const code = String(randomInt(100000, 1000000));
  const record = {
    id: `otp_${randomBytes(4).toString("hex")}`,
    hash: otpCodeHash("customer", phone, code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    sentAt: Date.now(),
    channel: mode === "dev" ? "dev" : "pending",
  };
  if (mode === "dev") {
    await dbSet(key, record);
    res.json({ required: true, mode, channel: "dev", ...(devCodeVisible() ? { devCode: code } : {}) });
    return;
  }
  const capped = businessId ? await otpDailyCap(businessId, phone) : "";
  if (capped) {
    res.status(429).json({ error: capped });
    return;
  }
  const delivery = await deliverOtp(phone, code, "Silveri", "sign-in");
  if (!delivery.sent) {
    res.status(502).json({ error: "We could not send the code right now. Please try again." });
    return;
  }
  await dbSet(key, { ...record, channel: delivery.channel });
  res.json({ required: true, mode, channel: delivery.channel });
});

app.post("/api/customer/otp/verify", otpLimit, async (req, res) => {
  const parsed = customerPhoneSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid mobile number." });
    return;
  }
  if (queueOtpMode() === "off") {
    res.status(409).json({ error: "Customer sign-in is not enabled right now." });
    return;
  }
  const phone = queuePhone(parsed.data.phone);
  const checked = await verifyQueueOtp("customer", phone, String(req.body?.code || ""));
  if (!checked.ok) {
    res.status(401).json({ error: checked.error });
    return;
  }
  const businessId = String(req.body?.businessId || "").trim().slice(0, 80);
  const record = await findOrCreateCustomer(phone, req.body?.name, businessId);
  const token = signToken({
    role: "customer",
    sessionKind: "customer",
    customerId: record.id,
    mobileHash: record.mobileHash,
    businessId: record.lastBusinessId,
    exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
  });
  res.json({
    token,
    customerId: record.id,
    name: record.name,
    mobileMasked: record.mobileMasked,
    businessId: record.lastBusinessId,
  });
});

app.get("/api/customer/session", async (req, res) => {
  const payload = customerPayload(req);
  const record = payload ? await dbGet(`${CUSTOMER_AUTH_PREFIX}${payload.customerId}`) : null;
  if (!payload || !record || record.mobileHash !== payload.mobileHash) {
    res.status(401).json({ error: "Customer sign-in required." });
    return;
  }
  res.json({
    customerId: record.id,
    name: record.name || "",
    mobileMasked: record.mobileMasked,
    lastBusinessId: record.lastBusinessId || "",
  });
});

/** Same feature map the client console and internal previews use. */
app.get("/api/customer/access", async (req, res) => {
  const payload = customerPayload(req);
  if (!payload) {
    res.status(401).json({ error: "Customer sign-in required." });
    return;
  }
  const businessId = String(req.query.businessId || payload.businessId || "").trim().slice(0, 80);
  const business = businessId ? await getBusiness(businessId) : null;
  // Answer explicitly: an unknown/stale business used to fall through without
  // sending a response, which left the customer's request hanging indefinitely.
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  const features = Array.isArray(business.features) ? business.features : [];
  const modules = business.modules || {};
  const scope = {};
  for (const key of ["review", "menu", "queue", "rewards"]) {
    const moduleOn = key === "rewards" ? Boolean(modules.rewards) : Boolean(modules[key]);
    scope[key] = features.length === 0 ? moduleOn : features.includes(key);
  }
  res.json({
    businessId: business.id,
    businessName: business.name,
    slug: business.slug,
    storeCode: business.storeCode || "",
    logo: cleanLogoUrl(business.logo) || "",
    scope,
    products: Object.keys(scope).filter((key) => scope[key]),
  });
});

/** Only the signed-in customer's own queue visits, with a masked mobile. */
app.get("/api/customer/history", async (req, res) => {
  const payload = customerPayload(req);
  const record = payload ? await dbGet(`${CUSTOMER_AUTH_PREFIX}${payload.customerId}`) : null;
  if (!payload || !record || record.mobileHash !== payload.mobileHash) {
    res.status(401).json({ error: "Customer sign-in required." });
    return;
  }
  const keys = (await dbList(`custlog/${record.id}/`)).sort().reverse();
  const visits = [];
  const logoCache = new Map();
  // The business filter runs before the limit, so older visits to one place are
  // never pushed out by newer visits somewhere else.
  const businessId = String(req.query.businessId || "").trim().slice(0, 80);
  const matches = [];
  for (let at = 0; at < keys.length && matches.length < 40; at += 40) {
    // eslint-disable-next-line no-await-in-loop
    const batch = await Promise.all(keys.slice(at, at + 40).map((key) => dbGet(key)));
    matches.push(...batch.filter((visit) => visit && (!businessId || visit.businessId === businessId)));
  }
  for (const visit of matches.slice(0, 40)) {
    // eslint-disable-next-line no-await-in-loop
    const withLogo = await visitWithLogo(visit, logoCache);
    visits.push({
      ...withLogo,
      mobileMasked: record.mobileMasked,
      statusLabel: queueStatusLabel(visit.status),
    });
  }
  visits.sort((a, b) => String(b.joinedAt).localeCompare(String(a.joinedAt)));
  res.json({
    customerId: record.id,
    mobileMasked: record.mobileMasked,
    visits: visits.slice(0, 30),
  });
});

function queueSnapshot(business, entries, entryId) {
  const current = entries.find(queueIsCurrent) ?? null;
  const waitingList = entries.filter(queueIsWaiting);
  const mine = entryId ? entries.find((entry) => entry.id === entryId) ?? null : null;
  let ahead = 0;
  if (queueIsWaiting(mine)) {
    ahead = waitingList.filter((entry) => entry.token < mine.token).length + (current && current.id !== mine.id ? 1 : 0);
  } else if (queueIsCurrent(mine)) {
    ahead = 0;
  }
  const previous = entries.filter(queueIsTerminal).slice(-5).reverse();
  const avg = Number(business.avgServiceMin) || 0;
  return {
    restaurant: publicBusinessView(business),
    day: queueToday(),
    open: business.queue?.open !== false,
    loginRequired: otpRequired(),
    otp: { required: otpRequired(), mode: queueOtpMode() },
    current: publicQueueEntry(current),
    waiting: waitingList.length,
    total: entries.length,
    entry: ownQueueEntry(mine),
    ahead,
    avgServiceMin: avg,
    estimateMin: avg > 0 && queueIsWaiting(mine) ? ahead * avg : null,
    previous: previous.map(publicQueueEntry),
  };
}

/* Queue-turn notifications live in server/notify.js so the channel list can be
 * swapped (webhook / Telegram / SMS / WhatsApp) with env vars alone. */


app.get("/api/public/queue/:slug", async (req, res) => {
  if (req.params.slug === DEMO_SLUG) {
    const demoEntryId =
      typeof req.query.entry === "string" ? req.query.entry.trim().slice(0, 60) : "";
    res.json(demoQueueSnapshot(demoEntryId));
    return;
  }
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.queue) {
    res.status(404).json({ error: "This business does not have a queue." });
    return;
  }
  if (business.slug === DEMO_SLUG) {
    const entryId = typeof req.query.entry === "string" ? req.query.entry.trim().slice(0, 60) : "";
    res.json(demoQueueSnapshot(entryId));
    return;
  }
  const entryId = typeof req.query.entry === "string" ? req.query.entry.trim().slice(0, 60) : "";
  const entries = await readQueueEntries(business.id);
  res.json(queueSnapshot(business, entries, entryId));
});

const queueOtpSchema = z.object({
  phone: z
    .string()
    .trim()
    .min(10, "Please enter a valid mobile number.")
    .max(18)
    .regex(/^[0-9+\-\s()]+$/, "Please enter a valid mobile number."),
});

app.post("/api/public/queue/:slug/otp", otpLimit, async (req, res) => {
  const parsed = queueOtpSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid mobile number." });
    return;
  }
  if (req.params.slug === DEMO_SLUG) {
    const phone = queuePhone(parsed.data.phone);
    if (phone.length < 10) {
      res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
      return;
    }
    if (demoOtps.size > 500) demoOtps.clear();
    const code = String(randomInt(100000, 1000000));
    // Even the in-memory demo path stores only a keyed hash, never the code.
    demoOtps.set(phone, {
      hash: otpCodeHash("demo", phone, code),
      expiresAt: Date.now() + OTP_TTL_MS,
      attempts: 0,
    });
    res.json({ required: true, mode: "dev", channel: "demo", ...(devCodeVisible() ? { devCode: code } : {}) });
    return;
  }
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.queue) {
    res.status(404).json({ error: "This business does not have a queue." });
    return;
  }
  if (business.queue?.open === false) {
    res.status(409).json({ error: "The queue is paused right now. Please ask the staff." });
    return;
  }

  const phone = queuePhone(parsed.data.phone);
  if (phone.length < 10) {
    res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
    return;
  }

  const mode = queueOtpMode();
  if (mode === "off") {
    // Verification disabled: the customer can join with just a number.
    res.json({ required: false, mode });
    return;
  }

  const key = otpStoreKey(business.id, phone);
  const existing = await dbGet(key);
  if (existing && Date.now() - Number(existing.sentAt || 0) < OTP_COOLDOWN_MS) {
    const wait = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - Number(existing.sentAt || 0))) / 1000);
    res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
    return;
  }

  // Uniform 6-digit code (no modulo bias).
  const code = String(randomInt(100000, 1000000));
  const record = {
    id: `otp_${randomBytes(4).toString("hex")}`,
    hash: otpCodeHash(business.id, phone, code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    sentAt: Date.now(),
    channel: mode === "dev" ? "dev" : "pending",
  };

  if (mode === "dev") {
    await dbSet(key, record);
    res.json({ required: true, mode, channel: "dev", ...(devCodeVisible() ? { devCode: code } : {}) });
    return;
  }

  const capped = await otpDailyCap(business.id, phone);
  if (capped) {
    res.status(429).json({ error: capped });
    return;
  }

  const delivery = await deliverOtp(phone, code, business.name);
  if (!delivery.sent) {
    res.status(502).json({
      error: "We could not send the code right now. Please ask the staff to add you.",
    });
    return;
  }
  await dbSet(key, { ...record, channel: delivery.channel });
  res.json({ required: true, mode, channel: delivery.channel });
});

const queueJoinSchema = z.object({
  name: z
    .string({ required_error: "Enter your name to join." })
    .trim()
    .min(1, "Enter your name to join.")
    .max(60, "Name must be 60 characters or fewer."),
  phone: z
    .string({ required_error: "Please enter a valid mobile number." })
    .trim()
    .min(10, "Please enter a valid mobile number.")
    .max(18, "Please enter a valid mobile number.")
    .regex(/^[0-9+\-\s()]+$/, "Please enter a valid mobile number."),
  code: z.string().trim().max(10).optional().default(""),
  customerId: z.string().trim().max(60).optional().default(""),
  deviceId: z.string().trim().max(80).optional().default(""),
  partySize: z.coerce.number().int().min(1).max(10).optional().default(1),
});

app.post("/api/public/queue/:slug/join", eventLimit, async (req, res) => {
  const parsed = queueJoinSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    // Surface the specific field message instead of blaming the phone number.
    res.status(400).json({
      error: parsed.error.issues[0]?.message || "Please check your details and try again.",
    });
    return;
  }
  if (req.params.slug === DEMO_SLUG) {
    const phone = queuePhone(parsed.data.phone);
    if (phone.length < 10) {
      res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
      return;
    }
    const record = demoOtps.get(phone);
    if (!record) {
      res.status(400).json({ error: "Please request a code first." });
      return;
    }
    if (Date.now() > record.expiresAt) {
      demoOtps.delete(phone);
      res.status(400).json({ error: "That code expired. Please request a new one." });
      return;
    }
    if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      demoOtps.delete(phone);
      res.status(429).json({ error: "Too many attempts. Please request a new code." });
      return;
    }
    if (otpCodeHash("demo", phone, String(parsed.data.code || "").trim()) !== record.hash) {
      demoOtps.set(phone, { ...record, attempts: (record.attempts || 0) + 1 });
      res.status(400).json({ error: "That code is incorrect." });
      return;
    }
    demoOtps.delete(phone);
    res.status(201).json({ entry: demoQueueEntry(phone, parsed.data.name) });
    return;
  }
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.queue) {
    res.status(404).json({ error: "This business does not have a queue." });
    return;
  }
  if (business.queue?.open === false) {
    res.status(409).json({ error: "The queue is paused right now. Please ask the staff." });
    return;
  }

  if (business.slug === DEMO_SLUG) {
    const phone = queuePhone(parsed.data.phone);
    const record = demoOtps.get(phone);
    if (!record) {
      res.status(400).json({ error: "Please request a code first." });
      return;
    }
    if (Date.now() > record.expiresAt) {
      demoOtps.delete(phone);
      res.status(400).json({ error: "That code expired. Please request a new one." });
      return;
    }
    if ((record.attempts || 0) >= OTP_MAX_ATTEMPTS) {
      demoOtps.delete(phone);
      res.status(429).json({ error: "Too many attempts. Please request a new code." });
      return;
    }
    if (otpCodeHash("demo", phone, String(parsed.data.code || "").trim()) !== record.hash) {
      demoOtps.set(phone, { ...record, attempts: (record.attempts || 0) + 1 });
      res.status(400).json({ error: "That code is incorrect." });
      return;
    }
    demoOtps.delete(phone);
    res.status(201).json({ entry: demoQueueEntry(phone, parsed.data.name) });
    return;
  }

  const digits = queuePhone(parsed.data.phone);
  const mobileHash = customerPhoneHash(digits);
  const payload = customerPayload(req);

  let joinedCustomer = null;
  if (payload && payload.mobileHash === mobileHash) {
    joinedCustomer = await dbGet(`${CUSTOMER_AUTH_PREFIX}${payload.customerId}`);
    if (!joinedCustomer || joinedCustomer.mobileHash !== mobileHash) joinedCustomer = null;
  }

  if (!joinedCustomer && otpRequired()) {
    if (payload) {
      res.status(401).json({ error: "Sign in with the mobile number you verified." });
      return;
    }
    // Queue OTP remains a valid one-time login for older printed QR flows.
    const verified = await verifyQueueOtp(business.id, digits, parsed.data.code);
    if (!verified.ok) {
      res.status(400).json({ error: verified.error });
      return;
    }
  }

  if (!joinedCustomer) {
    // With no verification provider configured, the local flow creates the same
    // mobile-keyed session the login page would have made.
    joinedCustomer = await findOrCreateCustomer(digits, parsed.data.name, business.id);
  }

  const { duplicate, entry, now } = await withQueueLock(business.id, async () => {
    const entries = await readQueueEntries(business.id);
    const duplicate = entries.find(
      (entry) =>
        (entry.mobileHash === mobileHash || entry.phone === digits) &&
        (queueIsWaiting(entry) || queueIsCurrent(entry))
    );
    if (duplicate) return { duplicate };
    const scan = parsed.data.deviceId
      ? await dbGet(queueScanKey(business.id, parsed.data.deviceId))
      : null;
    const token = await nextQueueToken(business.id, entries);
    const now = Date.now();
    const entry = {
      id: `qe_${randomBytes(5).toString("hex")}`,
      token,
      monthlyNo: await nextMonthlyNo(business.id),
      name: parsed.data.name,
      phone: digits,
      mobileHash,
      customerId: joinedCustomer.id,
      partySize: parsed.data.partySize,
      source: "customer-login",
      status: "booked",
      joinedAt: new Date(now).toISOString(),
      joinedAtMs: now,
      calledAt: null,
      completedAt: null,
      day: queueToday(),
      deviceId: parsed.data.deviceId || "",
      scannedAt: scan?.at || "",
    };
    await saveQueueEntry(business.id, entry);
    return { entry, now };
  });
  if (duplicate) {
    const customerToken = signToken({
      role: "customer",
      sessionKind: "customer",
      customerId: joinedCustomer.id,
      mobileHash: joinedCustomer.mobileHash,
      businessId: business.id,
      exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
    });
    res.status(200).json({
      entry: ownQueueEntry(duplicate),
      duplicate: true,
      customerId: joinedCustomer.id,
      customerToken,
    });
    return;
  }

  await auditQueueChange(business.id, entry, "", "booked", "public", "", {
    source: entry.source,
    partySize: entry.partySize,
    activityType: "queue_join",
    activityMessage: `Guest joined queue: token ${entry.token}`,
  });

  const customerToken = signToken({
    role: "customer",
    sessionKind: "customer",
    customerId: joinedCustomer.id,
    mobileHash: joinedCustomer.mobileHash,
    businessId: business.id,
    exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
  });

  // Visit history is keyed by the verified customer id, never by a phone
  // number or another guest's id.
  if (CUSTOMER_ID_RE.test(joinedCustomer.id)) {
    await dbSet(
      `custlog/${joinedCustomer.id}/${String(now).padStart(15, "0")}~${entry.id}`,
      {
        entryId: entry.id,
        businessId: business.id,
        storeCode: business.storeCode,
        slug: business.slug,
        name: business.name,
        brandName: business.brandName,
        logo: cleanLogoUrl(business.logo) || "",
        city: business.city,
        area: business.area,
        token: entry.token,
        day: entry.day,
        status: entry.status,
        joinedAt: entry.joinedAt,
        partySize: entry.partySize,
        mobileMasked: joinedCustomer.mobileMasked,
        reason: "",
      }
    );
  }

  res.status(201).json({
    entry: ownQueueEntry(entry),
    customerId: joinedCustomer.id,
    customerToken,
  });
});

/* A customer can drop their own token. Only the matching waiting entry can be
 * removed, so a guessed/old id cannot delete someone else's place. */
app.post("/api/public/queue/:slug/leave", eventLimit, async (req, res) => {
  const entryId =
    typeof req.body?.entryId === "string" ? req.body.entryId.trim().slice(0, 60) : "";
  if (!entryId) {
    res.status(400).json({ error: "Missing token." });
    return;
  }
  if (req.params.slug === DEMO_SLUG) {
    res.json({ ok: true, demo: true });
    return;
  }
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (sendPublicUnavailable(res, business)) return;
  if (!business.modules.queue) {
    res.status(404).json({ error: "This business does not have a queue." });
    return;
  }
  const entries = await readQueueEntries(business.id);
  const entry = entries.find((item) => item.id === entryId && queueIsWaiting(item));
  if (!entry) {
    res.status(404).json({ error: "That token can no longer be cancelled." });
    return;
  }
  const from = entry.status;
  entry.status = "cancelled";
  entry.noShowReason =
    typeof req.body?.reason === "string" && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 160)
      : "Cancelled by customer";
  entry.completedAt = new Date().toISOString();
  await saveQueueEntry(business.id, entry);
  await auditQueueChange(business.id, entry, from, "cancelled", "public", entry.noShowReason);

  const customerId =
    typeof req.body?.customerId === "string" ? req.body.customerId.trim() : "";
  if (CUSTOMER_ID_RE.test(customerId)) {
    const keys = await dbList(`custlog/${customerId}/`);
    for (const key of keys) {
      // eslint-disable-next-line no-await-in-loop
      const item = await dbGet(key);
      if (item?.entryId === entry.id) {
        // eslint-disable-next-line no-await-in-loop
        await dbSet(key, { ...item, status: "cancelled", reason: entry.noShowReason });
      }
    }
  }

  res.json({ ok: true, entry: ownQueueEntry(entry) });
});

/* ------------------------------------------------------------------ */
/* Owner: queue controls                                               */
/* ------------------------------------------------------------------ */

/* Queue entries may carry the guest's device id for visit linking. The owner
 * console gets name/phone only, never internal hashes or identifiers. */
/** Monthly number: its own counter, so "Reset day" and the 30 day clean-up never touch it. */
function queueMonthKey(businessId, day = queueToday()) {
  return `queuemonth/${businessId}/${day.slice(0, 7)}`;
}

async function queueMonthTotal(businessId, day = queueToday()) {
  const stored = await dbGet(queueMonthKey(businessId, day));
  if (stored) return Number(stored.value) || 0;
  // First use in a running month: start after the tokens that already exist.
  return (await dbList(`queue/${businessId}/${day.slice(0, 7)}`)).length;
}

async function nextMonthlyNo(businessId, day = queueToday()) {
  const value = (await queueMonthTotal(businessId, day)) + 1;
  await dbSet(queueMonthKey(businessId, day), { value });
  return value;
}

function queueScanKey(businessId, deviceId) {
  return `queuescan/${businessId}/${String(deviceId).replace(/[^\w-]/g, "").slice(0, 80)}`;
}

/** One token at a time per business, so two quick requests never share a number. */
const queueLocks = new Map();
function withQueueLock(businessId, task) {
  const run = (queueLocks.get(businessId) || Promise.resolve()).then(task);
  const settled = run.catch(() => {});
  queueLocks.set(businessId, settled);
  void settled.then(() => {
    if (queueLocks.get(businessId) === settled) queueLocks.delete(businessId);
  });
  return run;
}

function queueEntryForOwner(entry) {
  if (!entry) return null;
  const { deviceId, mobileHash, ...safe } = entry;
  return safe;
}

function queueOwnerState(business, entries) {
  const waitingList = entries.filter(queueIsWaiting);
  const doneList = entries.filter(queueIsTerminal).slice().reverse();
  return {
    restaurant: publicBusinessView(business),
    day: queueToday(),
    open: business.queue?.open !== false,
    current: queueEntryForOwner(entries.find(queueIsCurrent) ?? null),
    waiting: waitingList.map(queueEntryForOwner),
    done: doneList.map(queueEntryForOwner),
    stats: {
      waiting: waitingList.length,
      served: doneList.filter((entry) => ["visited", "done"].includes(entry.status)).length,
      noShow: doneList.filter((entry) => ["no_show", "skipped"].includes(entry.status)).length,
      cancelled: doneList.filter((entry) => entry.status === "cancelled").length,
      total: entries.length,
    },
  };
}

app.get("/api/owner/queue", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const entries = await readQueueEntries(business.id);
  res.json({ ...queueOwnerState(business, entries), monthTotal: await queueMonthTotal(business.id) });
});

/** Every token of the last 30 days, newest first. `view=waiting` keeps only guests still in line today. */
app.get("/api/owner/queue/users", requireEntitlement("queue", "view"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const validDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "");
  const waitingOnly = req.query.view === "waiting";
  const from = waitingOnly ? queueToday() : validDay(req.query.from);
  const to = waitingOnly ? queueToday() : validDay(req.query.to);
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const status = String(req.query.status || "");
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 25));
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));

  const today = await readQueueEntries(business.id);
  const prefix = `queue/${business.id}/`;
  const keys = (await dbList(prefix)).filter((key) => {
    const day = key.slice(prefix.length, prefix.length + 10);
    return validDay(day) && (!from || day >= from) && (!to || day <= to);
  });
  const entries = (await Promise.all(keys.map((key) => dbGet(key)))).filter(Boolean);
  const matching = entries
    .filter((entry) => {
      if (waitingOnly && !queueIsWaiting(entry)) return false;
      if (status === "waiting" && !queueIsWaiting(entry)) return false;
      if (status === "called" && !queueIsCurrent(entry)) return false;
      if (status === "visited" && !["visited", "done"].includes(entry.status)) return false;
      if (status === "no_show" && !["no_show", "skipped"].includes(entry.status)) return false;
      if (status === "cancelled" && entry.status !== "cancelled") return false;
      return !search || `${entry.name} ${entry.phone} ${entry.token}`.toLowerCase().includes(search);
    })
    .sort((a, b) => (waitingOnly ? a.token - b.token : (b.joinedAtMs || 0) - (a.joinedAtMs || 0)));
  res.json({
    today: queueToday(),
    rows: matching.slice((page - 1) * pageSize, page * pageSize).map(queueEntryForOwner),
    total: matching.length,
    page,
    pageSize,
    summary: {
      today: today.length,
      waiting: today.filter(queueIsWaiting).length,
      visited: today.filter((entry) => ["visited", "done"].includes(entry.status)).length,
      month: await queueMonthTotal(business.id),
    },
  });
});

/** Append-only status audit for the staff console. */
app.get("/api/owner/queue/audit", async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const entryId = typeof req.query.entry === "string" ? req.query.entry.trim().slice(0, 60) : "";
  const keys = (await dbList(`queueaudit/${business.id}/`)).sort().reverse();
  const rows = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (!row || (entryId && row.entryId !== entryId)) continue;
    rows.push(row);
    if (rows.length >= 60) break;
  }
  res.json({ rows });
});

function findQueueEntry(entries, id) {
  return entries.find((entry) => entry.id === id) ?? null;
}

const queueWalkInSchema = z.object({
  name: z.string().trim().min(1, "Enter the guest's name.").max(60),
  phone: z.string().trim().max(18).optional().default(""),
  partySize: z.coerce.number().int().min(1).max(10).optional().default(1),
});

/* Staff can add someone who walked in without a phone or an OTP. Name is
 * required (the counter needs to call them); phone stays optional. */
app.post("/api/owner/queue/add", requireEntitlement("queue", "write"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  if (!business.modules.queue) {
    res.status(404).json({ error: "This business does not have a queue." });
    return;
  }
  const parsed = queueWalkInSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Enter the guest's name to add a walk-in." });
    return;
  }
  const entry = await withQueueLock(business.id, async () => {
    const entries = await readQueueEntries(business.id);
    const token = await nextQueueToken(business.id, entries);
    const now = Date.now();
    const phone = queuePhone(parsed.data.phone);
    const entry = {
      id: `qe_${randomBytes(5).toString("hex")}`,
      token,
      monthlyNo: await nextMonthlyNo(business.id),
      name: parsed.data.name,
      phone: phone.length >= 10 ? phone : "",
      mobileHash: phone.length >= 10 ? customerPhoneHash(phone) : "",
      partySize: parsed.data.partySize,
      source: "walkin",
      status: "waiting",
      joinedAt: new Date(now).toISOString(),
      joinedAtMs: now,
      calledAt: null,
      completedAt: null,
      day: queueToday(),
    };
    await saveQueueEntry(business.id, entry);
    return entry;
  });
  await auditQueueChange(business.id, entry, "", "waiting", business.owner?.email || "owner", "", {
    source: "walkin",
    partySize: entry.partySize,
    activityType: "queue_join",
    activityMessage: `Walk-in added: token ${entry.token}`,
  });
  const after = await readQueueEntries(business.id);
  res.status(201).json({
    ...queueOwnerState(business, after),
    entry: queueEntryForOwner(entry),
  });
});

app.post("/api/owner/queue/next", requireEntitlement("queue", "operate"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const actor = business.owner?.email || "owner";
  const entries = await readQueueEntries(business.id);
  // A token must be explicitly confirmed visited or no-show before the next
  // one is called. Auto-closing it here would invent a visit the guest never
  // made and would bypass the confirmation/audit rule.
  if (entries.find(queueIsCurrent)) {
    res.status(409).json({
      error: "Confirm the current token as visited or no-show before calling the next one.",
    });
    return;
  }
  const nextEntry = entries.find(queueIsWaiting);
  if (nextEntry) {
    const from = nextEntry.status;
    nextEntry.status = "notified";
    nextEntry.calledAt = new Date().toISOString();
    nextEntry.handledByStaffId = actor;
    await saveQueueEntry(business.id, nextEntry);
    await auditQueueChange(business.id, nextEntry, from, "notified", actor, "Called next", {
      activityType: "queue_next",
      activityMessage: `Next token called: ${nextEntry.token}`,
    });
  }
  const after = await readQueueEntries(business.id);
  await notifyQueueTurn(business, after);
  res.json(queueOwnerState(business, after));
});

app.post("/api/owner/queue/:entryId/:action", requireEntitlement("queue", "operate"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const accepted = ["visited", "no_show", "cancel", "recall", "done", "skip"];
  const action = req.params.action;
  if (!accepted.includes(action)) {
    res.status(400).json({ error: "Unknown queue action." });
    return;
  }
  if (isSingleProduct(business) && !["recall", "visited", "no_show"].includes(action)) {
    res.status(403).json({ error: SINGLE_PRODUCT_LOCKED });
    return;
  }
  const entries = await readQueueEntries(business.id);
  const entry = findQueueEntry(entries, req.params.entryId);
  if (!entry) {
    res.status(404).json({ error: "Queue entry not found." });
    return;
  }
  const actor = business.owner?.email || "owner";
  const from = entry.status;
  const reason =
    typeof req.body?.reason === "string" && req.body.reason.trim()
      ? req.body.reason.trim().slice(0, 160)
      : "";

  if ((action === "no_show" || action === "cancel") && !reason) {
    res.status(400).json({ error: "Add a reason before closing this token." });
    return;
  }
  if (queueIsTerminal(entry) && action !== "recall") {
    res.status(409).json({ error: "This token is already closed. Admin correction is required." });
    return;
  }
  if (action === "recall" && ["visited", "done"].includes(entry.status)) {
    res.status(409).json({ error: "A visited token cannot be reopened." });
    return;
  }

  if (action === "recall") {
    for (const other of entries) {
      if (queueIsCurrent(other) && other.id !== entry.id) {
        const otherFrom = other.status;
        other.status = "waiting";
        other.calledAt = null;
        // eslint-disable-next-line no-await-in-loop
        await saveQueueEntry(business.id, other);
        // eslint-disable-next-line no-await-in-loop
        await auditQueueChange(business.id, other, otherFrom, "waiting", actor, "Superseded by recall");
      }
    }
    entry.status = "notified";
    entry.calledAt = new Date().toISOString();
    entry.completedAt = null;
    entry.noShowReason = "";
  } else if (action === "visited" || action === "done") {
    entry.status = "visited";
    entry.completedAt = new Date().toISOString();
  } else {
    entry.status = action === "cancel" ? "cancelled" : "no_show";
    entry.noShowReason = reason || "Skipped by staff";
    entry.completedAt = new Date().toISOString();
  }

  entry.handledByStaffId = actor;
  await saveQueueEntry(business.id, entry);
  await auditQueueChange(business.id, entry, from, entry.status, actor, reason, {
    activityType: `queue_${action}`,
    activityMessage:
      action === "recall"
        ? `Token ${entry.token} recalled`
        : `Token ${entry.token} ${action}`,
    handledByStaffId: actor,
  });
  const after = await readQueueEntries(business.id);
  res.json({
    ...queueOwnerState(business, after),
    ok: true,
    entry: queueEntryForOwner(entry),
  });
});

app.post("/api/owner/queue/reset", requireEntitlement("queue", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const keys = [
    ...(await dbList(queueDayPrefix(business.id, queueToday()))),
    ...(await dbList(queueLegacyPrefix(business.id))),
    `queuecounter/${business.id}/${queueToday()}`,
  ];
  for (const key of keys) await dbDel(key);
  await logActivity({
    type: "queue_reset",
    businessId: business.id,
    actorId: business.owner?.email || "owner",
    actorRole: "owner",
    message: `Queue reset for ${queueToday()}`,
    meta: { removed: keys.length },
  });
  res.json({ ok: true, removed: keys.length, day: queueToday() });
});

app.post("/api/owner/queue/open", requireEntitlement("queue", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  const open = req.body?.open !== false;
  const updated = await saveBusiness({
    ...business,
    queue: { ...business.queue, open },
  });
  await logActivity({
    type: "queue_open",
    businessId: business.id,
    actorId: business.owner?.email || "owner",
    actorRole: "owner",
    message: `Queue ${open ? "opened" : "paused"}`,
    meta: {
      open,
      changes:
        (business.queue?.open !== false) === open
          ? []
          : [{ field: "Queue", before: open ? "Paused" : "Open", after: open ? "Open" : "Paused" }],
    },
  });
  res.json({ ok: true, open: updated.queue.open });
});

/* ------------------------------------------------------------------ */
/* Admin: live waiting queue across businesses                         */
/* ------------------------------------------------------------------ */

/* Q12 in the 13-Dec plan had no column spec. Best judgment: one row per guest
 * token, scoped by day and paginated, so a busy chain cannot stall the admin
 * console. Admin-only: the raw guest contact/device fields stay visible here. */
app.get("/api/admin/queue", requireAdmin, async (req, res) => {
  const validDay = (value) =>
    /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "";
  const requestedDay = validDay(req.query.day);
  const from = validDay(req.query.from) || requestedDay || queueToday();
  const to = validDay(req.query.to) || requestedDay || from;
  const page = Math.max(1, Number.parseInt(String(req.query.page || "1"), 10) || 1);
  const parsedSize = Number.parseInt(String(req.query.pageSize || "20"), 10);
  const pageSize = [10, 20, 50, 100, 500, 1000].includes(parsedSize) ? parsedSize : 20;
  const businessId = String(req.query.businessId || "");

  const businesses = await listBusinesses();
  const names = new Map(businesses.map((business) => [business.id, business.name || ""]));
  const all = [];

  for (const key of await dbList("queue/")) {
    // eslint-disable-next-line no-await-in-loop
    const match = /^queue\/([^/]+)\/(\d{4}-\d{2}-\d{2})\//.exec(key);
    if (!match) continue;
    const [, id, day] = match;
    if (day < from || day > to) continue;
    if (businessId && id !== businessId) continue;
    // eslint-disable-next-line no-await-in-loop
    const entry = await dbGet(key);
    if (!entry || !entry.id) continue;
    all.push({
      id: entry.id,
      businessId: id,
      businessName: names.get(id) || "Unknown business",
      token: entry.token ?? null,
      name: entry.name || "",
      phone: entry.phone || "",
      partySize: entry.partySize ?? null,
      status: entry.status || "waiting",
      day,
      joinedAt: entry.joinedAt || "",
      joinedAtMs: Number(entry.joinedAtMs || 0),
      deviceId: entry.deviceId || "",
      ip: entry.ip || "",
      userAgent: entry.userAgent || "",
    });
  }

  all.sort(
    (a, b) =>
      b.joinedAtMs - a.joinedAtMs || String(a.id).localeCompare(String(b.id))
  );
  const stats = all.reduce(
    (acc, row) => {
      acc[row.status] = (acc[row.status] || 0) + 1;
      return acc;
    },
    { waiting: 0, serving: 0, done: 0, skipped: 0 }
  );
  const rows = all.slice((page - 1) * pageSize, page * pageSize);
  res.json({
    from,
    to,
    day: requestedDay || (from === to ? from : queueToday()),
    total: all.length,
    page,
    pageSize,
    stats,
    rows,
  });
});

/* ------------------------------------------------------------------ */
/* Admin: leads / requirements                                         */
/* ------------------------------------------------------------------ */

app.get("/api/admin/leads", requireAdmin, async (_req, res) => {
  res.json({ leads: await listLeads() });
});

// Opening the leads screen counts as "seen"; only fresh requests light the badge.
app.post("/api/admin/leads/mark-seen", requireAdmin, async (_req, res) => {
  const marked = await markAllLeadsSeen();
  res.json({ marked });
});

app.patch("/api/admin/leads/:id", requireAdmin, async (req, res) => {
  const lead = await updateLead(req.params.id, req.body || {});
  if (!lead) { res.status(404).json({ error: "Lead not found." }); return; }
  await logActivity({ type: "lead_updated", actorId: "admin", actorRole: "admin", message: `Lead updated: ${lead.business || lead.name || lead.id}`, meta:{leadId:lead.id,status:lead.status} });
  res.json({ lead });
});

/* ------------------------------------------------------------------ */
/* Leads (existing)                                                    */
/* ------------------------------------------------------------------ */

const leadSchema = z.object({
  name: z.string().trim().min(2, "Please enter your name.").max(80),
  email: z.string().trim().email("Please enter a valid email.").max(160),
  business: z.string().trim().max(80).optional().default("Other"),
  city: z.string().trim().max(80).optional().default(""),
  phone: z
    .string()
    .trim()
    .max(24)
    .regex(/^[0-9+\-\s()]*$/, "Please enter a valid phone number.")
    .optional()
    .default(""),
  tools: z.array(z.string().trim().max(80)).max(20).optional().default([]),
  products: z.array(z.string().trim().max(60)).max(12).optional().default([]),
  why: z.string().trim().max(800).optional().default(""),
  message: z.string().trim().max(800).optional().default(""),
});

app.post("/api/lead", rateLimit, async (req, res) => {
  // Validate first: an invalid form must never create a stored lead.
  const parsed = leadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: "Please check your details and try again.",
      issues: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const input = parsed.data;
  const products = input.products.length ? input.products : input.tools;
  let lead = await createLead({
    ...input,
    products,
    message: input.message || input.why,
  });
  // Kept for the existing Netlify `silveri-leads` store forwarder; the canonical
  // KV record above is what the admin Leads table reads.
  if (typeof app.locals.onLead === "function") {
    try {
      await app.locals.onLead(lead);
    } catch {
      console.warn(`[lead] mirror persistence failed for ${lead.id}`);
    }
  }

  leadCount += 1;
  console.log(`[lead] received ${lead.id} (${lead.business})`);
  await logActivity({
    type: "lead_created",
    actorId: lead.email || "visitor",
    actorRole: "visitor",
    message: `New requirement: ${lead.business || lead.name || lead.id}`,
    meta: { leadId: lead.id, products: lead.products },
  });
  await notifyAdmin(leadMail(lead));

  const webhook = process.env.LEAD_WEBHOOK_URL;
  if (webhook) {
    try {
      await fetch(webhook, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(lead),
      });
    } catch {
      console.warn(`[lead] webhook delivery failed for ${lead.id}`);
    }
  }

  res.status(201).json({ ok: true, id: lead.id, message: "Lead received." });
});

/* ------------------------------------------------------------------ */
/* Phase G: Digital Reward — points only, OTP + one-time signed QR       */
/* ------------------------------------------------------------------ */

const REWARD_CLAIM_PREFIX = "rewardclaim/";
const REWARD_CUSTOMER_CLAIM_PREFIX = "rewardcustclaim/";
const REWARD_QR_PREFIX = "rewardqr/";
const REWARD_USE_PREFIX = "rewarduse/";
const REWARD_IDEM_PREFIX = "rewardidem/";
const REWARD_CREDIT_PREFIX = "rewardcredit/";
const REWARD_AUDIT_PREFIX = "rewardaudit/";
const REWARD_VERIFY_PREFIX = "rewardverify/";

/** Exactly the same feature map the client console and guest access API use. */
function rewardEnabled(business) {
  const features = Array.isArray(business?.features) ? business.features : [];
  if (features.length > 0) return features.includes("rewards");
  return Boolean(business?.modules?.rewards);
}

function rewardPointsFor(business) {
  const custom = Number(business?.reward?.pointsPerClaim);
  if (Number.isFinite(custom) && custom > 0) return Math.min(10000, Math.floor(custom));
  const configured = Number(process.env.REWARD_POINTS_DEFAULT);
  return Number.isFinite(configured) && configured > 0
    ? Math.min(10000, Math.floor(configured))
    : 10;
}

function rewardPublicUnavailable(res, business) {
  if (sendPublicUnavailable(res, business)) return true;
  if (!rewardEnabled(business)) {
    res.status(403).json({ error: "This business does not have Digital Reward." });
    return true;
  }
  return false;
}

function rewardOwnerUnavailable(req, res, business) {
  if (!rewardEnabled(business)) {
    res.status(403).json({ error: "This business does not have Digital Reward." });
    return true;
  }
  const scope = pinScopeOf(req);
  if (scope && !scope.includes("rewards")) {
    res.status(403).json({ error: "This assistant code does not include Digital Reward." });
    return true;
  }
  return false;
}

/* One engine view for the whole API. A PIN scope can only narrow, never add. */
function entitlementView(business, req) {
  return entitlementBusinessView({
    features: business.features,
    modules: business.modules,
    pinScope: pinScopeOf(req) || undefined,
    tier: business.subscription?.tier || business.tier || "",
    status: business.status || "",
  });
}

async function requireBusinessScope(req, res, next) {
  const business = req.ownerBusiness || (await resolveOwnerBusiness(req));
  if (!business) {
    res.status(401).json({ error: "Missing or invalid access token." });
    return;
  }
  req.ownerBusiness = business;
  next();
}

/** Direct API calls to a product the business did not buy always get a 403. */
function requireEntitlement(product, action = "view") {
  return (req, res, next) => {
    const business = req.ownerBusiness;
    if (!business) {
      res.status(401).json({ error: "Missing or invalid access token." });
      return;
    }
    const role = pinScopeOf(req) ? "client" : "owner";
    if (!entitlementCan(entitlementView(business, req), role, product, action)) {
      res.status(403).json({ error: `This business does not have access to ${product}.` });
      return;
    }
    next();
  };
}

app.get("/api/owner/entitlements", requireBusinessScope, (req, res) => {
  const view = entitlementView(req.ownerBusiness, req);
  const role = pinScopeOf(req) ? "client" : "owner";
  const products = entitlementVisibleProducts(view, role);
  res.json({
    role,
    products,
    can: products.reduce((state, product) => {
      state[product] = {
        view: entitlementCan(view, role, product, "view"),
        write: entitlementCan(view, role, product, "write"),
        manage: entitlementCan(view, role, product, "manage"),
      };
      return state;
    }, {}),
  });
});

async function readRecentPrefixed(prefix, limit = 100) {
  const keys = (await dbList(prefix)).sort().reverse().slice(0, limit);
  const rows = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (row) rows.push(row);
  }
  return rows;
}

/** Real aggregation for the owner dashboard. No numbers are hard-coded. */
app.get("/api/owner/insights", requireBusinessScope, async (req, res) => {
  const business = req.ownerBusiness;
  const role = pinScopeOf(req) ? "client" : "owner";
  const view = entitlementView(business, req);
  const products = entitlementVisibleProducts(view, role);
  const today = queueToday();
  // Scans are bucketed by the UTC date of their stored timestamp, so query
  // that same calendar day for the "today" counter. Queue, claims and credits
  // use the IST business day (queueToday) like the rest of the owner console.
  const scanDay = new Date().toISOString().slice(0, 10);
  const links = storeLinks(business);
  const UX_RANGE_DAYS = 7;
  const uxStartDay = queueDayBefore(today, UX_RANGE_DAYS - 1);
  const uxQueueDays = Array.from({ length: UX_RANGE_DAYS - 1 }, (_, index) =>
    queueDayBefore(today, index + 1)
  );
  const validDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "");
  const rangeFrom = validDay(req.query.from);
  const rangeTo = validDay(req.query.to);
  const showsReview = products.includes("review");
  const showsMenu = products.includes("menu");
  const showsQueue = products.includes("queue");

  const [entries, pins, scans, claimKeys, queueAudit, rewardAudit, creditKeys, uxQueueDaysRows, uxRawEvents] =
    await Promise.all([
      showsQueue ? readQueueEntries(business.id, today) : Promise.resolve([]),
      listPins(business.id),
      readScans({ businessId: business.id, from: scanDay, to: scanDay, limit: 500 }),
      products.includes("rewards") ? dbList(`${REWARD_CLAIM_PREFIX}${business.id}/`) : Promise.resolve([]),
      showsQueue ? readRecentPrefixed(`queueaudit/${business.id}/`) : Promise.resolve([]),
      products.includes("rewards") ? readRecentPrefixed(`${REWARD_AUDIT_PREFIX}${business.id}/`) : Promise.resolve([]),
      products.includes("rewards") ? dbList(`${REWARD_CREDIT_PREFIX}`) : Promise.resolve([]),
      showsQueue
        ? Promise.all(uxQueueDays.map((day) => readQueueEntries(business.id, day)))
        : Promise.resolve([]),
      showsReview || showsMenu
        ? readEvents(restEventPrefix(business.id))
        : Promise.resolve([]),
    ]);

  const claims = [];
  for (const key of claimKeys) {
    // eslint-disable-next-line no-await-in-loop
    const claim = await dbGet(key);
    if (claim) claims.push(claim);
  }
  const credits = [];
  for (const key of creditKeys) {
    // eslint-disable-next-line no-await-in-loop
    const credit = await dbGet(key);
    if (credit?.businessId === business.id) credits.push(credit);
  }
  const isToday = (value) => Boolean(value) && queueDayOf(value) === today;
  const todayCredits = credits.filter((credit) => isToday(credit.createdAt));
  const todayClaims = claims.filter((claim) => isToday(claim.requestedAt));
  const scansByProduct = {};
  for (const product of products) scansByProduct[product] = 0;
  for (const scan of scans) {
    const product = normaliseEntitlementProduct(scan.product || scan.type);
    if (product && product in scansByProduct) scansByProduct[product] += 1;
  }

  // User experience funnel: what guests did after opening a public link over
  // the last 7 days. Pure counts from existing events + queue entries, no PII.
  const uxQueueEntries = new Map();
  for (const entry of [...entries, ...uxQueueDaysRows.flat()]) {
    if (entry?.id) uxQueueEntries.set(entry.id, entry);
  }
  const uxQueue = [...uxQueueEntries.values()];
  const uxEvents = uxRawEvents.filter((event) => {
    const day = queueDayOf(event.ts);
    return day >= uxStartDay && day <= today;
  });
  const countEvents = (...types) =>
    uxEvents.reduce((sum, event) => sum + (types.includes(event.type) ? 1 : 0), 0);
  const reviewScans = countEvents("scan");
  const reviewRated = countEvents("rate");
  const reviewCompleted = countEvents("push", "private");
  const menuOpens = countEvents("menu_view");
  const menuOrders = countEvents("order");
  const queueJoined = uxQueue.length;
  const queueServed = uxQueue.filter((entry) => ["visited", "done"].includes(entry.status)).length;
  const queueLeft = uxQueue.filter((entry) =>
    ["cancelled", "no_show", "skipped"].includes(entry.status)
  ).length;
  const easeEasy = uxEvents.filter(
    (event) => event.type === "ease" && Number(event.rating) >= 4
  ).length;
  const easeHard = uxEvents.filter(
    (event) => event.type === "ease" && Number(event.rating) <= 2
  ).length;
  const percent = (part, base) =>
    base > 0 ? Math.min(100, Math.round((part / base) * 100)) : null;
  const easeTotal = easeEasy + easeHard;
  const ux = {
    rangeDays: UX_RANGE_DAYS,
    review: showsReview
      ? {
          scans: reviewScans,
          rated: reviewRated,
          completed: reviewCompleted,
          ratePct: percent(reviewRated, reviewScans),
          completePct: percent(reviewCompleted, reviewScans),
        }
      : null,
    queue: showsQueue
      ? {
          joined: queueJoined,
          served: queueServed,
          left: queueLeft,
          servedPct: percent(queueServed, queueJoined),
        }
      : null,
    menu: showsMenu
      ? {
          opens: menuOpens,
          orders: menuOrders,
          orderPct: percent(menuOrders, menuOpens),
        }
      : null,
    ease:
      showsReview || showsMenu
        ? {
            easy: easeEasy,
            hard: easeHard,
            total: easeTotal,
            easyPct: percent(easeEasy, easeTotal),
          }
        : null,
  };

  const inRange = (value) => {
    const day = String(value || "").slice(0, 10);
    return (!rangeFrom || day >= rangeFrom) && (!rangeTo || day <= rangeTo);
  };
  const rangeEvents = uxRawEvents.filter((event) => inRange(new Date(event.ts).toISOString()));
  const ratings = rangeEvents.filter((event) => event.type === "rate").map((event) => Number(event.rating) || 0);
  const rangeClaims = claims.filter((claim) => inRange(claim.requestedAt));
  const approvedClaims = rangeClaims.filter((claim) => claim.status === "approved");
  const cards = {
    review: showsReview
      ? {
          scans: rangeEvents.filter((event) => event.type === "scan").length,
          positive: ratings.filter((rating) => rating >= 3).length,
          negative: ratings.filter((rating) => rating > 0 && rating < 3).length,
        }
      : null,
    menu: showsMenu
      ? {
          scans: rangeEvents.filter((event) => event.type === "menu_view").length,
          items: (business.menu?.sections ?? []).reduce((sum, section) => sum + (section.items?.length || 0), 0),
        }
      : null,
    queue: showsQueue
      ? {
          today: entries.length,
          waiting: entries.filter(queueIsWaiting).length,
          visited: entries.filter((entry) => ["visited", "done"].includes(entry.status)).length,
          month: await queueMonthTotal(business.id),
        }
      : null,
    rewards: products.includes("rewards")
      ? {
          claims: rangeClaims.length,
          approved: approvedClaims.length,
          points: approvedClaims.reduce((sum, claim) => sum + (Number(claim.points) || 0), 0),
        }
      : null,
  };

  const checklist = [
    {
      id: "profile",
      label: "Business profile complete",
      state: business.name && (business.phone || business.googleUrl) ? "complete" : "pending",
    },
    {
      id: "products",
      label: "Product(s) activated",
      state: products.length > 0 ? "complete" : "pending",
    },
    {
      id: "links",
      label: "QR links generated",
      state: products.some((product) => Boolean(links[product])) ? "complete" : "pending",
    },
    {
      id: "staff",
      label: "Staff login ready",
      state: pins.length > 0 ? "complete" : "pending",
    },
    {
      id: "rewards",
      label: "Reward approval flow ready",
      state: !products.includes("rewards")
        ? "not_enabled"
        : claims.some(
            (claim) =>
              claim.status === "pending_approval" &&
              Date.now() - new Date(claim.requestedAt || 0).getTime() > 24 * 60 * 60 * 1000
          )
          ? "attention"
          : "complete",
    },
  ];

  const activity = [
    ...queueAudit.map((row) => ({
      id: row.id,
      type: "queue",
      customer: row.mobileMasked || "",
      action: row.activityMessage || `Token ${row.token} ${row.newStatus}`,
      ref: `Token ${row.token}`,
      status: row.newStatus,
      at: row.createdAt || row.timestamp,
    })),
    ...rewardAudit.map((row) => ({
      id: row.id,
      type: "reward",
      customer: row.mobileMasked || "",
      action: `Reward claim ${row.action}`,
      ref: row.claimId,
      status: row.status,
      at: row.createdAt,
    })),
  ]
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
    .slice(0, 12);

  res.json({
    products,
    checklist,
    cards,
    today: {
      visits: entries.length,
      waiting: entries.filter((entry) => ["booked", "waiting"].includes(entry.status)).length,
      served: entries.filter((entry) => ["visited", "done"].includes(entry.status)).length,
      rewardsPending: todayClaims.filter((claim) => claim.status === "pending_approval").length,
      pointsIssued: todayCredits.reduce((sum, credit) => sum + (Number(credit.points) || 0), 0),
      scans: scans.length,
      scansByProduct,
    },
    ux,
    activity,
  });
});

function rewardClaimKey(businessId, claimId) {
  return `${REWARD_CLAIM_PREFIX}${businessId}/${claimId}`;
}
function rewardCreditKey(customerId, claimId) {
  // One append-only key per decided claim. Summing these avoids a shared
  // read-modify-write balance, which could double-credit under concurrent
  // approvals or eventually-consistent blob storage.
  return `${REWARD_CREDIT_PREFIX}${customerId}/${claimId}`;
}
function rewardUseKey(businessId, useId, mobileHash) {
  return `${REWARD_USE_PREFIX}${businessId}/${useId}/${mobileHash}`;
}
function rewardDay(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : queueToday();
}

/** No plaintext mobile, hash or internal key ever leaves the API. */
function rewardPublicClaimView(claim) {
  return {
    id: claim.id,
    businessId: claim.businessId,
    customerId: claim.customerId,
    mobileMasked: claim.mobileMasked || "••••",
    qrId: claim.qrId || "",
    qrScanId: claim.qrScanId || "",
    source: claim.source || "take-reward",
    points: Number(claim.points) || 0,
    status: claim.status,
    requestedAt: claim.requestedAt || "",
    decidedAt: claim.decidedAt || "",
    decidedByStaffId: claim.decidedByStaffId || "",
    decisionReason: claim.decisionReason || "",
  };
}

function rewardOwnerClaimView(claim) {
  return {
    ...rewardPublicClaimView(claim),
    otpVerificationId: claim.otpVerificationId || "",
    idempotencyKey: claim.idempotencyKey || "",
    pointsCredited: Boolean(claim.pointsCredited),
    createdAt: claim.createdAt || claim.requestedAt || "",
  };
}

async function rewardWalletFor(businessId, customerId) {
  let points = 0;
  for (const key of await dbList(`${REWARD_CREDIT_PREFIX}${customerId}/`)) {
    // eslint-disable-next-line no-await-in-loop
    const credit = await dbGet(key);
    if (credit && (!businessId || credit.businessId === businessId)) {
      points += Number(credit.points) || 0;
    }
  }
  const keys = await dbList(`${REWARD_CUSTOMER_CLAIM_PREFIX}${customerId}/`);
  const claims = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const ref = await dbGet(key);
    if (!ref || (businessId && ref.businessId !== businessId)) continue;
    // eslint-disable-next-line no-await-in-loop
    const claim = await dbGet(rewardClaimKey(ref.businessId, ref.claimId));
    if (claim) claims.push(claim);
  }
  claims.sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
  const counts = { pending: 0, approved: 0, rejected: 0 };
  for (const claim of claims) {
    if (claim.status === "pending_approval") counts.pending += 1;
    else if (claim.status === "approved") counts.approved += 1;
    else if (claim.status === "rejected") counts.rejected += 1;
  }
  return {
    businessId,
    customerId,
    points,
    ...counts,
    claims: claims.map(rewardPublicClaimView),
  };
}

async function auditRewardChange(businessId, claim, action, actor, reason, role = "owner") {
  const now = Date.now();
  const key = `${REWARD_AUDIT_PREFIX}${businessId}/${claim.id}/${String(now).padStart(15, "0")}~${randomBytes(3).toString("hex")}`;
  const row = {
    id: key.split("/").pop(),
    businessId,
    claimId: claim.id,
    actorId: String(actor || "owner"),
    actorRole: role,
    action,
    reason: String(reason || "").slice(0, 160),
    points: Number(claim.points) || 0,
    status: claim.status,
    createdAt: new Date(now).toISOString(),
  };
  await dbSet(key, row);
  await logActivity({
    type: `reward_${action}`,
    businessId,
    actorId: row.actorId,
    actorRole: role,
    message: `Reward request ${action} for ${claim.mobileMasked || "a customer"}: ${row.points} points`,
    meta: {
      claimId: claim.id,
      points: row.points,
      changes: ["approved", "rejected"].includes(action)
        ? [{ field: "Status", before: "Waiting for approval", after: action === "approved" ? "Approved" : "Rejected" }]
        : [],
    },
  });
}

function parseRewardQr(token, businessId) {
  const value = String(token || "").trim();
  const [payload, signature = ""] = value.split(".");
  if (!payload || !signature) return null;
  let data = null;
  try {
    data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!data || data.b !== businessId || !data.q) return null;
  const expected = createHmac("sha256", AUTH_SECRET)
    .update(`${data.b}:${data.q}:${data.c || ""}`)
    .digest("base64url");
  const left = Buffer.from(expected);
  const right = Buffer.from(signature);
  if (left.length !== right.length || !timingSafeEqual(left, right)) return null;
  return { qrId: String(data.q).slice(0, 80), campaignId: String(data.c || "").slice(0, 80), signature };
}

/* ------------------------------- Public ------------------------------- */

// Registered before `/:slug` so a wallet request is never read as a store slug.
app.get("/api/public/reward/me", async (req, res) => {
  const payload = rewardCustomer(req, res);
  if (!payload) return;
  const record = await dbGet(`${CUSTOMER_AUTH_PREFIX}${payload.customerId}`);
  if (!record || record.mobileHash !== payload.mobileHash) {
    res.status(401).json({ error: "Customer sign-in required." });
    return;
  }
  const businessId = String(req.query.businessId || req.query.b || "").trim().slice(0, 80);
  if (businessId) {
    const business = await getBusiness(businessId);
    if (!business || rewardPublicUnavailable(res, business)) return;
  }
  const wallet = await rewardWalletFor(businessId, payload.customerId);
  res.json({ ...wallet, mobileMasked: record.mobileMasked });
});

app.get("/api/public/reward/:slug", async (req, res) => {
  const business = await resolvePublicBusiness(req);
  if (!business) {
    res.status(404).json({ error: "Business not found." });
    return;
  }
  if (rewardPublicUnavailable(res, business)) return;
  const qrToken = String(req.query.q || "").trim();
  const parsed = qrToken ? parseRewardQr(qrToken, business.id) : null;
  res.json({
    restaurant: publicBusinessView(business),
    enabled: true,
    loginRequired: otpRequired(),
    otp: { required: otpRequired(), mode: queueOtpMode() },
    points: rewardPointsFor(business),
    qr: parsed
      ? { qrId: parsed.qrId, campaignId: parsed.campaignId, valid: true }
      : qrToken
        ? { valid: false }
        : null,
  });
});

app.post("/api/public/reward/otp", otpLimit, async (req, res) => {
  const parsed = customerPhoneSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid mobile number." });
    return;
  }
  const phone = queuePhone(parsed.data.phone);
  if (phone.length < 10) {
    res.status(400).json({ error: "Please enter a valid 10-digit mobile number." });
    return;
  }
  const businessId = String(req.body?.businessId || req.body?.b || "").trim().slice(0, 80);
  if (businessId) {
    const business = await getBusiness(businessId);
    if (!business || rewardPublicUnavailable(res, business)) return;
  }
  const mode = queueOtpMode();
  if (mode === "off") {
    res.json({ required: false, mode });
    return;
  }
  const business = businessId ? await getBusiness(businessId) : null;
  const key = otpStoreKey("reward", phone);
  const existing = await dbGet(key);
  if (existing && Date.now() - Number(existing.sentAt || 0) < OTP_COOLDOWN_MS) {
    const wait = Math.ceil((OTP_COOLDOWN_MS - (Date.now() - Number(existing.sentAt || 0))) / 1000);
    res.status(429).json({ error: `Please wait ${wait}s before requesting another code.` });
    return;
  }
  const code = String(randomInt(100000, 1000000));
  const record = {
    id: `otp_${randomBytes(4).toString("hex")}`,
    hash: otpCodeHash("reward", phone, code),
    expiresAt: Date.now() + OTP_TTL_MS,
    attempts: 0,
    sentAt: Date.now(),
    channel: mode === "dev" ? "dev" : "pending",
  };
  if (mode === "dev") {
    await dbSet(key, record);
    res.json({ required: true, mode, channel: "dev", ...(devCodeVisible() ? { devCode: code } : {}) });
    return;
  }
  const capped = businessId ? await otpDailyCap(businessId, phone) : "";
  if (capped) {
    res.status(429).json({ error: capped });
    return;
  }
  const delivery = await deliverOtp(phone, code, business?.name || "Silveri", "reward");
  if (!delivery.sent) {
    res.status(502).json({ error: "We could not send the code right now. Please try again." });
    return;
  }
  await dbSet(key, { ...record, channel: delivery.channel });
  res.json({ required: true, mode, channel: delivery.channel });
});

app.post("/api/public/reward/verify", otpLimit, async (req, res) => {
  const parsed = customerPhoneSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Please enter a valid mobile number." });
    return;
  }
  const mode = queueOtpMode();
  const phone = queuePhone(parsed.data.phone);
  // With OTP disabled the phone itself is the sign-in, but it still issues the
  // same one-time verification id so the claim rules stay identical.
  const checked =
    mode === "off" ? { ok: true } : await verifyQueueOtp("reward", phone, String(req.body?.code || ""));
  if (!checked.ok) {
    res.status(401).json({ error: checked.error });
    return;
  }
  const businessId = String(req.body?.businessId || req.body?.b || "").trim().slice(0, 80);
  const record = await findOrCreateCustomer(phone, req.body?.name, businessId);
  const otpVerificationId = `rverify_${randomBytes(6).toString("hex")}`;
  await dbSet(`${REWARD_VERIFY_PREFIX}${otpVerificationId}`, {
    id: otpVerificationId,
    customerId: record.id,
    mobileHash: record.mobileHash,
    businessId: record.lastBusinessId,
    used: false,
    createdAt: new Date().toISOString(),
  });
  const token = signToken({
    role: "customer",
    sessionKind: "customer",
    customerId: record.id,
    mobileHash: record.mobileHash,
    businessId: record.lastBusinessId,
    exp: Date.now() + CUSTOMER_TOKEN_TTL_MS,
  });
  res.json({
    token,
    customerId: record.id,
    name: record.name,
    mobileMasked: record.mobileMasked,
    businessId: record.lastBusinessId,
    otpVerificationId,
  });
});

function rewardCustomer(req, res) {
  const payload = customerPayload(req);
  if (!payload) {
    res.status(401).json({ error: "Customer sign-in required." });
    return null;
  }
  return payload;
}

app.post("/api/public/reward/claim", otpLimit, async (req, res) => {
  const payload = rewardCustomer(req, res);
  if (!payload) return;
  const record = await dbGet(`${CUSTOMER_AUTH_PREFIX}${payload.customerId}`);
  if (!record || record.mobileHash !== payload.mobileHash) {
    res.status(401).json({ error: "Customer sign-in required." });
    return;
  }
  const businessId = String(req.body?.businessId || req.body?.b || payload.businessId || "")
    .trim()
    .slice(0, 80);
  const business = businessId ? await getBusiness(businessId) : null;
  if (!business || rewardPublicUnavailable(res, business)) return;

  // A replay of the same claim must return the original result even if the
  // one-time OTP verification or QR limit has moved on since the first call.
  const earlyIdem = String(req.body?.idempotencyKey || "").trim().slice(0, 120);
  if (earlyIdem) {
    const idemDoc = await dbGet(`${REWARD_IDEM_PREFIX}${business.id}/${earlyIdem}`);
    if (idemDoc) {
      const existing = await dbGet(rewardClaimKey(business.id, idemDoc.claimId));
      if (existing && existing.customerId === payload.customerId) {
        res.json({ claim: rewardPublicClaimView(existing), idempotent: true, points: 0 });
        return;
      }
      res.status(409).json({ error: "That claim request was already used." });
      return;
    }
  }

  const source = ["qr", "take-reward", "manual"].includes(req.body?.source)
    ? req.body.source
    : "take-reward";
  const qrToken = String(req.body?.qr || "").trim();
  let qrId = "";
  let campaignId = "";
  if (qrToken) {
    const parsed = parseRewardQr(qrToken, business.id);
    if (!parsed) {
      res.status(400).json({ error: "This reward QR is not valid." });
      return;
    }
    const qr = await dbGet(`${REWARD_QR_PREFIX}${business.id}/${parsed.qrId}`);
    if (!qr || qr.active === false || qr.signature !== parsed.signature) {
      res.status(400).json({ error: "This reward QR is not active." });
      return;
    }
    const uses = await dbList(`${REWARD_USE_PREFIX}${business.id}/${parsed.qrId}/`);
    if (Number(qr.maxClaims) > 0 && uses.length >= Number(qr.maxClaims)) {
      res.status(409).json({ error: "This reward QR has reached its claim limit." });
      return;
    }
    qrId = parsed.qrId;
    campaignId = parsed.campaignId;
  } else if (source === "qr") {
    res.status(400).json({ error: "Scan a reward QR first." });
    return;
  }

  const verificationId = String(req.body?.otpVerificationId || "").trim().slice(0, 80);
  const verification = verificationId ? await dbGet(`${REWARD_VERIFY_PREFIX}${verificationId}`) : null;
  if (
    !verification ||
    verification.customerId !== payload.customerId ||
    verification.mobileHash !== payload.mobileHash ||
    verification.businessId !== business.id ||
    verification.used
  ) {
    res.status(409).json({ error: "Verify your mobile number before claiming again." });
    return;
  }

  const day = queueToday();
  const useId = qrId || `take-${day}`;
  const useKey = rewardUseKey(business.id, useId, record.mobileHash);
  if (await dbGet(useKey)) {
    res.status(409).json({ error: "You have already claimed this reward." });
    return;
  }
  const defaultIdem = createHash("sha256")
    .update(`${business.id}:${useId}:${record.mobileHash}:${day}`)
    .digest("hex")
    .slice(0, 32);
  const idemKey = String(req.body?.idempotencyKey || "").trim().slice(0, 120) || defaultIdem;
  const idemDoc = await dbGet(`${REWARD_IDEM_PREFIX}${business.id}/${idemKey}`);
  if (idemDoc) {
    const existing = await dbGet(rewardClaimKey(business.id, idemDoc.claimId));
    if (existing && existing.customerId === payload.customerId) {
      res.json({ claim: rewardPublicClaimView(existing), idempotent: true, points: 0 });
      return;
    }
    res.status(409).json({ error: "That claim request was already used." });
    return;
  }

  const now = new Date().toISOString();
  const claimId = `claim_${randomBytes(8).toString("hex")}`;
  const claim = {
    id: claimId,
    businessId: business.id,
    customerId: payload.customerId,
    mobileHash: record.mobileHash,
    mobileMasked: record.mobileMasked,
    qrId,
    qrScanId: qrToken ? `${qrId}:${record.mobileHash}` : "",
    campaignId,
    source,
    points: rewardPointsFor(business),
    status: "pending_approval",
    requestedAt: now,
    createdAt: now,
    decidedAt: "",
    decidedByStaffId: "",
    decisionReason: "",
    otpVerificationId: verificationId,
    idempotencyKey: idemKey,
    pointsCredited: false,
  };
  await dbSet(useKey, {
    id: `use_${randomBytes(6).toString("hex")}`,
    qrId: useId,
    businessId: business.id,
    mobileHash: record.mobileHash,
    claimId,
    usedAt: now,
    status: "reserved",
  });
  await dbSet(rewardClaimKey(business.id, claimId), claim);
  await dbSet(`${REWARD_CUSTOMER_CLAIM_PREFIX}${payload.customerId}/${claimId}`, {
    businessId: business.id,
    claimId,
  });
  await dbSet(`${REWARD_IDEM_PREFIX}${business.id}/${idemKey}`, {
    claimId,
    customerId: payload.customerId,
    createdAt: now,
  });
  await dbSet(`${REWARD_VERIFY_PREFIX}${verificationId}`, { ...verification, used: true, claimId });
  await auditRewardChange(business.id, claim, "submitted", "customer", "", "customer");
  res.status(201).json({ claim: rewardPublicClaimView(claim), idempotent: false, points: 0 });
});

/* -------------------------------- Owner ------------------------------- */

app.post("/api/owner/reward/qr", requireEntitlement("rewards", "manage"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const campaignId = String(req.body?.campaignId || "").trim().slice(0, 80);
  const parsedMax = Number(req.body?.maxClaims);
  const maxClaims = Number.isFinite(parsedMax) && parsedMax > 0 ? Math.min(100000, Math.floor(parsedMax)) : 0;
  const qrId = `qr_${randomBytes(8).toString("hex")}`;
  const signature = createHmac("sha256", AUTH_SECRET)
    .update(`${business.id}:${qrId}:${campaignId}`)
    .digest("base64url");
  const payload = Buffer.from(
    JSON.stringify({ b: business.id, q: qrId, c: campaignId })
  ).toString("base64url");
  const token = `${payload}.${signature}`;
  await dbSet(`${REWARD_QR_PREFIX}${business.id}/${qrId}`, {
    id: qrId,
    businessId: business.id,
    campaignId,
    signature,
    active: true,
    maxClaims,
    createdAt: new Date().toISOString(),
  });
  await logActivity({
    type: "reward_qr_created",
    businessId: business.id,
    actorId: business.owner?.email || "owner",
    actorRole: pinScopeOf(req) ? "client" : "owner",
    message: `Reward QR created: ${qrId}`,
    meta: { qrId, campaignId, maxClaims },
  });
  res.status(201).json({
    qrId,
    signature,
    token,
    campaignId,
    maxClaims: maxClaims || null,
    active: true,
    url: `/reward/${encodeURIComponent(business.slug)}?q=${encodeURIComponent(token)}`,
  });
});

/** Rewards of every business that has the product, for the admin console. */
app.get("/api/admin/rewards", requireAdmin, async (req, res) => {
  const validDay = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(String(value || "")) ? String(value) : "");
  const from = validDay(req.query.from);
  const to = validDay(req.query.to);
  const status = String(req.query.status || "");
  const wanted = new Set(String(req.query.businessIds || "").split(",").filter(Boolean));
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize) || 25));
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const businesses = (await listBusinesses()).filter(
    (business) => rewardEnabled(business) && (!wanted.size || wanted.has(business.id))
  );
  const claims = (
    await Promise.all(
      businesses.map(async (business) => {
        const keys = await dbList(`${REWARD_CLAIM_PREFIX}${business.id}/`);
        const rows = await Promise.all(keys.map((key) => dbGet(key)));
        return rows.filter(Boolean).map((claim) => ({ claim, businessName: business.name }));
      })
    )
  )
    .flat()
    .filter(({ claim }) => {
      const day = String(claim.createdAt || claim.requestedAt || "").slice(0, 10);
      return (!from || day >= from) && (!to || day <= to);
    });
  const approved = claims.filter(({ claim }) => claim.status === "approved");
  const matching = claims
    .filter(({ claim }) => !status || claim.status === status)
    .sort((x, y) => String(y.claim.createdAt).localeCompare(String(x.claim.createdAt)));
  const rows = await Promise.all(
    matching.slice((page - 1) * pageSize, page * pageSize).map(async ({ claim, businessName }) => ({
      id: claim.id,
      businessId: claim.businessId,
      businessName,
      name: (await dbGet(`${CUSTOMER_AUTH_PREFIX}${claim.customerId}`))?.name || "",
      mobileMasked: claim.mobileMasked || "",
      points: Number(claim.points) || 0,
      status: claim.status,
      createdAt: claim.createdAt || claim.requestedAt || "",
    }))
  );
  res.json({
    summary: {
      businesses: businesses.length,
      pending: claims.filter(({ claim }) => claim.status === "pending_approval").length,
      approved: approved.length,
      points: approved.reduce((sum, { claim }) => sum + (Number(claim.points) || 0), 0),
    },
    rows,
    total: matching.length,
    page,
    pageSize,
  });
});

app.get("/api/owner/reward/claims", requireEntitlement("rewards", "view"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const status = String(req.query.status || "").trim();
  const rows = [];
  for (const key of await dbList(`${REWARD_CLAIM_PREFIX}${business.id}/`)) {
    // eslint-disable-next-line no-await-in-loop
    const claim = await dbGet(key);
    if (!claim) continue;
    if (status && claim.status !== status) continue;
    rows.push(rewardOwnerClaimView(claim));
  }
  rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  res.json({ claims: rows.slice(0, 200), total: rows.length });
});

/** One row per customer of this business, with the request that still needs a decision. */
app.get("/api/owner/reward/users", requireEntitlement("rewards", "view"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const search = String(req.query.search || "").trim().toLowerCase().slice(0, 60);
  const status = String(req.query.status || "");
  const pageSize = Math.min(100, Math.max(5, Number(req.query.pageSize) || 25));
  const page = Math.max(1, Math.floor(Number(req.query.page) || 1));
  const keys = await dbList(`${REWARD_CLAIM_PREFIX}${business.id}/`);
  const byCustomer = new Map();
  for (const claim of (await Promise.all(keys.map((key) => dbGet(key)))).filter(Boolean)) {
    byCustomer.set(claim.customerId, [...(byCustomer.get(claim.customerId) || []), claim]);
  }
  const users = await Promise.all(
    [...byCustomer].map(async ([customerId, claims]) => {
      claims.sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
      const pending = claims.filter((claim) => claim.status === "pending_approval");
      const approved = claims.filter((claim) => claim.status === "approved");
      const visits = (
        await Promise.all((await dbList(`custlog/${customerId}/`)).map((key) => dbGet(key)))
      ).filter((visit) => visit?.businessId === business.id && ["visited", "done"].includes(visit.status));
      // A day counts once, even when the guest used the queue and asked for a reward.
      const days = new Map();
      for (const at of [...claims.map((claim) => claim.requestedAt), ...visits.map((visit) => visit.joinedAt)]) {
        if (at) days.set(queueDayOf(at), String(at));
      }
      return {
        customerId,
        name: (await dbGet(`${CUSTOMER_AUTH_PREFIX}${customerId}`))?.name || "",
        mobileMasked: claims[0].mobileMasked || "",
        visits: days.size,
        rewards: approved.length,
        points: approved.reduce((sum, claim) => sum + (Number(claim.points) || 0), 0),
        lastVisit: [...days.values()].sort().pop() || "",
        status: pending.length ? "pending_approval" : claims[0].status,
        pending: pending.length,
        claim: pending.length ? { id: pending.at(-1).id, points: Number(pending.at(-1).points) || 0 } : null,
      };
    })
  );
  const matching = users
    .filter(
      (user) =>
        (!status || user.status === status) &&
        (!search || `${user.name} ${user.mobileMasked}`.toLowerCase().includes(search))
    )
    .sort((a, b) => Number(Boolean(b.claim)) - Number(Boolean(a.claim)) || b.lastVisit.localeCompare(a.lastVisit));
  res.json({
    rows: matching.slice((page - 1) * pageSize, page * pageSize),
    total: matching.length,
    page,
    pageSize,
  });
});

app.get("/api/owner/reward/summary", requireEntitlement("rewards", "view"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const summary = {
    pending: 0,
    approved: 0,
    rejected: 0,
    total: 0,
    pointsIssued: 0,
    pointsPerClaim: rewardPointsFor(business),
  };
  for (const key of await dbList(`${REWARD_CLAIM_PREFIX}${business.id}/`)) {
    // eslint-disable-next-line no-await-in-loop
    const claim = await dbGet(key);
    if (!claim) continue;
    summary.total += 1;
    if (claim.status === "pending_approval") summary.pending += 1;
    else if (claim.status === "approved") {
      summary.approved += 1;
      summary.pointsIssued += Number(claim.points) || 0;
    } else if (claim.status === "rejected") summary.rejected += 1;
  }
  res.json(summary);
});

app.get("/api/owner/reward/audit", requireEntitlement("rewards", "view"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const keys = (await dbList(`${REWARD_AUDIT_PREFIX}${business.id}/`)).sort().reverse();
  const rows = [];
  for (const key of keys.slice(0, 100)) {
    // eslint-disable-next-line no-await-in-loop
    const row = await dbGet(key);
    if (row) rows.push(row);
  }
  res.json({ rows });
});

app.post("/api/owner/reward/:id/approve", requireEntitlement("rewards", "operate"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const claimId = String(req.params.id || "").trim().slice(0, 80);
  const claim = await dbGet(rewardClaimKey(business.id, claimId));
  if (!claim) {
    res.status(404).json({ error: "Reward claim not found." });
    return;
  }
  if (claim.status !== "pending_approval") {
    res.status(409).json({ error: "This claim has already been decided." });
    return;
  }
  const actor = pinScopeOf(req) ? req.pinScope?.[0] || "staff" : business.owner?.email || "owner";
  const role = pinScopeOf(req) ? "client" : "owner";
  const now = new Date().toISOString();
  // Idempotent by claim id: a retried approval overwrites the same key with the
  // same value instead of adding a second credit.
  await dbSet(rewardCreditKey(claim.customerId, claim.id), {
    claimId: claim.id,
    businessId: business.id,
    customerId: claim.customerId,
    points: Number(claim.points) || 0,
    createdAt: now,
  });
  claim.pointsCredited = true;
  claim.status = "approved";
  claim.decidedAt = now;
  claim.decidedByStaffId = actor;
  claim.decisionReason = "";
  await dbSet(rewardClaimKey(business.id, claim.id), claim);
  const useKey = rewardUseKey(
    business.id,
    claim.qrId || `take-${rewardDay(claim.requestedAt)}`,
    claim.mobileHash
  );
  const use = await dbGet(useKey);
  if (use) await dbSet(useKey, { ...use, status: "consumed", claimId: claim.id });
  await auditRewardChange(business.id, claim, "approved", actor, "", role);
  res.json({
    ok: true,
    claim: rewardOwnerClaimView(claim),
    wallet: await rewardWalletFor(business.id, claim.customerId),
  });
});

app.post("/api/owner/reward/:id/reject", requireEntitlement("rewards", "operate"), async (req, res) => {
  const business = await resolveOwnerBusiness(req);
  if (!business || rewardOwnerUnavailable(req, res, business)) return;
  const claimId = String(req.params.id || "").trim().slice(0, 80);
  const claim = await dbGet(rewardClaimKey(business.id, claimId));
  if (!claim) {
    res.status(404).json({ error: "Reward claim not found." });
    return;
  }
  if (claim.status !== "pending_approval") {
    res.status(409).json({ error: "This claim has already been decided." });
    return;
  }
  const reason = String(req.body?.reason || "").trim().slice(0, 160);
  if (!reason) {
    res.status(400).json({ error: "Add a reason before rejecting a reward claim." });
    return;
  }
  const actor = pinScopeOf(req) ? req.pinScope?.[0] || "staff" : business.owner?.email || "owner";
  const role = pinScopeOf(req) ? "client" : "owner";
  const now = new Date().toISOString();
  claim.status = "rejected";
  claim.decidedAt = now;
  claim.decidedByStaffId = actor;
  claim.decisionReason = reason;
  await dbSet(rewardClaimKey(business.id, claim.id), claim);
  // Rejection consumes the QR/mobile use too: a guest cannot keep retrying the
  // same reward until a different answer appears.
  const useKey = rewardUseKey(
    business.id,
    claim.qrId || `take-${rewardDay(claim.requestedAt)}`,
    claim.mobileHash
  );
  const use = await dbGet(useKey);
  if (use) await dbSet(useKey, { ...use, status: "consumed", claimId: claim.id });
  await auditRewardChange(business.id, claim, "rejected", actor, reason, role);
  res.json({ ok: true, claim: rewardOwnerClaimView(claim) });
});

app.use((_req, res) => {
  res.status(404).json({ error: "Not found." });
});




