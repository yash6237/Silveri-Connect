import {
  businessDetailChanges,
  businessPlanChanges,
  planCatalogueChanges,
  reviewTextChanges,
} from "./activity-changes.js";
import { getBusiness } from "./business.js";
import { findPlan, readPlanDoc } from "./plans.js";
import { listPins } from "./pins.js";
import { getSignup } from "./signup.js";

/**
 * Readable text for a staff admin's pending request: what they want to do, on
 * which business, and which values change. It is saved with the request, so the
 * "before" values are the ones that were live when the admin asked.
 */

const TITLES = [
  ["POST", /^\/restaurants$/, "Add a business"],
  ["PATCH", /^\/restaurants\/[^/]+$/, "Edit business"],
  ["POST", /^\/restaurants\/bulk$/, "Edit several businesses"],
  ["DELETE", /^\/restaurants\/[^/]+$/, "Delete business"],
  ["POST", /^\/restaurants\/[^/]+\/qrs$/, "Add a QR code"],
  ["POST", /^\/restaurants\/[^/]+\/pool\/refresh$/, "Refresh AI review texts"],
  ["PUT", /^\/restaurants\/[^/]+\/review-texts$/, "Edit review texts"],
  ["POST", /^\/restaurants\/[^/]+\/review-texts\/reset$/, "Reset review texts"],
  ["POST", /^\/restaurants\/[^/]+\/send-renewal-mail$/, "Send renewal email"],
  ["POST", /^\/restaurants\/[^/]+\/logo$/, "Change business logo"],
  ["PUT", /^\/plans$/, "Edit plan catalogue"],
  ["PUT", /^\/settings$/, "Change platform settings"],
  ["POST", /^\/renewals\/[^/]+\/dismiss$/, "Dismiss a renewal request"],
  ["POST", /^\/signups\/[^/]+\/approve$/, "Approve a signup"],
  ["POST", /^\/signups\/[^/]+\/reject$/, "Reject a signup"],
  ["POST", /^\/pins$/, "Add an assistant"],
  ["PUT", /^\/pins\/[^/]+\/rotate$/, "Give an assistant a new code"],
  ["POST", /^\/pins\/[^/]+\/extend$/, "Extend assistant access"],
  ["POST", /^\/pins\/[^/]+\/revoke$/, "Revoke an assistant"],
  ["POST", /^\/pins\/[^/]+\/restore$/, "Cancel an assistant's revoke"],
  ["POST", /^\/seed-credentials$/, "Generate a test login"],
  ["POST", /^\/users$/, "Add a customer"],
  ["PATCH", /^\/users\/[^/]+$/, "Edit a customer"],
  ["DELETE", /^\/users\/[^/]+$/, "Delete a customer"],
  ["POST", /^\/review-categories$/, "Add a review category"],
  ["PATCH", /^\/review-categories\/[^/]+$/, "Edit a review category"],
  ["DELETE", /^\/review-categories\/[^/]+$/, "Delete a review category"],
  ["PATCH", /^\/leads\/[^/]+$/, "Update a lead"],
  ["POST", /^\/expire-subscriptions$/, "Run the plan expiry check"],
];

const FIELD_LABELS = {
  label: "Name",
  name: "Name",
  email: "Email",
  phone: "Phone",
  scope: "Products",
  expiryDays: "Days",
  days: "Days",
  until: "Until",
  purpose: "Page",
  status: "Status",
  active: "Active",
  note: "Note",
  ownerEmail: "Owner email",
  plan: "Plan",
  type: "Type",
  graceDays: "Grace days",
  retentionDays: "Keep data (days)",
  reminderDays: "Reminder days",
  remindersOn: "Reminders",
  city: "City",
};

function simpleChanges(body, before = {}) {
  return Object.entries(body || {})
    .filter(([key, value]) => FIELD_LABELS[key] && value !== "" && typeof value !== "object")
    .map(([key, value]) => {
      const show = (item) => {
        if (item === undefined || item === null || item === "") return "";
        if (typeof item === "boolean") return item ? "On" : "Off";
        if (key === "phone") return `•••• ${String(item).slice(-4)}`;
        return String(item).slice(0, 160);
      };
      return { field: FIELD_LABELS[key], before: show(before[key]), after: show(value) };
    })
    .filter((change) => change.before !== change.after);
}

async function patchChanges(business, body) {
  const sub = business.subscription || {};
  const plan = body.plan ? await findPlan(String(body.plan)) : null;
  const next = {
    ...business,
    ...body,
    modules: { ...business.modules, ...(body.modules || {}) },
    subscription: {
      ...sub,
      ...(body.plan !== undefined ? { plan: body.plan, planLabel: plan?.label || "" } : {}),
      ...(body.amount !== undefined ? { amount: body.amount } : {}),
      ...(body.startDate !== undefined ? { startDate: body.startDate } : {}),
      ...(body.endDate !== undefined ? { endDate: body.endDate } : {}),
    },
  };
  return [...businessDetailChanges(business, next), ...businessPlanChanges(business, next)];
}

export async function describeApproval({ method, path, body = {} }, settings = {}) {
  const [pathname, query = ""] = String(path || "").split("?");
  const route = pathname.replace(/^\/api\/admin/, "") || "/";
  const title =
    TITLES.find(([verb, pattern]) => verb === method && pattern.test(route))?.[2] || "Change in the admin console";
  const id = decodeURIComponent(route.split("/")[2] || "");
  const section = route.split("/")[1];

  let businesses = [];
  let changes = null;
  if (section === "restaurants" && id === "bulk") {
    businesses = await Promise.all((body.ids || []).slice(0, 20).map((item) => getBusiness(String(item))));
    changes = businesses[0] ? await patchChanges(businesses.find(Boolean), body.patch || {}) : [];
  } else if (section === "restaurants" && id) {
    const business = await getBusiness(id);
    businesses = [business];
    if (business && method === "PATCH") changes = await patchChanges(business, body);
    if (business && method === "PUT" && route.endsWith("/review-texts")) {
      changes = reviewTextChanges(business.review?.texts, body.texts);
    }
  } else if (section === "pins" && id) {
    const pin = (await listPins()).find((row) => row.id === id);
    businesses = [pin ? await getBusiness(pin.businessId) : null];
  } else if (section === "signups" && id) {
    const signup = await getSignup(id);
    if (signup) businesses = [{ name: signup.businessName }];
  } else if (section === "plans") {
    changes = planCatalogueChanges((await readPlanDoc())?.items || [], body.plans || []);
  } else if (section === "settings") {
    changes = simpleChanges(body, settings);
  }
  if (!businesses.length) {
    const businessId = body.businessId || new URLSearchParams(query).get("businessId");
    if (businessId) businesses = [await getBusiness(String(businessId))];
  }
  return {
    title,
    business: businesses.filter(Boolean).map((row) => row.name).join(", "),
    changes: (changes || simpleChanges(body)).slice(0, 40),
  };
}
