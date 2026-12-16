import { dbDel, dbGet, dbList, dbSet } from "./store.js";

/**
 * Leads / pricing requirement requests. Stored as leads/<id>.
 */
const PREFIX = "leads/";

function clean(value, max = 200) { return String(value || "").trim().slice(0, max); }

export async function createLead(input) {
  const id = `lead_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  const lead = {
    id,
    name: clean(input?.name, 120),
    email: clean(input?.email, 160).toLowerCase(),
    phone: clean(input?.phone, 30),
    business: clean(input?.business, 120),
    city: clean(input?.city, 80),
    products: Array.isArray(input?.products) ? input.products.map((p) => clean(p, 60)).filter(Boolean).slice(0, 12) : [],
    message: clean(input?.message || input?.why, 800),
    status: "new",
    createdAt: new Date().toISOString(),
  };
  await dbSet(`${PREFIX}${id}`, lead);
  return lead;
}

export async function listLeads() {
  const keys = (await dbList(PREFIX)).sort().reverse();
  const rows = [];
  for (const key of keys) {
    // eslint-disable-next-line no-await-in-loop
    const value = await dbGet(key);
    if (value) rows.push(value);
  }
  return rows;
}

export async function updateLead(id, patch) {
  const key = `${PREFIX}${id}`;
  const current = await dbGet(key);
  if (!current) return null;
  const next = {
    ...current,
    status: ["new", "contacted", "converted"].includes(patch?.status) ? patch.status : current.status,
    note: clean(patch?.note ?? current.note ?? "", 400),
    updatedAt: new Date().toISOString(),
  };
  await dbSet(key, next);
  return next;
}

export async function deleteLead(id) { await dbDel(`${PREFIX}${id}`); }
