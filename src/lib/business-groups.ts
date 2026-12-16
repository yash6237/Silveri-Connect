import type { Restaurant } from "./app-api";

/**
 * Admin-only helper for the "same owner, several businesses" case.
 * Grouping is by login email or by the contact number saved on the business.
 * Nothing here is sent to an external service; it only reshapes admin data.
 */

export type BusinessGroupKind = "email" | "phone";

export type BusinessGroup = {
  key: string;
  kind: BusinessGroupKind;
  value: string;
  businesses: Restaurant[];
};

export function normalizeOwnerEmail(value?: string): string {
  const email = String(value || "").trim().toLowerCase();
  return email.includes("@") ? email : "";
}

export function normalizeContactPhone(value?: string): string {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export function findLinkedGroups(restaurants: Restaurant[]): BusinessGroup[] {
  const groups = new Map<string, BusinessGroup>();

  const add = (rest: Restaurant, kind: BusinessGroupKind, value: string) => {
    if (!value) return;
    const key = `${kind}:${value}`;
    const group = groups.get(key) || { key, kind, value, businesses: [] };
    if (!group.businesses.some((item) => item.id === rest.id)) group.businesses.push(rest);
    groups.set(key, group);
  };

  for (const rest of restaurants) {
    add(rest, "email", normalizeOwnerEmail(rest.owner?.email));
    add(rest, "phone", normalizeContactPhone(rest.phone));
  }

  return Array.from(groups.values())
    .filter((group) => group.businesses.length > 1)
    .sort(
      (a, b) =>
        b.businesses.length - a.businesses.length || a.value.localeCompare(b.value)
    );
}

export function groupLabelsByBusiness(groups: BusinessGroup[]): Record<string, string[]> {
  const labels: Record<string, string[]> = {};
  for (const group of groups) {
    const label = `${group.kind === "email" ? "Email" : "Phone"} ×${group.businesses.length}`;
    for (const rest of group.businesses) {
      labels[rest.id] = labels[rest.id] || [];
      if (!labels[rest.id].includes(label)) labels[rest.id].push(label);
    }
  }
  return labels;
}

export function linkedBusinessIds(groups: BusinessGroup[]): string[] {
  const ids = new Set<string>();
  for (const group of groups) {
    for (const rest of group.businesses) ids.add(rest.id);
  }
  return Array.from(ids);
}
