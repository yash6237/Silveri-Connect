import type { PlanDuration, PlanPrices } from "./plans";
export type RatingValue = 1 | 2 | 3 | 4 | 5;

export type Stats = {
  scans: number;
  selects: number;
  pushes: number;
  private: number;
  clicks: number;
  byRating: Record<string, number>;
};

export type QrRecord = {
  id: string;
  label: string;
  purpose?: "review" | "menu" | "queue";
  code?: string;
  shortUrl?: string;
  createdAt: string;
  stats: Stats;
};

export type RecentEvent = {
  ts: string;
  type: string;
  rating: number | null;
  review?: string | null;
  qrId: string | null;
  restaurantId?: string | null;
  ip?: string | null;
  ipHash?: string | null;
  deviceId?: string | null;
  userAgent?: string | null;
  clicked?: boolean;
  sessionId?: string | null;
  category?: string | null;
};

export type FeedbackEntry = {
  id: string;
  ts: string;
  rating: number;
  message: string;
  qrId: string | null;
  consent?: boolean;
  ip?: string | null;
  ipHash?: string | null;
  deviceId?: string | null;
  userAgent?: string | null;
  sessionId?: string | null;
};

export type ReviewTexts = Record<string, string[]>;

export type BusinessModules = {
  review: boolean;
  menu: boolean;
  queue: boolean;
  // Older records only carry rewards in features, so this stays optional.
  rewards?: boolean;
};

export type MenuItem = {
  id: string;
  name: string;
  price: string;
  description?: string;
  image?: string | null;
  diet?: "veg" | "nonveg" | "";
  active: boolean;
  /** Shown on the public menu, but it cannot be ordered. */
  outOfStock?: boolean;
};

export type MenuSection = {
  id: string;
  name: string;
  /** Missing on older menus and means active. */
  active?: boolean;
  items: MenuItem[];
};

export type Subscription = {
  plan: string;
  planLabel: string;
  amount: number;
  startDate: string;
  endDate: string;
  /** Whole days left; negative after expiry, null when no plan is set. */
  daysLeft: number | null;
  status: "none" | "active" | "expired";
  /** Duration and list price at the time of sale. */
  duration?: PlanDuration;
  listPrice?: number;
  tier?: string;
  /** Admin-configured grace window, present on owner responses. */
  graceDays?: number;
  inGrace?: boolean;
  graceDaysLeft?: number;
};

export type Payment = {
  id: string;
  businessId: string;
  plan: string;
  amount: number;
  startDate: string;
  endDate: string;
  note: string;
  paidAt: string;
};

/** One row of the admin-editable plan catalogue. */
export type PlanOption = {
  id: string;
  label: string;
  months: number;
  price: number;
  active: boolean;
  order: number;
  features?: PlanFeature[] | null;
  tier?: PlanTier;
  prices?: PlanPrices;
  description?: string;
  points?: string[];
};

export type PlanFeature = "review" | "menu" | "queue" | "rewards";
export type PlanTier = "single" | "starter" | "growth" | "scale" | "custom" | "free";

export type Restaurant = {

  id: string;
  slug: string;
  name: string;
  address: string;
  googleUrl: string;
  type?: "restaurant" | "salon" | "shop";
  brandId?: string;
  brandName?: string;
  storeCode?: string;
  storeNumber?: string;
  city?: string;
  area?: string;
  phone?: string;
  whatsapp?: string;
  hours?: string;
  cuisine?: string;
  logo?: string;
  avgServiceMin?: number;
  ownerName?: string;
  category?: string;
  services?: string[];
  status?: "pending" | "approved" | "rejected" | "active" | "disabled" | "expired";
  features?: string[];
  enabledProducts?: string[];
  subscription?: Subscription;
  geo?: { lat: number | null; lng: number | null };
  modules?: BusinessModules;
  ownerToken?: string;
  owner?: { email?: string };
  review?: {
    googleUrl: string;
    texts: ReviewTexts;
    poolSource?: string | null;
    textsUpdatedAt?: string | null;
  };
  menu?: { sections: MenuSection[]; updatedAt?: string | null };
  queue?: { open: boolean; counter: number; day: string | null };
  createdAt: string;
  stats: Stats;
  qrs: QrRecord[];
  recent: RecentEvent[];
  entries?: RecentEvent[];
  feedback?: FeedbackEntry[];
};

/** Public, non-sensitive shape of one store (brand + locality + modules). */
export type StoreRating = {
  count: number;
  avg: number | null;
  byRating: Record<string, number>;
  label: string;
  demo?: boolean;
};

export type StoreInfo = {
  id: string;
  slug: string;
  name: string;
  brandId: string;
  brandName: string;
  storeCode: string;
  storeNumber: string;
  city: string;
  area: string;
  address: string;
  phone?: string;
  whatsapp?: string;
  hours?: string;
  cuisine?: string;
  logo?: string;
  avgServiceMin?: number;
  geo?: { lat: number | null; lng: number | null };
  modules?: BusinessModules;
  queueOpen?: boolean;
  type?: string;
  rating?: StoreRating;
};

export type StoreLinks = {
  review: string;
  menu: string;
  queue: string;
  brand: string;
};

export type PublicStorePayload = { store: StoreInfo; links: StoreLinks };

export type PublicBrandPayload = {
  brand: { id: string; name: string; storeCount?: number; cities?: string[]; rating?: StoreRating };
  stores: Array<StoreInfo & { links: StoreLinks }>;
};

export type BrandSearchHit = {
  id: string;
  name: string;
  storeCount: number;
  cities: string[];
  rating: StoreRating;
};

export type StoreSearchHit = StoreInfo & { links: StoreLinks; rating: StoreRating };

export type SearchPayload = {
  query: string;
  sort: string;
  totals: { brands: number; stores: number; rated: number };
  brands: BrandSearchHit[];
  stores: StoreSearchHit[];
};

export type CustomerVisit = {
  entryId: string;
  storeCode: string;
  slug: string;
  name: string;
  brandName: string;
  logo?: string;
  city: string;
  area: string;
  token: number;
  day: string;
  status: QueueStatus;
  statusLabel?: string;
  partySize?: number;
  reason?: string;
  mobileMasked?: string;
  joinedAt: string;
  calledAt?: string;
  completedAt?: string;
};

export type PublicRestaurant = {
  restaurant: StoreInfo & { googleUrl: string; reviewCategories?: string[] };
  pool: ReviewTexts;
  poolSource: string;
};

export type MenuPayload = {
  restaurant: StoreInfo;
  sections: MenuSection[];
};

export type OrderItem = {
  id: string;
  name: string;
  price: number;
  priceLabel: string;
  qty: number;
  diet?: "veg" | "nonveg" | "";
};

export type Order = {
  id: string;
  businessId: string;
  businessName: string;
  items: OrderItem[];
  itemCount: number;
  total: number;
  status: "new" | "served" | "cancelled";
  name: string;
  phone: string;
  note: string;
  ts: number;
  tsLabel?: string;
};

export type OrdersPayload = {
  orders: Order[];
  summary: {
    total: number;
    new: number;
    served: number;
    cancelled: number;
    revenue: number;
  };
};

export type QueueStatus =
  | "booked"
  | "waiting"
  | "notified"
  | "serving"
  | "visited"
  | "no_show"
  | "done"
  | "skipped"
  | "cancelled";

export type QueueEntry = {
  id: string;
  token: number;
  name: string;
  /** Owner responses include it; public responses never do. */
  phone?: string;
  status: QueueStatus;
  statusLabel?: string;
  partySize?: number;
  source?: string;
  customerId?: string;
  /** Staff member who called or closed this token. */
  handledByStaffId?: string;
  /** Owner side only: business day, page-open time and the number of the month. */
  day?: string;
  scannedAt?: string;
  monthlyNo?: number;
  notes?: string;
  scheduledAt?: string | null;
  /** Staff reason for a no-show, skip or cancellation. */
  noShowReason?: string;
  reason?: string;
  joinedAt: string;
  calledAt?: string | null;
  completedAt?: string | null;
};

/** Redacted shape returned for other people's tokens on a public queue page. */
export type PublicQueueEntry = {
  token: number;
  nameInitial?: string;
  status: QueueStatus;
  statusLabel?: string;
  calledAt?: string | null;
};

export type QueueSnapshot = {
  restaurant: StoreInfo;
  day: string;
  open: boolean;
  /** True when the business requires a customer sign-in before a token. */
  loginRequired: boolean;
  otp: { required: boolean; mode: string; email?: boolean };
  current: PublicQueueEntry | null;
  waiting: number;
  total: number;
  entry: QueueEntry | null;
  ahead: number;
  avgServiceMin?: number;
  estimateMin?: number | null;
  previous: PublicQueueEntry[];
};

/** Customer-facing calls reuse the one sign-in. Explicit headers (admin/owner)
 *  always win, so this never changes privileged request auth. */
function customerAuthHeader(path: string): Record<string, string> {
  if (
    !path.startsWith("/customer/") &&
    !path.startsWith("/public/queue/") &&
    !path.startsWith("/public/customer/") &&
    !path.startsWith("/public/reward/")
  ) {
    return {};
  }
  try {
    const token = localStorage.getItem(CUSTOMER_TOKEN_KEY);
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...customerAuthHeader(path),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => null);
  if (res.status === 202 && data && typeof data === "object" && "approvalRequired" in data) {
    const payload = data as { message?: string; approvalId?: string };
    const error = new ApprovalRequiredError(
      payload.message || "Sent to the super admin for approval.",
      payload.approvalId
    );
    try {
      window.dispatchEvent(new CustomEvent("silveri:approval-required", { detail: error }));
    } catch {
      /* non-browser callers ignore the event */
    }
    throw error;
  }
  if (!res.ok) {
    const message =
      (data && typeof data === "object" && "error" in data && String((data as { error: unknown }).error)) ||
      `Request failed (${res.status})`;
    throw new Error(message);
  }
  return data as T;
}

