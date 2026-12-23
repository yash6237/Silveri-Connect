/**
 * "What was it before, what is it now" rows for the activity log.
 *
 * Every helper returns `[{ field, before, after }]` with only the values that
 * really changed, already turned into short readable text. Contact numbers are
 * compared in full but stored masked, so the log never keeps a full number.
 */
const MAX_CHANGES = 40;
const MAX_TEXT = 160;

function text(value) {
  if (value === null || value === undefined || value === "") return "";
  if (typeof value === "boolean") return value ? "On" : "Off";
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(", ").slice(0, MAX_TEXT);
  return String(value).slice(0, MAX_TEXT);
}

function maskPhone(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits ? `•••• ${digits.slice(-4)}` : "";
}

function capped(changes) {
  if (changes.length <= MAX_CHANGES) return changes;
  const hidden = changes.length - (MAX_CHANGES - 1);
  return [
    ...changes.slice(0, MAX_CHANGES - 1),
    { field: "More changes", before: "", after: `${hidden} more` },
  ];
}

const same = (a, b) => JSON.stringify(a ?? "") === JSON.stringify(b ?? "");

function diff(before, after, fields) {
  const changes = [];
  for (const [field, get, format = text] of fields) {
    const old = get(before);
    const now = get(after);
    if (same(old, now)) continue;
    changes.push({ field, before: format(old), after: format(now) });
  }
  return changes;
}

const BUSINESS_FIELDS = [
  ["Business name", (b) => b.name],
  ["Address", (b) => b.address],
  ["Google link", (b) => b.googleUrl],
  ["Brand", (b) => b.brandName],
  ["Store number", (b) => b.storeNumber],
  ["Store code", (b) => b.storeCode],
  ["City", (b) => b.city],
  ["Area", (b) => b.area],
  ["Phone", (b) => b.phone, maskPhone],
  ["WhatsApp", (b) => b.whatsapp, maskPhone],
  ["Hours", (b) => b.hours],
  ["Cuisine", (b) => b.cuisine],
  ["Logo", (b) => b.logo, (value) => (value ? "Logo set" : "")],
  ["Minutes per guest", (b) => b.avgServiceMin],
  ["Owner name", (b) => b.ownerName],
  ["Category", (b) => b.category],
  ["Services", (b) => b.services || []],
  ["Latitude", (b) => b.geo?.lat],
  ["Longitude", (b) => b.geo?.lng],
];

const PLAN_FIELDS = [
  ["Status", (b) => b.status],
  ["Plan", (b) => b.subscription?.planLabel || b.subscription?.plan],
  ["Amount", (b) => b.subscription?.amount || 0],
  ["Start date", (b) => b.subscription?.startDate],
  ["End date", (b) => b.subscription?.endDate],
  ["QR Review", (b) => Boolean(b.modules?.review)],
  ["Digital Menu", (b) => Boolean(b.modules?.menu)],
  ["Waiting Queue", (b) => Boolean(b.modules?.queue)],
  ["Digital Rewards", (b) => Boolean(b.modules?.rewards)],
];

export function businessDetailChanges(before, after) {
  return diff(before, after, BUSINESS_FIELDS);
}

export function businessPlanChanges(before, after) {
  return diff(before, after, PLAN_FIELDS);
}

const ITEM_FIELDS = [
  ["name", (item) => item.name],
  ["price", (item) => item.price],
  ["description", (item) => item.description],
  ["photo", (item) => item.image, (value) => (value ? "Photo set" : "")],
  ["type", (item) => item.diet],
  ["status", itemStatus],
];

function itemStatus(item) {
  if (item.active === false) return "Disabled";
  return item.outOfStock ? "Out of stock" : "Active";
}

