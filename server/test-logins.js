/**
 * Ready-made test accounts behind the admin-only "Test logins" panel on /login.
 *
 * One preview business per public combination: the client signs in with the
 * owner email (or the scoped 4-digit staff code), and the customer side opens
 * the same business as a preview guest. The list is served only through
 * admin-authenticated endpoints, so no credentials ship in the browser bundle
 * and visitors without an admin session never see them.
 */
export const TEST_OWNER_PASSWORD = "Silveri123";
export const TEST_CUSTOMER_PHONE = "9000000001";

export const TEST_LOGINS = [
  {
    id: "review",
    label: "QR Review",
    products: ["review"],
    plan: "starter-review",
    pin: "2101",
    email: "client-review@example.test",
    name: "Preview - QR Review",
    storeCode: "preview-review",
  },
  {
    id: "menu",
    label: "Digital Menu",
    products: ["menu"],
    plan: "starter-menu",
    pin: "2102",
    email: "client-menu@example.test",
    name: "Preview - Digital Menu",
    storeCode: "preview-menu",
  },
  {
    id: "queue",
    label: "Waiting Queue",
    products: ["queue"],
    plan: "starter-queue",
    pin: "2103",
    email: "client-queue@example.test",
    name: "Preview - Waiting Queue",
    storeCode: "preview-queue",
  },
  {
    id: "reward",
    label: "Digital Reward",
    products: ["rewards"],
    plan: "starter-reward",
    pin: "2104",
    email: "client-reward@example.test",
    name: "Preview - Digital Reward",
    storeCode: "preview-reward",
  },
  {
    id: "review-menu",
    label: "QR Review + Digital Menu",
    products: ["review", "menu"],
    plan: "growth-review-menu",
    pin: "2105",
    email: "client-review-menu@example.test",
    name: "Preview - QR Review + Digital Menu",
    storeCode: "preview-review-menu",
  },
  {
    id: "review-queue",
    label: "QR Review + Waiting Queue",
    products: ["review", "queue"],
    plan: "growth-review-queue",
    pin: "2106",
    email: "client-review-queue@example.test",
    name: "Preview - QR Review + Waiting Queue",
    storeCode: "preview-review-queue",
  },
  {
    id: "review-reward",
    label: "QR Review + Digital Reward",
    products: ["review", "rewards"],
    plan: "growth-review-reward",
    pin: "2107",
    email: "client-review-reward@example.test",
    name: "Preview - QR Review + Digital Reward",
    storeCode: "preview-review-reward",
  },
  {
    id: "menu-reward",
    label: "Digital Menu + Digital Reward",
    products: ["menu", "rewards"],
    plan: "growth-menu-reward",
    pin: "2108",
    email: "client-menu-reward@example.test",
    name: "Preview - Digital Menu + Digital Reward",
    storeCode: "preview-menu-reward",
  },
  {
    id: "review-menu-queue",
    label: "QR Review + Digital Menu + Waiting Queue",
    products: ["review", "menu", "queue"],
    plan: "growth-review-menu-queue",
    pin: "2109",
    email: "client-review-menu-queue@example.test",
    name: "Preview - QR Review + Digital Menu + Waiting Queue",
    storeCode: "preview-review-menu-queue",
  },
  {
    id: "all",
    label: "All four products",
    products: ["review", "menu", "queue", "rewards"],
    plan: "growth-all",
    pin: "2110",
    email: "client-all@example.test",
    name: "Preview - All four products",
    storeCode: "preview-all",
  },
];

export function testLoginById(id) {
  const wanted = String(id || "").trim();
  return TEST_LOGINS.find((item) => item.id === wanted) || null;
}