export class ApprovalRequiredError extends Error {
  approvalId?: string;
  constructor(message: string, approvalId?: string) {
    super(message);
    this.name = "ApprovalRequiredError";
    this.approvalId = approvalId;
  }
}

function randomId(): string {
  try {
    if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  } catch {
    /* ignore */
  }
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function getDeviceId(): string {
  try {
    const key = "silveri_device_id";
    let value = localStorage.getItem(key);
    if (!value) {
      value = randomId();
      localStorage.setItem(key, value);
    }
    return value;
  } catch {
    return "anon";
  }
}

export function getSessionId(): string {
  try {
    const key = "silveri_session_id";
    let value = sessionStorage.getItem(key);
    if (!value) {
      value = randomId();
      sessionStorage.setItem(key, value);
    }
    return value;
  } catch {
    return "anon";
  }
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.top = "-1000px";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(area);
    return ok;
  } catch {
    return false;
  }
}

function ownerHeaders(credential: string): Record<string, string> {
  // Signed session tokens contain a dot; legacy access links do not.
  return credential.includes(".") ? { Authorization: `Bearer ${credential}` } : {};
}

function adminHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

function ownerQuery(credential: string): string {
  return credential.includes(".") ? "" : `?token=${encodeURIComponent(credential)}`;
}

