export type EntitlementRole = "owner" | "client" | "customer" | "public";
export type EntitlementAction = "view" | "operate" | "write" | "manage";

export interface EntitlementBusiness {
  features?: string[] | null;
  modules?: Record<string, boolean> | null;
  pinScope?: string[] | null;
  tier?: string;
  status?: string;
  subscription?: { tier?: string } | null;
}

export const PRODUCT_KEYS: string[];
export function normaliseProduct(product: string): string;
export function scopeFromFeatures(
  features?: string[] | null,
  modules?: Record<string, boolean> | null,
  pinScope?: string[] | null
): Record<string, boolean>;
export function businessView(
  business?: EntitlementBusiness | null,
  role?: EntitlementRole
): EntitlementBusiness;
export function isSingleProduct(business?: EntitlementBusiness | null): boolean;
export function visibleProducts(
  business?: EntitlementBusiness | null,
  role?: EntitlementRole
): string[];
export function can(
  business?: EntitlementBusiness | null,
  role?: EntitlementRole,
  product?: string,
  action?: EntitlementAction
): boolean;