export function menuChanges(before, after) {
  const changes = [];
  const oldSections = new Map((before || []).map((section) => [section.id, section]));
  const itemsOf = (sections) =>
    new Map(
      (sections || []).flatMap((section) =>
        (section.items || []).map((item) => [item.id, { ...item, section: section.name }])
      )
    );
  const oldItems = itemsOf(before);
  const newItems = itemsOf(after);

  for (const section of after || []) {
    const old = oldSections.get(section.id);
    oldSections.delete(section.id);
    if (!old) changes.push({ field: "Category added", before: "", after: text(section.name) });
    else if (old.name !== section.name) {
      changes.push({ field: "Category name", before: text(old.name), after: text(section.name) });
    }
    if (old && (old.active === false) !== (section.active === false)) {
      const [before, after] = old.active === false ? ["Disabled", "Active"] : ["Active", "Disabled"];
      changes.push({ field: `${text(section.name)} (status)`, before, after });
    }
  }
  for (const old of oldSections.values()) {
    changes.push({ field: "Category deleted", before: text(old.name), after: "" });
  }
  for (const [id, item] of newItems) {
    const old = oldItems.get(id);
    if (!old) {
      changes.push({
        field: "Item added",
        before: "",
        after: text([item.name, item.price].filter(Boolean).join(" · ")),
      });
      continue;
    }
    for (const change of diff(old, item, [...ITEM_FIELDS, ["category", (row) => row.section]])) {
      // A renamed category is already one row above; do not repeat it per item.
      if (change.field === "category" && !movedSection(before, after, id)) continue;
      changes.push({ ...change, field: `${text(old.name)} (${change.field})` });
    }
  }
  for (const [id, item] of oldItems) {
    if (!newItems.has(id)) {
      changes.push({
        field: "Item deleted",
        before: text([item.name, item.price].filter(Boolean).join(" · ")),
        after: "",
      });
    }
  }
  return capped(changes);
}

function movedSection(before, after, itemId) {
  const find = (sections) =>
    (sections || []).find((section) => (section.items || []).some((item) => item.id === itemId))?.id;
  return find(before) !== find(after);
}

export function reviewTextChanges(before, after) {
  const changes = [];
  for (const star of ["5", "4", "3", "2", "1"]) {
    const old = before?.[star] || [];
    const now = after?.[star] || [];
    const removed = old.filter((line) => !now.includes(line));
    const added = now.filter((line) => !old.includes(line));
    for (let i = 0; i < Math.max(removed.length, added.length); i += 1) {
      changes.push({ field: `${star}★ text`, before: text(removed[i]), after: text(added[i]) });
    }
  }
  return capped(changes);
}

export function planCatalogueChanges(before, after) {
  const changes = [];
  const old = new Map((before || []).map((plan) => [plan.id, plan]));
  for (const plan of after || []) {
    const previous = old.get(plan.id);
    old.delete(plan.id);
    if (!previous) {
      changes.push({ field: "Plan added", before: "", after: text(`${plan.label} · ₹${plan.price}`) });
      continue;
    }
    for (const change of diff(previous, plan, [
      ["name", (row) => row.label],
      ["description", (row) => row.description],
      ["points", (row) => row.points || []],
      ...[
        ["monthly price", "monthly"],
        ["quarterly price", "quarterly"],
        ["half-yearly price", "halfYearly"],
        ["yearly price", "yearly"],
      ].map(([name, key]) => [name, (row) => row.prices?.[key] ?? "", (value) => (value ? `₹${value}` : "Not offered")]),
      // Older plans with other lengths (for example 2 months) have no duration price.
      ["price", (row) => (Object.values(row.prices || {}).some(Boolean) ? "" : Number(row.price) || 0)],
      ["months", (row) => (Object.values(row.prices || {}).some(Boolean) ? "" : row.months)],
      ["active", (row) => row.active !== false],
      ["products", (row) => row.features || []],
    ])) {
      changes.push({ ...change, field: `${text(previous.label)} (${change.field})` });
    }
  }
  for (const plan of old.values()) {
    changes.push({ field: "Plan removed", before: text(plan.label), after: "" });
  }
  return capped(changes);
}

export function categoryChanges(before, after) {
  const changes = [];
  const old = new Map((before || []).map((item) => [item.id, item]));
  for (const item of after || []) {
    const previous = old.get(item.id);
    old.delete(item.id);
    if (!previous) {
      changes.push({ field: "Category added", before: "", after: text(item.label) });
      continue;
    }
    for (const change of diff(previous, item, [
      ["name", (row) => row.label],
      ["active", (row) => row.active !== false],
    ])) {
      changes.push({ ...change, field: `${text(previous.label)} (${change.field})` });
    }
  }
  for (const item of old.values()) {
    changes.push({ field: "Category deleted", before: text(item.label), after: "" });
  }
  return capped(changes);
}