export async function adminLogin(password: string): Promise<{ token: string; role?: string }> {
  return api<{ token: string; role?: string }>("/admin/login", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export type AdminSession = {
  role: "super_admin" | "admin";
  email: string;
  name: string;
  pendingApprovals: boolean;
};

export async function getAdminSession(token: string): Promise<AdminSession> {
  return api<AdminSession>("/admin/session", { headers: adminHeaders(token) });
}

export type AdminAccount = {
  id: string;
  email: string;
  name: string;
  status: "active" | "disabled";
  createdAt: string;
  lastLoginAt: string | null;
};

export type AdminApproval = {
  id: string;
  status: "pending" | "approved" | "rejected" | "failed";
  method: string;
  path: string;
  body: Record<string, unknown>;
  note: string;
  requestedBy: { id: string; email: string; name: string } | null;
  createdAt: string;
  resolvedAt: string | null;
  summary?: { title: string; business: string; changes: ActivityChange[] } | null;
};

export async function listAdminAccounts(token: string): Promise<AdminAccount[]> {
  const data = await api<{ admins: AdminAccount[] }>("/admin/team", { headers: adminHeaders(token) });
  return data.admins || [];
}

export async function createAdminAccount(
  token: string,
  input: { email: string; password: string; name?: string }
): Promise<AdminAccount> {
  const data = await api<{ admin: AdminAccount }>("/admin/team", {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify(input),
  });
  return data.admin;
}

export async function setAdminAccountStatus(
  token: string,
  id: string,
  status: "active" | "disabled"
): Promise<AdminAccount> {
  const data = await api<{ admin: AdminAccount }>(`/admin/team/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: adminHeaders(token),
    body: JSON.stringify({ status }),
  });
  return data.admin;
}

export async function deleteAdminAccount(token: string, id: string): Promise<void> {
  await api(`/admin/team/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: adminHeaders(token),
  });
}

export async function listAdminApprovals(token: string): Promise<AdminApproval[]> {
  const data = await api<{ approvals: AdminApproval[] }>("/admin/approvals", {
    headers: adminHeaders(token),
  });
  return data.approvals || [];
}

export async function approveAdminApproval(token: string, id: string): Promise<void> {
  await api(`/admin/approvals/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    headers: adminHeaders(token),
    body: "{}",
  });
}

export async function rejectAdminApproval(token: string, id: string): Promise<void> {
  await api(`/admin/approvals/${encodeURIComponent(id)}/reject`, {
    method: "POST",
    headers: adminHeaders(token),
    body: "{}",
  });
}

export async function listRestaurants(
  token: string,
  filters?: { restaurantId?: string; from?: string; to?: string }
): Promise<Restaurant[]> {
  const params = new URLSearchParams();
  if (filters?.restaurantId) params.set("restaurantId", filters.restaurantId);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  const query = params.toString() ? `?${params.toString()}` : "";
  const data = await api<{ restaurants: Restaurant[] }>(`/admin/restaurants${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.restaurants;
}

export async function createRestaurant(
  token: string,
  input: {
    name: string;
    address: string;
    googleUrl: string;
    type?: "restaurant" | "salon" | "shop";
    brandName?: string;
    storeCode?: string;
    storeNumber?: string;
    city?: string;
    area?: string;
    phone?: string;
    whatsapp?: string;
    hours?: string;
    cuisine?: string;
    avgServiceMin?: number;
    ownerName?: string;
    category?: string;
    services?: string[];
    plan?: string;
    duration?: PlanDuration;
    amount?: number;
    startDate?: string;
    endDate?: string;
    status?: "active" | "disabled";
    geo?: { lat: number | null; lng: number | null };
    modules?: Partial<BusinessModules>;
    ownerEmail?: string;
    ownerPassword?: string;
  }
): Promise<Restaurant> {
  const data = await api<{ restaurant: Restaurant }>("/admin/restaurants", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  return data.restaurant;
}

export async function updateRestaurant(
  token: string,
  id: string,
  patch: {
    name?: string;
    address?: string;
    googleUrl?: string;
    brandName?: string;
    storeCode?: string;
    storeNumber?: string;
    city?: string;
    area?: string;
    phone?: string;
    whatsapp?: string;
    hours?: string;
    cuisine?: string;
    logo?: string;
    avgServiceMin?: number;
    ownerName?: string;
    category?: string;
    services?: string[];
    plan?: string;
    duration?: PlanDuration;
    amount?: number;
    startDate?: string;
    endDate?: string;
    status?: "active" | "disabled";
    geo?: { lat: number | null; lng: number | null };
    modules?: Partial<BusinessModules>;
  }
): Promise<Restaurant> {
  const data = await api<{ restaurant: Restaurant }>(`/admin/restaurants/${id}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(patch),
  });
  return data.restaurant;
}

/** Narrow patch used by the linked-business bulk selector. */
export type LinkedBusinessPatch = {
  status?: "active" | "disabled";
  plan?: string;
  duration?: PlanDuration;
  amount?: number;
  startDate?: string;
  endDate?: string;
  modules?: Partial<BusinessModules>;
  features?: Array<"review" | "menu" | "queue" | "rewards">;
};

export type BulkRestaurantResult = {
  id: string;
  ok: boolean;
  restaurant?: Restaurant;
  payment?: Payment | null;
  error?: string;
};

export async function bulkUpdateRestaurants(
  token: string,
  ids: string[],
  patch: LinkedBusinessPatch
): Promise<{ results: BulkRestaurantResult[]; updated: number; failed: number }> {
  return api("/admin/restaurants/bulk", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ ids, patch }),
  });
}

export async function getBusinessPayments(
  token: string,
  id: string
): Promise<{ subscription?: Subscription; payments: Payment[] }> {
  return api<{ subscription?: Subscription; payments: Payment[] }>(
    `/admin/restaurants/${id}/payments`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

/* --------------------------- Plan catalogue -------------------------- */

export async function listPlans(
  token: string
): Promise<{ plans: PlanOption[]; updatedAt: string | null }> {
  return api<{ plans: PlanOption[]; updatedAt: string | null }>("/admin/plans", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function savePlans(
  token: string,
  plans: Array<Omit<PlanOption, "order"> & { order?: number }>
): Promise<{ plans: PlanOption[]; updatedAt: string | null }> {
  return api<{ plans: PlanOption[]; updatedAt: string | null }>("/admin/plans", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ plans }),
  });
}

export type PlatformSettings = {
  graceDays: number;
  retentionDays: number;
  effectiveRetentionDays: number;
  reminderDays: number;
  remindersOn: boolean;
  updatedAt: string;
};

export type PlanReminders = {
  reminders: Record<string, { endDate: string; sentAt?: string; error?: string }>;
  mail: MailStatus;
};

export async function listPlanReminders(token: string): Promise<PlanReminders> {
  return api<PlanReminders>("/admin/reminders", { headers: { Authorization: `Bearer ${token}` } });
}

export async function getPlatformSettings(
  token: string
): Promise<{ settings: PlatformSettings; retentionChoices: number[] }> {
  return api<{ settings: PlatformSettings; retentionChoices: number[] }>("/admin/settings", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function savePlatformSettings(
  token: string,
  patch: { graceDays?: number; retentionDays?: number; reminderDays?: number; remindersOn?: boolean }
): Promise<{ settings: PlatformSettings; retentionChoices: number[] }> {
  return api<{ settings: PlatformSettings; retentionChoices: number[] }>("/admin/settings", {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(patch),
  });
}

export type RenewalRequest = {
  id: string;
  businessId: string;
  businessName: string;
  ownerEmail: string;
  ownerPhone: string;
  plan: string;
  note: string;
  status: "open" | "done" | "dismissed";
  requestedAt: string;
  closedAt: string;
};

export async function listRenewalRequests(
  token: string
): Promise<{ requests: RenewalRequest[]; open: number }> {
  return api<{ requests: RenewalRequest[]; open: number }>("/admin/renewals", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function dismissRenewalRequest(
  token: string,
  request: Pick<RenewalRequest, "id" | "businessId">
): Promise<{ request: RenewalRequest }> {
  return api<{ request: RenewalRequest }>(`/admin/renewals/${request.id}/dismiss`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ businessId: request.businessId }),
  });
}

/** Works with a signed-in owner token or with the login form's email + password. */
export async function requestRenewal(input: {
  email?: string;
  password?: string;
  note?: string;
  token?: string;
}): Promise<{ ok: boolean; request: RenewalRequest; created: boolean }> {
  return api<{ ok: boolean; request: RenewalRequest; created: boolean }>(
    "/owner/renew-request",
    {
      method: "POST",
      headers: input.token ? { Authorization: `Bearer ${input.token}` } : undefined,
      body: JSON.stringify({
        email: input.email || "",
        password: input.password || "",
        note: input.note || "",
      }),
    }
  );
}

/* ------------------------------- Users ------------------------------- */

export type VisitorTimelineItem = {
  ts: string;
  type: string;
  rating: number | null;
  review: string | null;
  qrId?: string | null;
  deviceId?: string | null;
  ip?: string | null;
  clicked: boolean;
};

export type VisitorUser = {
  id: string;
  businessId: string;
  businessName: string;
  businessSlug: string;
  location: string;
  name: string;
  phone: string;
  email: string;
  note?: string;
  deviceId: string;
  ip: string;
  browser: string;
  platform: string;
  firstSeen: string;
  lastSeen: string;
  lastSeenMs: number;
  scans: number;
  selects: number;
  reviews: number;
  posted: number;
  privateCount: number;
  clicks: number;
  sources: { qr: number; direct: number };
  ratings: Record<string, number>;
  rating: number | null;
  reviewText: string;
  sessions: number;
  orders: number;
  known: boolean;
  manual?: boolean;
  manualId?: string;
  queueCount?: number;
  rewardCount?: number;
  timeline?: VisitorTimelineItem[];
};

export type CustomerHistoryRow = {
  at: string;
  businessId: string;
  businessName: string;
  product: string;
  action: string;
  result: string;
};

export type VisitorSummary = {
  visitors: number;
  known: number;
  scanned: number;
  reviewed: number;
  posted: number;
  qr: number;
  direct: number;
  manual: number;
  orders: number;
  byBusiness?: Array<{
    id: string;
    name: string;
    visitors: number;
    reviewed: number;
    orders: number;
  }>;
};

export type VisitorParams = {
  search?: string;
  businessId?: string;
  source?: "all" | "qr" | "direct";
  reviewed?: "all" | "yes" | "no";
  posted?: "all" | "yes" | "no";
  sort?: "newest" | "oldest" | "name" | "scans" | "rating";
  page?: number;
  pageSize?: number;
  from?: string;
  to?: string;
};

export type VisitorList = {
  users: VisitorUser[];
  page: number;
  pageSize: number;
  total: number;
  pages: number;
  summary: VisitorSummary;
  retentionDays: number;
  queueLinkDays?: number;
  eventCap?: number;
};

export type ReviewCategory = {
  id: string;
  label: string;
  order: number;
  active: boolean;
  custom: boolean;
};

export type ReviewCategoryPayload = {
  type: "restaurant" | "salon" | "shop";
  types: string[];
  all: string;
  categories: ReviewCategory[];
};

export type AdminReviewRow = {
  id: string;
  ts: string;
  type: "select" | "push" | "private";
  businessId: string;
  businessName: string;
  category: string;
  rating: number | null;
  review: string;
  posted: boolean;
  scanned: boolean;
  scans: number;
  posts?: number;
  customerName: string;
  customerPhone: string;
  deviceId: string;
  qrId: string;
};

export type ReviewSummary = {
  total: number;
  rated: number;
  average: number;
  posted: number;
  scanned: number;
  withText: number;
  categories: number;
  businesses: number;
};

export type ReviewParams = {
  search?: string;
  businessId?: string;
  category?: string;
  rating?: number;
  posted?: "all" | "yes" | "no";
  sort?: "newest" | "oldest" | "rating";
  from?: string;
  to?: string;
  page?: number;
  pageSize?: number;
};

export type AdminReviewList = {
  rows: AdminReviewRow[];
  page: number;
  pageSize: number;
  pages: number;
  total: number;
  summary: ReviewSummary;
  categories: string[];
};

function reviewQuery(params: ReviewParams = {}): string {
  const query = new URLSearchParams();
  for (const key of ["search", "businessId", "category", "posted", "sort", "from", "to"] as const) {
    const value = params[key];
    if (value) query.set(key, String(value));
  }
  if (params.rating) query.set("rating", String(params.rating));
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const text = query.toString();
  return text ? `?${text}` : "";
}

export type OwnerReviewList = {
  rows: Array<{
    id: string; ts: string; category: string; rating: number | null;
    review: string; posted: boolean; scanned: boolean; scans: number;
    clicks: number; ip: string; deviceId: string;
    browser: string; platform: string; qrId: string;
    customerName: string; customerPhone: string;
  }>;
  page: number; pageSize: number; pages: number; total: number;
  summary: ReviewSummary; categories: string[];
};

export async function listOwnerReviews(
  credential: string,
  params: ReviewParams = {}
): Promise<OwnerReviewList> {
  return api<OwnerReviewList>(`/owner/reviews${reviewQuery(params)}`, {
    headers: { Authorization: `Bearer ${credential}` },
  });
}

export async function listAdminReviews(
  token: string,
  params: ReviewParams = {}
): Promise<AdminReviewList> {
  return api<AdminReviewList>(`/admin/reviews${reviewQuery(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listReviewCategories(
  token: string,
  type: string
): Promise<ReviewCategoryPayload> {
  return api<ReviewCategoryPayload>(
    `/admin/review-categories?type=${encodeURIComponent(type)}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function createReviewCategory(
  token: string,
  input: { type: string; label: string }
): Promise<ReviewCategoryPayload> {
  return api<ReviewCategoryPayload>("/admin/review-categories", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
}

export async function updateReviewCategory(
  token: string,
  id: string,
  input: { type: string; label?: string; active?: boolean }
): Promise<ReviewCategoryPayload> {
  return api<ReviewCategoryPayload>(`/admin/review-categories/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
}

export async function deleteReviewCategory(
  token: string,
  id: string,
  type: string
): Promise<ReviewCategoryPayload> {
  return api<ReviewCategoryPayload>(
    `/admin/review-categories/${encodeURIComponent(id)}?type=${encodeURIComponent(type)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  );
}

function visitorQuery(params: VisitorParams = {}): string {
  const query = new URLSearchParams();
  for (const key of [
    "search",
    "businessId",
    "source",
    "reviewed",
    "posted",
    "sort",
    "from",
    "to",
  ] as const) {
    const value = params[key];
    if (value) query.set(key, String(value));
  }
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const body = query.toString();
  return body ? `?${body}` : "";
}

export async function listAdminUsers(
  token: string,
  params: VisitorParams = {}
): Promise<VisitorList> {
  return api<VisitorList>(`/admin/users${visitorQuery(params)}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getAdminUser(
  token: string,
  id: string,
  businessId?: string
): Promise<{ user: VisitorUser; history?: CustomerHistoryRow[]; business: Restaurant | null; retentionDays: number }> {
  const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : "";
  return api<{ user: VisitorUser; history?: CustomerHistoryRow[]; business: Restaurant | null; retentionDays: number }>(
    `/admin/users/${encodeURIComponent(id)}${query}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function createAdminUser(
  token: string,
  input: { businessId: string; name: string; phone?: string; email?: string; note?: string }
): Promise<VisitorUser> {
  const data = await api<{ user: VisitorUser }>("/admin/users", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function updateAdminUser(
  token: string,
  id: string,
  input: { businessId: string; name?: string; phone?: string; email?: string; note?: string }
): Promise<VisitorUser> {
  const data = await api<{ user: VisitorUser }>(`/admin/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(input),
  });
  return data.user;
}

export async function deleteAdminUser(
  token: string,
  id: string,
  businessId: string
): Promise<void> {
  await api(
    `/admin/users/${encodeURIComponent(id)}?businessId=${encodeURIComponent(businessId)}`,
    { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function listOwnerUsers(
  credential: string,
  params: VisitorParams = {}
): Promise<VisitorList> {
  const query = new URLSearchParams();
  if (!credential.includes(".")) query.set("token", credential);
  for (const key of ["search", "source", "reviewed", "posted", "sort", "from", "to"] as const) {
    const value = params[key];
    if (value) query.set(key, String(value));
  }
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize));
  const body = query.toString();
  return api<VisitorList>(`/owner/users${body ? `?${body}` : ""}`, {
    headers: ownerHeaders(credential),
  });
}

export async function addQr(
  token: string,
  id: string,
  label: string,
  purpose: "review" | "menu" | "queue" = "review"
): Promise<{ restaurant: Restaurant; qr: QrRecord }> {
  return api<{ restaurant: Restaurant; qr: QrRecord }>(`/admin/restaurants/${id}/qrs`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ label, purpose }),
  });
}

export type BrandOverview = {
  brand: { id: string; name: string };
  totals: Stats;
  perStore: Array<{
    id: string;
    name: string;
    storeCode: string;
    storeNumber: string;
    city: string;
    area: string;
    stats: Stats;
    qrs: QrRecord[];
  }>;
};

export async function getBrandOverview(token: string, brandId: string): Promise<BrandOverview> {
  return api<BrandOverview>(`/admin/brands/${encodeURIComponent(brandId)}/overview`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function refreshPool(
  token: string,
  id: string
): Promise<{ pool: ReviewTexts; poolSource: string }> {
  return api<{ pool: ReviewTexts; poolSource: string }>(
    `/admin/restaurants/${id}/pool/refresh`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

export async function deleteRestaurant(token: string, id: string): Promise<void> {
  await api<{ ok: boolean }>(`/admin/restaurants/${id}`, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
}

/* ------------------------------------------------------------------ */
/* Renewal mail                                                        */
/* ------------------------------------------------------------------ */

export type MailStatus = { provider: "none" | "resend" | "webhook"; configured: boolean; from: string };

export type RenewalMailDraft = {
  to: string;
  subject: string;
  body: string;
  expired: boolean;
  daysLeft: number | null;
};

export async function getMailStatus(token: string): Promise<{ mail: MailStatus }> {
  return api<{ mail: MailStatus }>("/admin/mail/status", {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getRenewalMail(
  token: string,
  id: string,
  status: "soon" | "expired"
): Promise<{ draft: RenewalMailDraft; mail: MailStatus }> {
  return api<{ draft: RenewalMailDraft; mail: MailStatus }>(
    `/admin/restaurants/${id}/renewal-mail?status=${status}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
}

export async function sendRenewalMail(
  token: string,
  id: string,
  payload: { status: "soon" | "expired"; to?: string; subject?: string; body?: string }
): Promise<{
  draft: RenewalMailDraft;
  mail: MailStatus;
  result: { sent: boolean; provider: string; error?: string; id?: string };
}> {
  return api(`/admin/restaurants/${id}/send-renewal-mail`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  });
}

export async function migrateBusinesses(token: string): Promise<void> {
  await api<{ ok: boolean }>("/admin/migrate", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

/* ------------------------------------------------------------------ */
/* Review texts                                                        */
/* ------------------------------------------------------------------ */

export async function getReviewTextsAdmin(
  token: string,
  id: string
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/admin/restaurants/${id}/review-texts`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function saveReviewTextsAdmin(
  token: string,
  id: string,
  texts: ReviewTexts
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/admin/restaurants/${id}/review-texts`, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ texts }),
  });
}

export async function resetReviewTextsAdmin(
  token: string,
  id: string
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/admin/restaurants/${id}/review-texts/reset`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getReviewTextsOwner(
  credential: string
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/owner/review-texts${ownerQuery(credential)}`, {
    headers: ownerHeaders(credential),
  });
}

export async function saveReviewTextsOwner(
  credential: string,
  texts: ReviewTexts
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/owner/review-texts${ownerQuery(credential)}`, {
    method: "PUT",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ texts }),
  });
}

export async function resetReviewTextsOwner(
  credential: string
): Promise<{ texts: ReviewTexts; poolSource: string | null }> {
  return api(`/owner/review-texts/reset${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
  });
}

/* ------------------------------------------------------------------ */
/* Owner                                                               */
/* ------------------------------------------------------------------ */

export type OwnerStore = {
  id: string;
  name: string;
  storeCode: string;
  city: string;
  area: string;
  logo?: string;
  modules: BusinessModules;
};

export type UnifiedLogin =
  | { role: "super_admin" | "admin"; token: string; email?: string }
  | { role: "owner"; token: string; restaurantId: string; stores?: OwnerStore[] };

/** One login for both consoles: password-only (or admin email) means admin. */
export async function unifiedLogin(email: string, password: string): Promise<UnifiedLogin> {
  return api("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export type AccessCodeScope =
  | "review"
  | "menu"
  | "queue"
  | "reward"
  | "review-menu"
  | "review-queue"
  | "review-reward"
  | "menu-reward"
  | "review-menu-queue"
  | "all";

export type AccessCode = {
  id: string;
  businessId: string;
  scope: string;
  products: string[];
  label: string;
  expiresAt: number | null;
  failedAttempts: number;
  lockedUntil: number;
  lastUsedAt: string;
  createdAt: string;
  revokedAt: string;
  active: boolean;
};

export type PinLoginResult = {
  token: string;
  businessId: string;
  businessName: string;
  scope: string;
  scopeProducts: string[];
};

/** One-time PIN is returned to the admin exactly once; the server stores a hash. */
export async function createAccessCode(
  token: string,
  input: { businessId: string; scope: AccessCodeScope; label?: string; expiryDays?: number | null }
): Promise<{ entry: AccessCode; pin: string }> {
  return api("/admin/pins", {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify(input),
  });
}

export async function listAccessCodes(token: string, businessId?: string): Promise<AccessCode[]> {
  const query = businessId ? `?businessId=${encodeURIComponent(businessId)}` : "";
  const data = await api<{ pins: AccessCode[] }>(`/admin/pins${query}`, {
    headers: adminHeaders(token),
  });
  return data.pins || [];
}

export async function rotateAccessCode(
  token: string,
  id: string,
  input: { expiryDays?: number | null } = {}
): Promise<{ entry: AccessCode; pin: string }> {
  return api(`/admin/pins/${encodeURIComponent(id)}/rotate`, {
    method: "PUT",
    headers: adminHeaders(token),
    body: JSON.stringify(input),
  });
}

/** `days: null` means no expiry; `until` is a YYYY-MM-DD date. */
export async function extendAccessCode(
  token: string,
  id: string,
  input: { days: number | null } | { until: string }
): Promise<{ entry: AccessCode }> {
  return api(`/admin/pins/${encodeURIComponent(id)}/extend`, {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify(input),
  });
}

export async function revokeAccessCode(token: string, id: string): Promise<{ entry: AccessCode }> {
  return api(`/admin/pins/${encodeURIComponent(id)}/revoke`, {
    method: "POST",
    headers: adminHeaders(token),
    body: "{}",
  });
}

export async function restoreAccessCode(token: string, id: string): Promise<{ entry: AccessCode }> {
  return api(`/admin/pins/${encodeURIComponent(id)}/restore`, {
    method: "POST",
    headers: adminHeaders(token),
    body: "{}",
  });
}

export async function pinLogin(id: string, pin: string): Promise<PinLoginResult> {
  return api("/client/pin-login", {
    method: "POST",
    body: JSON.stringify({ id, pin }),
  });
}

export type SeedCredentials = { email: string; password: string; businessId: string };

/** Admin-only test sign-in. Fresh random values, shown exactly once. */
export async function createSeedCredentials(
  token: string,
  businessId: string
): Promise<SeedCredentials> {
  return api("/admin/seed-credentials", {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify({ businessId }),
  });
}

export type AdminTestLogin = {
  id: string;
  label: string;
  products: string[];
  plan: string;
  email: string;
  password: string;
  pin: string;
  pinId: string;
  businessId: string;
  businessName: string;
  slug: string;
  storeCode: string;
  seeded: boolean;
};

/** Admin-only: ready-made test logins shown on /login to a signed-in admin. */
export async function getAdminTestLogins(
  token: string
): Promise<{ accounts: AdminTestLogin[]; customerPhone: string }> {
  return api("/admin/test-logins", { headers: adminHeaders(token) });
}

export type TestCustomerSession = {
  token: string;
  customerId: string;
  phone: string;
  mobileMasked: string;
  businessId: string;
  businessName: string;
  slug: string;
  storeCode: string;
};

/** Admin-only: open the customer side of one preview business. */
export async function createTestCustomerSession(
  token: string,
  comboId: string
): Promise<TestCustomerSession> {
  return api("/admin/test-logins/customer-session", {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify({ comboId }),
  });
}

/** Admin-only: repair a built-in preview account whose owner login was overwritten. */
export async function restorePreviewOwner(
  token: string,
  comboId: string
): Promise<{ ok: boolean; businessId: string; email: string }> {
  return api(`/admin/test-logins/${encodeURIComponent(comboId)}/restore-owner`, {
    method: "POST",
    headers: adminHeaders(token),
  });
}

export const CUSTOMER_TOKEN_KEY = "silveri_customer_token";
/** Kept on this device only so a signed-in guest need not retype their number. */
export const CUSTOMER_PHONE_KEY = "silveri_customer_phone";

export type CustomerSession = {
  customerId: string;
  name: string;
  mobileMasked: string;
  lastBusinessId: string;
};

export type CustomerLoginResult = CustomerSession & { token: string };

/** Whether sign-in needs a code, and whether that code goes to an email. */
export async function getOtpSettings(): Promise<{ required: boolean; email: boolean }> {
  return api("/customer/otp");
}

export async function requestCustomerOtp(input: {
  phone: string;
  email?: string;
  businessId?: string;
  name?: string;
}): Promise<{ required: boolean; mode: string; channel?: string; devCode?: string }> {
  return api("/customer/otp/request", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function verifyCustomerOtp(input: {
  phone: string;
  email?: string;
  code: string;
  name?: string;
  businessId?: string;
}): Promise<CustomerLoginResult> {
  return api("/customer/otp/verify", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getCustomerSession(token: string): Promise<CustomerSession> {
  return api("/customer/session", {
    headers: customerHeaders(token),
  });
}

export async function getCustomerAccess(
  token: string,
  businessId: string
): Promise<{
  businessId: string;
  businessName: string;
  slug: string;
  storeCode: string;
  logo?: string;
  scope: Record<string, boolean>;
  products: string[];
}> {
  return api(`/customer/access?businessId=${encodeURIComponent(businessId)}`, {
    headers: customerHeaders(token),
  });
}

function customerHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}` };
}

export type RolePreview = "super_admin" | "admin" | "owner" | "invalid";

/** Email-only role check for the login badge. Never sends a password. */
export async function lookupLoginRole(email: string): Promise<RolePreview> {
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes("@")) return "invalid";
  try {
    const data = await api<{ role: RolePreview }>(
      `/auth/role?email=${encodeURIComponent(trimmed)}`
    );
    return data.role || "invalid";
  } catch {
    return "invalid";
  }
}

export type SignupStatus = "pending" | "approved" | "rejected" | "expired";

export type SignupRequest = {
  id: string;
  email: string;
  ownerName: string;
  businessName: string;
  phone: string;
  city: string;
  type: "restaurant" | "salon" | "shop";
  message: string;
  selectedPlan?: string;
  selectedProduct?: string;
  purchase?: { planId: string; planLabel: string; duration: PlanDuration; price: number } | null;
  status: SignupStatus;
  createdAt: string;
  decidedAt: string;
  expiresAt: number;
  businessId: string;
  /** Set when an admin has opened the approvals list; clears the red badge. */
  seenAt?: string;
  emailRequired?: boolean;
  emailConfirmedAt?: string;
  emailError?: string;
};

export type MailDraft = { subject: string; body: string; link?: string };

export async function submitSignup(input: {
  businessName: string;
  ownerName: string;
  email: string;
  password: string;
  phone?: string;
  city?: string;
  type?: "restaurant" | "salon" | "shop";
  message?: string;
  selectedPlan?: string;
  selectedProduct?: string;
  planId?: string;
  duration?: string;
}): Promise<{
  request: SignupRequest;
  adminMail: MailDraft;
  expiresIn: string;
  emailSent?: boolean;
  emailConfigured?: boolean;
}> {
  return api("/signup", { method: "POST", body: JSON.stringify(input) });
}

export async function confirmSignupEmail(token: string): Promise<{ ok: boolean; approved: boolean }> {
  return api("/signup/confirm", { method: "POST", body: JSON.stringify({ token }) });
}

export async function resendSignupEmail(email: string): Promise<{ message: string }> {
  return api("/signup/resend", { method: "POST", body: JSON.stringify({ email }) });
}

export async function listSignups(
  token: string
): Promise<{ signups: SignupRequest[]; mailConfigured?: boolean }> {
  return api("/admin/signups", { headers: { Authorization: `Bearer ${token}` } });
}

export async function markSignupsSeen(token: string): Promise<{ marked: number }> {
  return api("/admin/signups/mark-seen", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getSignupMail(
  token: string,
  id: string
): Promise<{ mail: MailDraft; signup: SignupRequest }> {
  return api(`/admin/signups/${encodeURIComponent(id)}/mail`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function approveSignup(
  token: string,
  id: string
): Promise<{ ok: boolean; signup: SignupRequest; restaurantId: string }> {
  return api(`/admin/signups/${encodeURIComponent(id)}/approve`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function rejectSignup(
  token: string,
  id: string
): Promise<{ ok: boolean; signup: SignupRequest }> {
  return api(`/admin/signups/${encodeURIComponent(id)}/reject`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function forgotPassword(
  email: string
): Promise<{ ok: boolean; mailConfigured: boolean }> {
  return api("/owner/forgot", { method: "POST", body: JSON.stringify({ email }) });
}

export async function resetPassword(
  token: string,
  password: string
): Promise<{ ok: boolean }> {
  return api("/owner/reset", { method: "POST", body: JSON.stringify({ token, password }) });
}

export async function ownerLogin(
  email: string,
  password: string
): Promise<{ token: string; restaurantId: string; stores?: OwnerStore[] }> {
  return api("/owner/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

/** Super admin only: a key for one client's console, used inside the admin page. */
export async function openClientConsole(token: string, businessId: string): Promise<{ token: string }> {
  return api(`/admin/restaurants/${encodeURIComponent(businessId)}/console`, {
    method: "POST",
    headers: adminHeaders(token),
  });
}

export async function getOwnerStores(credential: string): Promise<OwnerStore[]> {
  const params = new URLSearchParams();
  if (!credential.includes(".")) params.set("token", credential);
  const query = params.toString() ? `?${params.toString()}` : "";
  const data = await api<{ stores: OwnerStore[] }>(`/owner/stores${query}`, {
    headers: ownerHeaders(credential),
  });
  return data.stores;
}

export async function switchOwnerStore(
  credential: string,
  restaurantId: string
): Promise<{ token: string; restaurantId: string }> {
  const params = new URLSearchParams();
  if (!credential.includes(".")) params.set("token", credential);
  const query = params.toString() ? `?${params.toString()}` : "";
  return api(`/owner/switch${query}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ restaurantId }),
  });
}

export async function getOwnerRestaurant(
  credential: string,
  filters?: { from?: string; to?: string }
): Promise<Restaurant> {
  const params = new URLSearchParams();
  if (!credential.includes(".")) params.set("token", credential);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  const query = params.toString() ? `?${params.toString()}` : "";
  const data = await api<{ restaurant: Restaurant }>(`/owner${query}`, {
    headers: ownerHeaders(credential),
  });
  return data.restaurant;
}

/* ------------------------------------------------------------------ */
/* Public                                                              */
/* ------------------------------------------------------------------ */

export async function getPublicRestaurant(
  slug: string,
  restaurantId = "",
  storeCode = ""
): Promise<PublicRestaurant> {
  const params = new URLSearchParams();
  if (restaurantId) params.set("b", restaurantId);
  if (storeCode) params.set("store", storeCode);
  const query = params.toString() ? `?${params.toString()}` : "";
  return api<PublicRestaurant>(`/public/restaurant/${encodeURIComponent(slug)}${query}`);
}

export async function getPublicMenu(slug: string): Promise<MenuPayload> {
  return api<MenuPayload>(`/public/menu/${encodeURIComponent(slug)}`);
}

/**
 * Topic-filtered review drafts. `category` is the chip label ("Food",
 * "Service", ...); "All" is served from the neutral pool the page already has.
 */
export async function getReviewTexts(
  slug: string,
  category: string,
  restaurantId = "",
  storeCode = ""
): Promise<{ category: string; pool: Record<string, string[]> }> {
  const params = new URLSearchParams();
  params.set("category", category);
  if (restaurantId) params.set("b", restaurantId);
  if (storeCode) params.set("store", storeCode);
  return api<{ category: string; pool: Record<string, string[]> }>(
    `/public/review-texts/${encodeURIComponent(slug)}?${params.toString()}`
  );
}

export async function getOwnerOrders(credential: string): Promise<OrdersPayload> {
  return api(`/owner/orders${ownerQuery(credential)}`, {
    headers: ownerHeaders(credential),
  });
}

export async function updateOwnerOrder(
  credential: string,
  orderId: string,
  status: Order["status"]
): Promise<{ order: Order }> {
  return api(`/owner/orders/${encodeURIComponent(orderId)}${ownerQuery(credential)}`, {
    method: "PATCH",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ status }),
  });
}

export async function getPublicStore(code: string): Promise<PublicStorePayload> {
  return api<PublicStorePayload>(`/public/store/${encodeURIComponent(code)}`);
}

export type ShortCodePayload = PublicStorePayload & {
  code: string;
  purpose: "review" | "menu" | "queue" | "store";
  qrId?: string;
  url: string;
};

export async function resolveShortCode(code: string): Promise<ShortCodePayload> {
  return api<ShortCodePayload>(`/public/resolve/${encodeURIComponent(code)}`);
}

export async function getPublicBrand(brandId: string): Promise<PublicBrandPayload> {
  return api<PublicBrandPayload>(`/public/brand/${encodeURIComponent(brandId)}`);
}

/** One search box for the whole directory: brands first, then outlets. */
export async function searchPublic(q: string, sort = "rating"): Promise<SearchPayload> {
  const params = new URLSearchParams({ q, sort });
  return api<SearchPayload>(`/public/search?${params.toString()}`);
}

export async function getCustomerVisits(id: string): Promise<{ id: string; visits: CustomerVisit[] }> {
  return api(`/public/customer/${encodeURIComponent(id)}`);
}

export async function sendQueueOtp(
  slug: string,
  phone: string
): Promise<{ required: boolean; mode: string; devCode?: string; channel?: string }> {
  return api(`/public/queue/${encodeURIComponent(slug)}/otp`, {
    method: "POST",
    body: JSON.stringify({ phone }),
  });
}

export async function joinQueue(
  slug: string,
  input: { name: string; phone: string; code?: string; customerId?: string; partySize?: number }
): Promise<{ entry: QueueEntry; customerId?: string; customerToken?: string }> {
  return api<{ entry: QueueEntry; customerId?: string; customerToken?: string }>(`/public/queue/${encodeURIComponent(slug)}/join`, {
    method: "POST",
    body: JSON.stringify({ ...input, deviceId: getDeviceId() }),
  });
}

export async function getQueueStatus(
  slug: string,
  entryId: string
): Promise<QueueSnapshot> {
  const query = entryId ? `?entry=${encodeURIComponent(entryId)}` : "";
  return api<QueueSnapshot>(`/public/queue/${encodeURIComponent(slug)}${query}`);
}

export async function leaveQueue(
  slug: string,
  entryId: string,
  customerId = "",
  reason = ""
): Promise<void> {
  await api(`/public/queue/${encodeURIComponent(slug)}/leave`, {
    method: "POST",
    body: JSON.stringify({ entryId, customerId, reason }),
  });
}

/** The signed-in customer's own visits — never anyone else's. */
export async function getCustomerHistory(businessId = ""): Promise<{
  customerId: string;
  mobileMasked: string;
  visits: CustomerVisit[];
}> {
  return api(`/customer/history${businessId ? `?businessId=${encodeURIComponent(businessId)}` : ""}`);
}

export async function recordEvent(input: {
  slug: string;
  restaurantId?: string;
  qrId?: string;
  brandId?: string;
  type: "scan" | "select" | "push" | "private" | "rate" | "order" | "menu_view" | "queue_view" | "reward_view" | "ease";
  rating?: number;
  review?: string;
  clicked?: boolean;
  category?: string;
}): Promise<void> {
  try {
    await api("/events", {
      method: "POST",
      body: JSON.stringify({
        ...input,
        restaurantId: input.restaurantId || "",
        qrId: input.qrId || "",
        brandId: input.brandId || "",
        sessionId: getSessionId(),
        deviceId: getDeviceId(),
        userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent.slice(0, 300),
      }),
    });
  } catch {
    /* analytics must never break the customer flow */
  }
}

export async function submitFeedback(input: {
  slug: string;
  restaurantId?: string;
  qrId?: string;
  rating: number;
  message: string;
  consent?: boolean;
  category?: string;
}): Promise<void> {
  await api("/feedback", {
    method: "POST",
    body: JSON.stringify({
      ...input,
      restaurantId: input.restaurantId || "",
      qrId: input.qrId || "",
      consent: input.consent ?? false,
      sessionId: getSessionId(),
      deviceId: getDeviceId(),
      userAgent: typeof navigator === "undefined" ? "" : navigator.userAgent.slice(0, 300),
    }),
  });
}

export type AdminOverview = {
  restaurants: number;
  qrCodes: number;
  feedback: number;
  totals: Stats;
  perRestaurant: Array<{
    id: string;
    name: string;
    slug: string;
    type?: string;
    modules?: BusinessModules;
    stats: Stats;
  }>;
};

export async function getAdminOverview(
  token: string,
  filters?: { restaurantId?: string; from?: string; to?: string }
): Promise<AdminOverview> {
  const params = new URLSearchParams();
  if (filters?.restaurantId) params.set("restaurantId", filters.restaurantId);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  const query = params.toString() ? `?${params.toString()}` : "";
  return api<AdminOverview>(`/admin/overview${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function getAdminEntries(
  token: string,
  filters?: { restaurantId?: string; from?: string; to?: string; limit?: number }
): Promise<RecentEvent[]> {
  const params = new URLSearchParams();
  if (filters?.restaurantId) params.set("restaurantId", filters.restaurantId);
  if (filters?.from) params.set("from", filters.from);
  if (filters?.to) params.set("to", filters.to);
  if (filters?.limit) params.set("limit", String(filters.limit));
  const query = params.toString() ? `?${params.toString()}` : "";
  const data = await api<{ entries: RecentEvent[] }>(`/admin/entries${query}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.entries;
}

/* ------------------------------------------------------------------ */
/* Owner: menu                                                         */
/* ------------------------------------------------------------------ */

export async function getOwnerMenu(
  credential: string
): Promise<{ restaurant: MenuPayload["restaurant"]; sections: MenuSection[]; updatedAt: string | null }> {
  return api(`/owner/menu${ownerQuery(credential)}`, {
    headers: ownerHeaders(credential),
  });
}

export async function saveOwnerMenu(
  credential: string,
  sections: MenuSection[]
): Promise<{ restaurant: MenuPayload["restaurant"]; sections: MenuSection[]; updatedAt: string | null }> {
  return api(`/owner/menu${ownerQuery(credential)}`, {
    method: "PUT",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ sections }),
  });
}

export async function uploadMenuImage(
  credential: string,
  dataUrl: string
): Promise<{ url: string }> {
  return api(`/owner/menu/image${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ dataUrl }),
  });
}

export type OwnerProfileInput = {
  name?: string;
  brandName?: string;
  storeCode?: string;
  storeNumber?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  hours?: string;
  cuisine?: string;
  area?: string;
  city?: string;
  logo?: string;
  avgServiceMin?: number;
  geo?: { lat: number | null; lng: number | null };
};

/** Owners may edit their own business profile; plans/modules stay admin-only. */
export async function updateOwnerProfile(
  credential: string,
  input: OwnerProfileInput
): Promise<Restaurant> {
  const data = await api<{ restaurant: Restaurant }>(`/owner/profile${ownerQuery(credential)}`, {
    method: "PATCH",
    headers: ownerHeaders(credential),
    body: JSON.stringify(input),
  });
  return data.restaurant;
}

export async function uploadOwnerLogo(
  credential: string,
  dataUrl: string
): Promise<{ url: string }> {
  return api(`/owner/profile/logo${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ dataUrl }),
  });
}

export async function uploadBusinessLogo(
  token: string,
  businessId: string,
  dataUrl: string
): Promise<{ url: string }> {
  return api(`/admin/restaurants/${encodeURIComponent(businessId)}/logo`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify({ dataUrl }),
  });
}

/* ------------------------------------------------------------------ */
/* Owner: queue                                                        */
/* ------------------------------------------------------------------ */

export type OwnerQueue = {
  restaurant: MenuPayload["restaurant"];
  day: string;
  open: boolean;
  current: QueueEntry | null;
  waiting: QueueEntry[];
  done: QueueEntry[];
  stats: { waiting: number; served: number; noShow: number; cancelled: number; total: number };
  monthTotal?: number;
};

export type OwnerQueueUsers = {
  today: string;
  rows: QueueEntry[];
  total: number;
  summary: { today: number; waiting: number; visited: number; month: number };
};

export async function getOwnerQueueUsers(
  credential: string,
  params: { view?: string; search?: string; status?: string; from?: string; to?: string; page?: number; pageSize?: number }
): Promise<OwnerQueueUsers> {
  return api(rewardOwnerUrl(credential, "/owner/queue/users", textParams(params)), {
    headers: ownerHeaders(credential),
  });
}

export type QueueAuditRow = {
  id: string;
  businessId: string;
  entryId: string;
  token: number;
  from: string;
  to: string;
  previousStatus: string;
  newStatus: string;
  actorId: string;
  reason: string;
  timestamp: string;
  createdAt: string;
  source?: string;
  partySize?: number;
};

export async function getOwnerQueue(credential: string): Promise<OwnerQueue> {
  return api(`/owner/queue${ownerQuery(credential)}`, {
    headers: ownerHeaders(credential),
  });
}

export async function queueNext(credential: string): Promise<OwnerQueue> {
  return api(`/owner/queue/next${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
  });
}

export async function queueAddWalkIn(
  credential: string,
  values: { name: string; phone?: string; partySize?: number }
): Promise<OwnerQueue & { entry: QueueEntry }> {
  return api(`/owner/queue/add${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify(values),
  });
}

export type QueueAction = "visited" | "no_show" | "cancel" | "recall" | "done" | "skip";

export async function queueEntryAction(
  credential: string,
  entryId: string,
  action: QueueAction,
  reason = ""
): Promise<OwnerQueue & { ok: boolean; entry: QueueEntry }> {
  return api(`/owner/queue/${encodeURIComponent(entryId)}/${action}${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: reason ? JSON.stringify({ reason }) : undefined,
  });
}

/** Structured, append-only status history for the staff console. */
export async function getOwnerQueueAudit(
  credential: string,
  entryId = ""
): Promise<{ rows: QueueAuditRow[] }> {
  const base = ownerQuery(credential);
  const query = entryId ? `${base}${base ? "&" : "?"}entry=${encodeURIComponent(entryId)}` : base;
  return api(`/owner/queue/audit${query}`, { headers: ownerHeaders(credential) });
}

export async function queueReset(credential: string): Promise<{ ok: boolean; removed: number }> {
  return api(`/owner/queue/reset${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
  });
}

export async function queueSetOpen(
  credential: string,
  open: boolean
): Promise<{ ok: boolean; open: boolean }> {
  return api(`/owner/queue/open${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ open }),
  });
}

/* ------------------------------------------------------------------ */
/* Links                                                               */
/* ------------------------------------------------------------------ */

function origin(): string {
  return typeof window === "undefined" ? "" : window.location.origin;
}

export function ownerLink(token: string): string {
  return `${origin()}/owner/${encodeURIComponent(token)}`;
}

export function publicLink(slug: string, restaurantId = ""): string {
  const base = `${origin()}/review/${encodeURIComponent(slug)}`;
  return restaurantId ? `${base}?b=${encodeURIComponent(restaurantId)}` : base;
}

export function reviewQrLink(
  slug: string,
  restaurantId: string,
  qrId: string
): string {
  const base = `${origin()}/review/${encodeURIComponent(slug)}`;
  const params = new URLSearchParams();
  if (restaurantId) params.set("b", restaurantId);
  if (qrId) params.set("q", qrId);
  const query = params.toString();
  return query ? `${base}?${query}` : base;
}

export function menuLink(slug: string): string {
  return `${origin()}/menu/${encodeURIComponent(slug)}`;
}

export function queueLink(slug: string): string {
  return `${origin()}/queue/${encodeURIComponent(slug)}`;
}

export function rewardLink(slug: string): string {
  return `${origin()}/reward/${encodeURIComponent(slug)}`;
}

/** One helper for all three customer pages of a store. */
export function storeLink(
  store: { slug: string; storeCode?: string; id?: string },
  page: "review" | "menu" | "queue"
): string {
  // Store codes are stable, slugs can be renamed. Prefer the code everywhere a
  // link may be printed or shared.
  const code = store.storeCode || store.slug;
  const base = `${origin()}/${page}/${encodeURIComponent(code)}`;
  if (page === "review" && store.id) return `${base}?b=${encodeURIComponent(store.id)}`;
  return base;
}

export function shortLink(code: string): string {
  return `${origin()}/x/${encodeURIComponent(code)}`;
}

export function brandLink(
  brandId: string,
  purpose?: "review" | "menu" | "queue",
  storeCode?: string
): string {
  const params = new URLSearchParams();
  if (purpose) params.set("purpose", purpose);
  // Carry the current store so the finder can mark it instead of making the
  // guest hunt for the outlet they were just on.
  if (storeCode) params.set("store", storeCode);
  const query = params.toString();
  return `${origin()}/b/${encodeURIComponent(brandId)}${query ? `?${query}` : ""}`;
}

export function customerLink(id: string): string {
  return `${origin()}/c/${encodeURIComponent(id)}`;
}

const CUSTOMER_KEY = "silveri_customer_id";

/** Anonymous, phone-only id that lets a guest see their past tokens. */
export function getCustomerId(): string {
  try {
    let value = localStorage.getItem(CUSTOMER_KEY);
    if (!value || !/^cust_[A-Za-z0-9]{8,40}$/.test(value)) {
      value = `cust_${randomId().replace(/[^A-Za-z0-9]/g, "").slice(0, 20)}`;
      localStorage.setItem(CUSTOMER_KEY, value);
    }
    return value;
  } catch {
    return "";
  }
}

/** Persist the verified customer id returned by queue join / OTP login. */
export function saveCustomerId(id: string): void {
  if (!/^cust_[A-Za-z0-9]{8,40}$/.test(id)) return;
  try {
    localStorage.setItem(CUSTOMER_KEY, id);
  } catch {
    /* ignore */
  }
}

export async function changeOwnerPassword(credential: string, currentPassword: string, newPassword: string): Promise<{ ok: boolean }> {
  return api(`/owner/change-password${ownerQuery(credential)}`, {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function listLeads(token: string): Promise<{ leads: Array<any> }> {
  return api("/admin/leads", { headers: adminHeaders(token) });
}

export async function markLeadsSeen(token: string): Promise<{ marked: number }> {
  return api("/admin/leads/mark-seen", {
    method: "POST",
    headers: adminHeaders(token),
  });
}

export async function updateLeadStatus(token: string, id: string, patch: { status?: string; note?: string }): Promise<{ lead: any }> {
  return api(`/admin/leads/${encodeURIComponent(id)}`, { method: "PATCH", headers: adminHeaders(token), body: JSON.stringify(patch) });
}

export type ActivityChange = { field: string; before: string; after: string };

export type AdminActivityModule = "review" | "menu" | "queue" | "reward" | "plan";

export type AdminActivityRow = {
  id: string;
  type: string;
  businessId: string;
  businessName: string;
  actorId: string;
  actorRole: string;
  message: string;
  changes: ActivityChange[];
  meta?: { approvedBy?: string };
  createdAt: string;
};

/** One filtered page of the activity log. Filters run on the server. */
export async function queryAdminActivity(
  token: string,
  filters: {
    module: AdminActivityModule;
    businessIds?: string[];
    role?: string;
    from?: string;
    to?: string;
    page: number;
    pageSize: number;
  }
): Promise<{ activity: AdminActivityRow[]; total: number }> {
  const query = new URLSearchParams({
    module: filters.module,
    page: String(filters.page),
    pageSize: String(filters.pageSize),
  });
  if (filters.businessIds?.length) query.set("businessIds", filters.businessIds.join(","));
  if (filters.role) query.set("role", filters.role);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  return api(`/admin/activity?${query.toString()}`, { headers: adminHeaders(token) });
}

export type AdminRewardRow = {
  id: string;
  businessId: string;
  businessName: string;
  name: string;
  mobileMasked: string;
  points: number;
  status: string;
  createdAt: string;
};

export type AdminRewards = {
  summary: { businesses: number; pending: number; approved: number; points: number };
  rows: AdminRewardRow[];
  total: number;
};

export async function listAdminRewards(
  token: string,
  filters: { businessIds: string[]; status: string; from: string; to: string; page: number; pageSize: number }
): Promise<AdminRewards> {
  const query = new URLSearchParams({ page: String(filters.page), pageSize: String(filters.pageSize) });
  if (filters.businessIds.length) query.set("businessIds", filters.businessIds.join(","));
  if (filters.status) query.set("status", filters.status);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  return api(`/admin/rewards?${query.toString()}`, { headers: adminHeaders(token) });
}

export async function listActivity(token: string, limit = 60): Promise<{ activity: Array<any> }> {
  return api(`/admin/activity?limit=${limit}`, { headers: adminHeaders(token) });
}

/* ---------------------- 13-Dec aggregation endpoints --------------------- */

export type AdminSummary = {
  businesses: number;
  statuses: Record<string, number>;
  modules: { review: number; menu: number; queue: number };
  qrCodes: number;
  scans: {
    total: number;
    byProduct: { review: number; menu: number; queue: number };
    firstAt: string | null;
    lastAt: string | null;
  };
  ratings: Record<string, number>;
  events: Stats;
  leads: number;
  newLeads: number;
  pendingSignups: number;
  expiringSoon: Array<{ id: string; name: string; endDate: string; daysLeft: number | null }>;
  activityCount: number;
};

export async function getAdminSummary(
  token: string,
  filters: { restaurantId?: string; from?: string; to?: string } = {}
): Promise<AdminSummary> {
  const params = new URLSearchParams();
  if (filters.restaurantId) params.set("restaurantId", filters.restaurantId);
  if (filters.from) params.set("from", filters.from);
  if (filters.to) params.set("to", filters.to);
  const query = params.toString() ? `?${params.toString()}` : "";
  return api(`/admin/summary${query}`, { headers: adminHeaders(token) });
}

export type ScanEvent = {
  id: string;
  businessId: string;
  qrId: string;
  product: "review" | "menu" | "queue";
  ts: number;
  createdAt: string;
  userAgent?: string;
  sessionId?: string;
  deviceId?: string;
};

export async function listAdminScans(
  token: string,
  params: { from?: string; to?: string; limit?: number } = {}
): Promise<{ stats: AdminSummary["scans"]; scans: ScanEvent[] }> {
  const query = new URLSearchParams();
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.limit) query.set("limit", String(params.limit));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return api(`/admin/scans${suffix}`, { headers: adminHeaders(token) });
}

export async function listOwnerScans(
  credential: string,
  params: { from?: string; to?: string; limit?: number; product?: string } = {}
): Promise<{ stats: AdminSummary["scans"]; scans: ScanEvent[] }> {
  const query = new URLSearchParams(ownerQuery(credential).replace(/^\?/, ""));
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.limit) query.set("limit", String(params.limit));
  if (params.product) query.set("product", params.product);
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return api(`/owner/scans${suffix}`, { headers: ownerHeaders(credential) });
}

export type OwnerActivityRow = {
  id: string;
  type: string;
  message: string;
  createdAt: string;
  actorRole?: string;
  changes?: ActivityChange[];
};

export async function listOwnerActivity(
  credential: string,
  params: { from?: string; to?: string; limit?: number; module?: string; side?: "client" } = {}
): Promise<{ activity: OwnerActivityRow[] }> {
  const query = new URLSearchParams(ownerQuery(credential).replace(/^\?/, ""));
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.module) query.set("module", params.module);
  if (params.side) query.set("side", params.side);
  query.set("limit", String(Math.min(300, Math.max(1, params.limit ?? 200))));
  return api(`/owner/activity?${query.toString()}`, { headers: ownerHeaders(credential) });
}

/** Read-only: categories are global per business type and managed by admin. */
export async function getOwnerReviewCategories(credential: string): Promise<ReviewCategoryPayload> {
  const query = ownerQuery(credential);
  return api(`/owner/review-categories${query}`, { headers: ownerHeaders(credential) });
}

export type AdminQueueRow = {
  id: string;
  businessId: string;
  businessName: string;
  token: number | null;
  name: string;
  phone: string;
  partySize: number | null;
  status: string;
  day: string;
  joinedAt: string;
  joinedAtMs: number;
  deviceId?: string;
  ip?: string;
  userAgent?: string;
};

export type AdminQueueResponse = {
  from: string;
  to: string;
  day: string;
  total: number;
  page: number;
  pageSize: number;
  stats: { waiting: number; serving: number; done: number; skipped: number };
  rows: AdminQueueRow[];
};

export async function getAdminQueue(
  token: string,
  params: { day?: string; from?: string; to?: string; page?: number; pageSize?: number; businessId?: string } = {}
): Promise<AdminQueueResponse> {
  const query = new URLSearchParams();
  if (params.day) query.set("day", params.day);
  if (params.from) query.set("from", params.from);
  if (params.to) query.set("to", params.to);
  if (params.businessId) query.set("businessId", params.businessId);
  if (params.page) query.set("page", String(params.page));
  if (params.pageSize) query.set("pageSize", String(params.pageSize)); // 10|20|50|100|500|1000
  const suffix = query.toString() ? `?${query.toString()}` : "";
  return api(`/admin/queue${suffix}`, { headers: adminHeaders(token) });
}

export async function runExpiryJob(
  token: string,
  dryRun = false
): Promise<{ ok: boolean; checked: number; expired: number; already: number; skipped: number }> {
  return api("/admin/expire-subscriptions", {
    method: "POST",
    headers: adminHeaders(token),
    body: JSON.stringify({ dryRun }),
  });
}


export async function submitLead(body: {
  name: string;
  email?: string;
  phone?: string;
  business?: string;
  why?: string;
  message?: string;
  source?: string;
  products?: string[];
  tools?: string[];
}): Promise<{ ok: boolean; id: string; message: string }> {
  return api("/lead", { method: "POST", body: JSON.stringify(body) });
}

/* ------------------------------------------------------------------ */
/* Phase G: Digital Reward                                             */
/* ------------------------------------------------------------------ */

export type OwnerEntitlements = {
  role: string;
  products: string[];
  can: Record<string, { view: boolean; write: boolean; manage: boolean }>;
};

/** The API's answer from the same engine the client console uses. */
export async function getOwnerEntitlements(credential: string): Promise<OwnerEntitlements> {
  return api(rewardOwnerUrl(credential, "/owner/entitlements"), {
    headers: ownerHeaders(credential),
  });
}

export type OwnerUxSummary = {
  rangeDays: number;
  review: {
    scans: number;
    rated: number;
    completed: number;
    ratePct: number | null;
    completePct: number | null;
  } | null;
  queue: {
    joined: number;
    served: number;
    left: number;
    servedPct: number | null;
  } | null;
  menu: {
    opens: number;
    orders: number;
    orderPct: number | null;
  } | null;
  ease: {
    easy: number;
    hard: number;
    total: number;
    easyPct: number | null;
  } | null;
};

export type OwnerInsights = {
  products: string[];
  /** Only the products this business has are filled. */
  cards: {
    review: { scans: number; positive: number; negative: number } | null;
    menu: { scans: number; items: number } | null;
    queue: { today: number; waiting: number; visited: number; month: number } | null;
    rewards: { claims: number; approved: number; points: number } | null;
  };
  checklist: { id: string; label: string; state: "complete" | "pending" | "attention" | "not_enabled" }[];
  today: {
    visits: number;
    waiting: number;
    served: number;
    rewardsPending: number;
    pointsIssued: number;
    scans: number;
    scansByProduct: Record<string, number>;
  };
  ux: OwnerUxSummary;
  activity: {
    id: string;
    type: string;
    customer: string;
    action: string;
    ref: string;
    status: string;
    at: string;
  }[];
};

/** Real dashboard aggregation; only enabled products contribute cards. */
export async function getOwnerInsights(
  credential: string,
  range: { from?: string; to?: string } = {}
): Promise<OwnerInsights> {
  return api(rewardOwnerUrl(credential, "/owner/insights", textParams(range)), {
    headers: ownerHeaders(credential),
  });
}

export type RewardOtpResult = {
  required: boolean;
  mode: string;
  channel?: string;
  devCode?: string;
};

export type RewardLoginResult = {
  token: string;
  customerId: string;
  name: string;
  mobileMasked: string;
  businessId: string;
  otpVerificationId: string;
};

export type RewardInfo = {
  restaurant: StoreInfo;
  enabled: boolean;
  loginRequired: boolean;
  otp: { required: boolean; mode: string; email?: boolean };
  points: number;
  qr: { qrId: string; campaignId: string; valid: boolean } | { valid: false } | null;
};

export type RewardClaim = {
  id: string;
  businessId: string;
  customerId: string;
  mobileMasked: string;
  qrId: string;
  qrScanId: string;
  source: string;
  points: number;
  status: "pending_approval" | "approved" | "rejected";
  requestedAt: string;
  decidedAt: string;
  decidedByStaffId: string;
  decisionReason: string;
};

export type RewardWallet = {
  businessId: string;
  customerId: string;
  points: number;
  pending: number;
  approved: number;
  rejected: number;
  claims: RewardClaim[];
  mobileMasked?: string;
};

export type RewardQr = {
  qrId: string;
  signature: string;
  token: string;
  campaignId: string;
  maxClaims: number | null;
  active: boolean;
  url: string;
};

export type OwnerRewardSummary = {
  pending: number;
  approved: number;
  rejected: number;
  total: number;
  pointsIssued: number;
  pointsPerClaim: number;
};

export type OwnerRewardClaim = RewardClaim & {
  otpVerificationId: string;
  idempotencyKey: string;
  pointsCredited: boolean;
  createdAt: string;
};

export type RewardAuditRow = {
  id: string;
  businessId: string;
  claimId: string;
  actorId: string;
  actorRole: string;
  action: string;
  reason: string;
  points: number;
  status: string;
  createdAt: string;
};

export async function getPublicReward(slug: string, qr = ""): Promise<RewardInfo> {
  const query = qr ? `?q=${encodeURIComponent(qr)}` : "";
  return api(`/public/reward/${encodeURIComponent(slug)}${query}`);
}

export async function requestRewardOtp(input: {
  phone: string;
  email?: string;
  businessId?: string;
}): Promise<RewardOtpResult> {
  return api("/public/reward/otp", { method: "POST", body: JSON.stringify(input) });
}

export async function verifyRewardOtp(input: {
  phone: string;
  email?: string;
  code: string;
  businessId?: string;
  name?: string;
}): Promise<RewardLoginResult> {
  return api("/public/reward/verify", { method: "POST", body: JSON.stringify(input) });
}

export async function claimReward(input: {
  businessId: string;
  qr?: string;
  source: "qr" | "take-reward" | "manual";
  idempotencyKey: string;
  otpVerificationId: string;
}): Promise<{ claim: RewardClaim; idempotent: boolean; points: number }> {
  return api("/public/reward/claim", { method: "POST", body: JSON.stringify(input) });
}

export async function getRewardWallet(businessId: string): Promise<RewardWallet> {
  return api(`/public/reward/me?businessId=${encodeURIComponent(businessId)}`);
}

function textParams(params: Record<string, string | number | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value ?? "")]));
}

function rewardOwnerUrl(
  credential: string,
  path: string,
  extra: Record<string, string> = {}
): string {
  const search = new URLSearchParams();
  if (!credential.includes(".")) search.set("token", credential);
  for (const [key, value] of Object.entries(extra)) {
    if (value) search.set(key, value);
  }
  const query = search.toString();
  return `${path}${query ? `?${query}` : ""}`;
}

export async function createRewardQr(
  credential: string,
  input: { campaignId?: string; maxClaims?: number }
): Promise<RewardQr> {
  return api(rewardOwnerUrl(credential, "/owner/reward/qr"), {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify(input),
  });
}

export async function getOwnerRewardClaims(
  credential: string,
  status = ""
): Promise<{ claims: OwnerRewardClaim[]; total: number }> {
  return api(rewardOwnerUrl(credential, "/owner/reward/claims", { status }), {
    headers: ownerHeaders(credential),
  });
}

export type OwnerRewardUser = {
  customerId: string;
  name: string;
  mobileMasked: string;
  visits: number;
  rewards: number;
  points: number;
  lastVisit: string;
  status: RewardClaim["status"];
  pending: number;
  /** Oldest request that still needs a decision. */
  claim: { id: string; points: number } | null;
};

export async function getOwnerRewardUsers(
  credential: string,
  params: { search?: string; status?: string; page?: number; pageSize?: number }
): Promise<{ rows: OwnerRewardUser[]; total: number }> {
  return api(rewardOwnerUrl(credential, "/owner/reward/users", textParams(params)), {
    headers: ownerHeaders(credential),
  });
}

export async function getOwnerRewardSummary(credential: string): Promise<OwnerRewardSummary> {
  return api(rewardOwnerUrl(credential, "/owner/reward/summary"), {
    headers: ownerHeaders(credential),
  });
}

export async function getOwnerRewardAudit(credential: string): Promise<{ rows: RewardAuditRow[] }> {
  return api(rewardOwnerUrl(credential, "/owner/reward/audit"), {
    headers: ownerHeaders(credential),
  });
}

export async function approveRewardClaim(
  credential: string,
  id: string
): Promise<{ ok: boolean; claim: OwnerRewardClaim; wallet: RewardWallet }> {
  return api(rewardOwnerUrl(credential, `/owner/reward/${encodeURIComponent(id)}/approve`), {
    method: "POST",
    headers: ownerHeaders(credential),
  });
}

export async function rejectRewardClaim(
  credential: string,
  id: string,
  reason: string
): Promise<{ ok: boolean; claim: OwnerRewardClaim }> {
  return api(rewardOwnerUrl(credential, `/owner/reward/${encodeURIComponent(id)}/reject`), {
    method: "POST",
    headers: ownerHeaders(credential),
    body: JSON.stringify({ reason }),
  });
}
